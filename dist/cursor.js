import { CURSOR_SVG } from './overlay-html.js';
/** Glide duration: fixed when numeric; `auto` = 0.5 ms/px clamped to 150–600 ms. */
export function cursorMoveDuration(distance, opt) {
    if (opt !== 'auto')
        return opt > 0 ? opt : 0; // negative / NaN = jump
    return Math.round(Math.min(600, Math.max(150, distance * 0.5)));
}
export class TutorialCursor {
    page;
    options;
    x = 0;
    y = 0;
    initialized = false;
    constructor(page, options) {
        this.page = page;
        this.options = options;
    }
    switchPage(page) {
        this.page = page;
        this.initialized = false; // cursor must be re-injected into the new page
    }
    async initialize() {
        if (this.initialized)
            return;
        await this.injectCursor();
        const viewport = this.page.viewportSize();
        if (viewport) {
            this.x = viewport.width / 2;
            this.y = viewport.height / 2;
        }
        this.initialized = true;
    }
    /** Inject cursor element into page */
    async injectCursor() {
        await this.page.evaluate((cursorSvg) => {
            if (document.getElementById('tutorial-cursor'))
                return;
            const cursor = document.createElement('div');
            cursor.id = 'tutorial-cursor';
            cursor.className = 'tutorial-cursor';
            cursor.innerHTML = cursorSvg;
            cursor.style.display = 'none';
            (document.getElementById('tutorial-zoom-layer') ?? document.body).appendChild(cursor);
        }, CURSOR_SVG);
    }
    /** Ensure cursor is visible (re-inject after navigation) */
    async ensureVisible() {
        await this.injectCursor();
    }
    /** Sync the tracked position after the cursor was moved in-page (e.g. by a zoom). */
    setPosition(x, y) {
        this.x = x;
        this.y = y;
    }
    async moveToElement(locator) {
        const box = await locator.boundingBox();
        if (!box)
            return;
        await this.moveTo(box.x + box.width / 2, box.y + box.height / 2);
    }
    async moveTo(targetX, targetY) {
        const ms = cursorMoveDuration(Math.hypot(targetX - this.x, targetY - this.y), this.options.cursorMoveMs);
        // One CDP round-trip per move: the browser animates left/top with a CSS
        // transition, so a slow page or loaded machine cannot make the cursor crawl.
        const scale = this.options.cursorMoveScale ?? 1.8;
        await this.page.evaluate(({ sx, sy, x, y, ms, scale }) => {
            const cursor = document.getElementById('tutorial-cursor');
            if (!cursor)
                return;
            if (cursor.style.display !== 'block') {
                // First show (or after navigation): start at the tracked position, no glide.
                cursor.style.transition = 'none';
                cursor.style.left = `${sx}px`;
                cursor.style.top = `${sy}px`;
                cursor.style.display = 'block';
                void cursor.offsetWidth; // commit the start position before transitioning
            }
            cursor.style.transition = ms > 0 ? `left ${ms}ms cubic-bezier(.4,0,.2,1), top ${ms}ms cubic-bezier(.4,0,.2,1)` : 'none';
            cursor.style.left = `${x}px`;
            cursor.style.top = `${y}px`;
            // Swell mid-flight and settle back; the `scale` property composes with the click keyframes' transform.
            if (ms > 0 && scale !== 1) {
                cursor.animate([{ scale: 1 }, { scale, offset: 0.5 }, { scale: 1 }], { duration: ms, easing: 'ease-in-out' });
            }
            // Drop the transition once landed: zoom() rewrites left/top every frame and a leftover transition would lag it.
            // The token stops a late timer from cutting short the next move.
            const w = window;
            const token = (w.__tutorialCursorMove = (w.__tutorialCursorMove ?? 0) + 1);
            setTimeout(() => { if (w.__tutorialCursorMove === token)
                cursor.style.transition = 'none'; }, ms);
        }, { sx: this.x, sy: this.y, x: targetX, y: targetY, ms, scale });
        if (ms > 0)
            await this.page.waitForTimeout(ms);
        this.x = targetX;
        this.y = targetY;
        await this.page.mouse.move(targetX, targetY);
        await this.page.waitForTimeout(this.options.pauseBeforeClick);
    }
    async animateClick() {
        await this.page.evaluate(() => {
            const cursor = document.getElementById('tutorial-cursor');
            if (cursor) {
                cursor.classList.add('tutorial-cursor-clicking');
                setTimeout(() => cursor.classList.remove('tutorial-cursor-clicking'), 150);
            }
        });
        await this.page.waitForTimeout(150);
    }
    async hide() {
        await this.page.evaluate(() => {
            const cursor = document.getElementById('tutorial-cursor');
            if (cursor)
                cursor.style.display = 'none';
        });
    }
}
//# sourceMappingURL=cursor.js.map