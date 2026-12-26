import { existsSync } from 'fs';
import { join } from 'path';
import { buildFastForwardFilter, type FastForwardSegment } from './fast-forward.js';
import { voiceCacheDir } from './voice-dir.js';

export const VIDEO_ENCODE_ARGS = '-c:v libvpx-vp9 -b:v 330k -crf 40 -row-mt 1 -deadline realtime -cpu-used 6';
export const AUDIO_KBPS = 64;

export interface MergeOptions {
	audioDir: string;
	musicFile: string;
	musicVolume: number;
	voiceVolume: number;
	/** Override file existence check (for testing) */
	checkFileExists?: (path: string) => boolean;
}

const DEFAULT_OPTIONS: Omit<MergeOptions, 'audioDir'> = {
	musicFile: 'static/audio/tutorial-background.mp3',
	musicVolume: 0.15,
	voiceVolume: 2.5
};

interface TimelineInput {
	/** Final video duration (fast-forwards already applied) */
	totalDurationMs: number;
	videoTrimMs?: number;
	/** Spans played sped up — the video stream is then re-timed by a filter */
	fastForward?: FastForwardSegment[];
	steps: Array<{
		audioFile: string;
		startMs: number;
	}>;
}

/**
 * Build the ffmpeg command to merge video with audio
 */
export function buildMergeCommand(
	timeline: TimelineInput,
	videoPath: string,
	outputPath: string,
	options: Partial<MergeOptions> = {}
): { command: string; inputs: string[]; filter: string } {
	const opts = { ...DEFAULT_OPTIONS, audioDir: voiceCacheDir(), ...options };
	const fileExists = opts.checkFileExists ?? existsSync;
	const videoDuration = (timeline.totalDurationMs / 1000).toFixed(3);
	const inputs: string[] = [videoPath];
	const filterParts: string[] = [];
	const audioLabels: string[] = [];
	let audioIdx = 1;

	// Add background music
	if (opts.musicFile && fileExists(opts.musicFile)) {
		inputs.push(opts.musicFile);
		filterParts.push(
			`[1:a]atrim=0:${videoDuration},asetpts=PTS-STARTPTS,volume=${opts.musicVolume}[bg]`
		);
		audioLabels.push('[bg]');
		audioIdx = 2;
	}

	// Add voice clips — unvoiced steps (empty audioFile) carry no narration
	for (const step of timeline.steps) {
		if (!step.audioFile) continue;
		const audioPath = join(opts.audioDir, step.audioFile);
		if (!fileExists(audioPath)) {
			console.warn(`Missing audio: ${step.audioFile}`);
			continue;
		}

		inputs.push(audioPath);
		filterParts.push(`[${audioIdx}:a]volume=${opts.voiceVolume},adelay=${step.startMs}|${step.startMs}[v${audioIdx}]`);
		audioLabels.push(`[v${audioIdx}]`);
		audioIdx++;
	}

	// Build mix filter
	const totalStreams = audioLabels.length;
	let filter: string;

	if (totalStreams === 0) {
		filter = 'anullsrc=r=48000:cl=stereo[aout]';
	} else if (totalStreams === 1) {
		filter = `${filterParts.join(';')};${audioLabels[0]}anull[aout]`;
	} else {
		filter = `${filterParts.join(';')};${audioLabels.join('')}amix=inputs=${totalStreams}:duration=longest:dropout_transition=0:normalize=0[aout]`;
	}

	// Fast-forward: re-time the video stream. Audio needs nothing — step
	// startMs values are already in final-video time.
	const videoFilter = buildFastForwardFilter(timeline.fastForward ?? []);
	if (videoFilter) filter = `[0:v]${videoFilter}[vout];${filter}`;
	const videoMap = videoFilter ? '"[vout]"' : '0:v';

	// Build input args
	const inputArgs = inputs.map((input, i) => {
		if (i === 1 && input === opts.musicFile) {
			return `-stream_loop -1 -i "${input}"`;
		}
		return `-i "${input}"`;
	}).join(' ');

	// Trim dead time from video start (preload period)
	const trimSs = timeline.videoTrimMs ? `-ss ${(timeline.videoTrimMs / 1000).toFixed(3)}` : '';
	const command = `ffmpeg -y ${trimSs} ${inputArgs} -filter_complex "${filter}" -map ${videoMap} -map "[aout]" ${VIDEO_ENCODE_ARGS} -c:a libopus -b:a ${AUDIO_KBPS}k -t ${videoDuration} "${outputPath}"`;

	return { command, inputs, filter };
}
