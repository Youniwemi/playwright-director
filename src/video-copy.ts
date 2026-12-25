import { execFileSync } from 'child_process';
import { writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { AUDIO_KBPS, VIDEO_ENCODE_ARGS } from './merge.js';

export const ENCODE_MODES = ['always', 'auto', 'never'] as const;
/** always = re-encode every video; auto = only when the copy would be too big to host; never = copy */
export type EncodeMode = (typeof ENCODE_MODES)[number];

/** Cloudflare Pages refuses files above 25 MiB */
export const MAX_COPY_BYTES = 25 * 1024 * 1024;

export function resolveEncodeMode(value: string | undefined): EncodeMode {
	const mode = value || 'always';
	if (!(ENCODE_MODES as readonly string[]).includes(mode)) {
		throw new Error(`Unknown encode mode "${mode}" — use ${ENCODE_MODES.join(', ')}`);
	}
	return mode as EncodeMode;
}

/** A fast-forwarded video is re-timed by a filter: it can't be copied, whatever the mode. */
export function shouldCopyVideo(mode: EncodeMode, rawBytes: number, durationMs: number, fastForwarded: boolean): boolean {
	if (mode === 'always' || fastForwarded) return false;
	const audioBytes = (durationMs / 1000) * AUDIO_KBPS * 125;
	return mode === 'never' || rawBytes + audioBytes <= MAX_COPY_BYTES;
}

function probe(videoPath: string, entries: string): string {
	return execFileSync(
		'ffprobe',
		['-v', 'error', '-select_streams', 'v:0', '-show_entries', entries, '-of', 'csv=p=0', videoPath],
		{ encoding: 'utf-8', maxBuffer: 32 * 1024 * 1024 }
	).trim();
}

/**
 * Turn a merge command into one that copies the recording instead of encoding it.
 * A copy can only start on a keyframe (one every ~5 s on Playwright's tapes), so the
 * stretch from the trim to the next keyframe is encoded and the rest is appended as is:
 * the voice stays in sync. Returns null when no keyframe follows the trim.
 */
export function buildCopyCommand(mergeCmd: string, videoPath: string, workDir: string): string | null {
	const trim = parseFloat(mergeCmd.match(/-ss ([\d.]+)/)?.[1] ?? '0');
	const keyframe = probe(videoPath, 'packet=pts_time,flags')
		.split('\n')
		.filter((line) => line.includes(',K'))
		.map((line) => line.split(',')[0])
		.find((pts) => parseFloat(pts) >= trim);
	if (keyframe === undefined) return null;

	const quote = (path: string) => `'${resolve(path).replace(/'/g, `'\\''`)}'`;
	const list = ['ffconcat version 1.0'];
	const headSeconds = (parseFloat(keyframe) - trim).toFixed(3);
	if (parseFloat(headSeconds) > 0) {
		const head = join(workDir, 'head.webm');
		// Both parts must share one codec: VP8 or VP9 depending on the Playwright version
		const encoder = probe(videoPath, 'stream=codec_name') === 'vp9' ? 'libvpx-vp9' : 'libvpx';
		execFileSync('ffmpeg', [
			'-v', 'error', '-y', '-ss', String(trim), '-i', videoPath, '-t', headSeconds, '-an',
			'-c:v', encoder, '-b:v', '1M', '-crf', '30', '-deadline', 'realtime', '-cpu-used', '6', head
		]);
		list.push(`file ${quote(head)}`, `duration ${headSeconds}`);
	}
	list.push(`file ${quote(videoPath)}`, `inpoint ${keyframe}`);
	const listPath = join(workDir, 'video.ffconcat');
	writeFileSync(listPath, list.join('\n') + '\n');

	return mergeCmd
		.replace(/-ss [\d.]+ /, '')
		.replace(`-i "${videoPath}"`, () => `-f concat -safe 0 -i "${listPath}"`)
		.replace(VIDEO_ENCODE_ARGS, '-c:v copy');
}
