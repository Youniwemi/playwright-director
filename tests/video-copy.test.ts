import { execFileSync, execSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { buildMergeCommand } from '../src/merge';
import { buildCopyCommand, MAX_COPY_BYTES, resolveEncodeMode, shouldCopyVideo } from '../src/video-copy';

describe('encode mode', () => {
	it('defaults to always and rejects unknown values', () => {
		expect(resolveEncodeMode(undefined)).toBe('always');
		expect(resolveEncodeMode('auto')).toBe('auto');
		expect(() => resolveEncodeMode('none')).toThrow('always, auto, never');
	});

	it('copies only when the mode, size and timeline allow it', () => {
		expect(shouldCopyVideo('always', 1, 1000, false)).toBe(false);
		expect(shouldCopyVideo('auto', 1_000_000, 60_000, false)).toBe(true);
		// the audio track counts: 60 s at 64 kb/s = 480 kB
		expect(shouldCopyVideo('auto', MAX_COPY_BYTES - 400_000, 60_000, false)).toBe(false);
		expect(shouldCopyVideo('never', MAX_COPY_BYTES * 2, 60_000, false)).toBe(true);
		expect(shouldCopyVideo('never', 1, 1000, true)).toBe(false);
	});
});

const hasFfmpeg = (() => {
	try {
		execSync('ffmpeg -version', { stdio: 'ignore' });
		return true;
	} catch {
		return false;
	}
})();

describe.skipIf(!hasFfmpeg)('copy merge on a real video', () => {
	// Black until 7 s, then white; keyframes at 0, 5 and 10 s; trimmed at 3 s => white must start at 4 s.
	it.each(['libvpx', 'libvpx-vp9'])('keeps the exact trim between keyframes (%s)', (codec) => {
		const dir = mkdtempSync(join(tmpdir(), "copy-merge-it's-"));
		try {
			const src = join(dir, 'src.webm');
			const out = join(dir, 'out.webm');
			execFileSync('ffmpeg', [
				'-loglevel', 'error', '-f', 'lavfi', '-i', "color=black:size=320x180:rate=25,drawbox=c=white:t=fill:enable='gte(t,7)'",
				'-t', '12', '-c:v', codec, '-deadline', 'realtime', '-cpu-used', '6', '-g', '125', '-keyint_min', '125', '-y', src
			]);
			const { command } = buildMergeCommand({ totalDurationMs: 9000, videoTrimMs: 3000, steps: [] }, src, out, { musicFile: '' });
			const copy = buildCopyCommand(command, src, dir)!;
			expect(copy).toContain('-c:v copy');
			expect(copy).not.toContain('libvpx');
			execSync(copy.replace('ffmpeg -y', 'ffmpeg -loglevel error -y'));

			const log = execSync(`ffmpeg -hide_banner -i "${out}" -vf blackdetect=d=0.2 -an -f null - 2>&1`, { encoding: 'utf-8' });
			expect(Math.abs(parseFloat(log.match(/black_end:([\d.]+)/)![1]) - 4)).toBeLessThan(0.1);
			const seconds = parseFloat(
				execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out], { encoding: 'utf-8' })
			);
			expect(Math.abs(seconds - 9)).toBeLessThan(0.1);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, 60_000);

	it('falls back to encoding when no keyframe follows the trim', () => {
		const dir = mkdtempSync(join(tmpdir(), 'copy-merge-'));
		try {
			const src = join(dir, 'src.webm');
			execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=25', '-t', '3', '-c:v', 'libvpx', '-y', src]);
			const { command } = buildMergeCommand({ totalDurationMs: 1000, videoTrimMs: 2000, steps: [] }, src, join(dir, 'out.webm'), { musicFile: '' });
			expect(buildCopyCommand(command, src, dir)).toBeNull();
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, 60_000);
});
