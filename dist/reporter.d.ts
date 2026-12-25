import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { type EncodeMode } from './video-copy.js';
export interface TutorialReporterOptions {
    mappingFile?: string;
    tutorialsJson?: string;
    /** Re-encode videos: 'always' (default), 'auto' (only above 25 MiB) or 'never'. Defaults to process.env.TUTORIAL_ENCODE. */
    encode?: EncodeMode;
}
declare class TutorialMergeReporter implements Reporter {
    private mappingFile;
    private tutorialsJson;
    private encode;
    constructor(options?: TutorialReporterOptions);
    onBegin(): void;
    onTestEnd(test: TestCase, result: TestResult): void;
    /**
     * Find the full-screen black sync marker in the source video and return
     * the timestamp (seconds) of its END — the exact video time of timeline
     * zero. Returns null when no black interval is found.
     */
    private detectSyncMarker;
    private patchTutorialsDuration;
    private findTimelineByTitle;
}
export default TutorialMergeReporter;
//# sourceMappingURL=reporter.d.ts.map