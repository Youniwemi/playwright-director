export declare const ENCODE_MODES: readonly ["always", "auto", "never"];
/** always = re-encode every video; auto = only when the copy would be too big to host; never = copy */
export type EncodeMode = (typeof ENCODE_MODES)[number];
/** Cloudflare Pages refuses files above 25 MiB */
export declare const MAX_COPY_BYTES: number;
export declare function resolveEncodeMode(value: string | undefined): EncodeMode;
/** A fast-forwarded video is re-timed by a filter: it can't be copied, whatever the mode. */
export declare function shouldCopyVideo(mode: EncodeMode, rawBytes: number, durationMs: number, fastForwarded: boolean): boolean;
/**
 * Turn a merge command into one that copies the recording instead of encoding it.
 * A copy can only start on a keyframe (one every ~5 s on Playwright's tapes), so the
 * stretch from the trim to the next keyframe is encoded and the rest is appended as is:
 * the voice stays in sync. Returns null when no keyframe follows the trim.
 */
export declare function buildCopyCommand(mergeCmd: string, videoPath: string, workDir: string): string | null;
//# sourceMappingURL=video-copy.d.ts.map