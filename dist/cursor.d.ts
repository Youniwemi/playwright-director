import type { Page, Locator } from '@playwright/test';
export interface CursorOptions {
    /** Cursor glide: fixed ms, `0` = jump, `'auto'` = scales with distance */
    cursorMoveMs: number | 'auto';
    /** Peak scale mid-move (grows then settles back); `1` = off */
    cursorMoveScale?: number;
    pauseBeforeClick: number;
}
/** Glide duration: fixed when numeric; `auto` = 0.5 ms/px clamped to 150–600 ms. */
export declare function cursorMoveDuration(distance: number, opt: number | 'auto'): number;
export declare class TutorialCursor {
    private page;
    private options;
    private x;
    private y;
    private initialized;
    constructor(page: Page, options: CursorOptions);
    switchPage(page: Page): void;
    initialize(): Promise<void>;
    /** Inject cursor element into page */
    private injectCursor;
    /** Ensure cursor is visible (re-inject after navigation) */
    ensureVisible(): Promise<void>;
    /** Sync the tracked position after the cursor was moved in-page (e.g. by a zoom). */
    setPosition(x: number, y: number): void;
    moveToElement(locator: Locator): Promise<void>;
    moveTo(targetX: number, targetY: number): Promise<void>;
    animateClick(): Promise<void>;
    hide(): Promise<void>;
}
//# sourceMappingURL=cursor.d.ts.map