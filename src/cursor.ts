import type { Page, Locator } from '@playwright/test';
import { CURSOR_SVG } from './overlay-html.js';

export interface CursorOptions {
	/** Cursor glide: fixed ms, `0` = jump, `'auto'` = scales with distance */
	cursorMoveMs: number | 'auto';
	/** Peak scale mid-move (grows then settles back); `1` = off */
	cursorMoveScale?: number;
	pauseBeforeClick: number;
}

/** Glide duration: fixed when numeric; `auto` = 0.5 ms/px clamped to 150–600 ms. */
export function cursorMoveDuration(distance: number, opt: number | 'auto'): number {
	if (opt !== 'auto') return opt > 0 ? opt : 0; // negative / NaN = jump
	return Math.round(Math.min(600, Math.max(150, distance * 0.5)));
}

export class TutorialCursor {
	private page: Page;
	private options: CursorOptions;
	private x = 0;
	private y = 0;
	private initialized = false;

	constructor(page: Page, options: CursorOptions) {
		this.page = page;
		this.options = options;
	}

	switchPage(page: Page): void {
		this.page = page;
		this.initialized = false; // cursor must be re-injected into the new page
	}

	async initialize(): Promise<void> {
		if (this.initialized) return;

		await this.injectCursor();

		const viewport = this.page.viewportSize();
		if (viewport) {
			this.x = viewport.width / 2;
			this.y = viewport.height / 2;
		}

		this.initialized = true;
	}

	/** Inject cursor element into page */
	private async injectCursor(): Promise<void> {
		await this.page.evaluate((cursorSvg) => {
			if (document.getElementById('tutorial-cursor')) return;
			const cursor = document.createElement('div');
			cursor.id = 'tutorial-cursor';
			cursor.className = 'tutorial-cursor';
			cursor.innerHTML = cursorSvg;
			cursor.style.display = 'none';
			(document.getElementById('tutorial-zoom-layer') ?? document.body).appendChild(cursor);
		}, CURSOR_SVG);
	}

	/** Ensure cursor is visible (re-inject after navigation) */
	async ensureVisible(): Promise<void> {
		await this.injectCursor();
	}

	/** Sync the tracked position after the cursor was moved in-page (e.g. by a zoom). */
	setPosition(x: number, y: number): void {
		this.x = x;
		this.y = y;
	}

	async moveToElement(locator: Locator): Promise<void> {
		const box = await locator.boundingBox();
		if (!box) return;
		await this.moveTo(box.x + box.width / 2, box.y + box.height / 2);
	}

	async moveTo(targetX: number, targetY: number): Promise<void> {
		const ms = cursorMoveDuration(Math.hypot(targetX - this.x, targetY - this.y), this.options.cursorMoveMs);

		// One CDP round-trip per move: the browser animates left/top with a CSS
		// transition, so a slow page or loaded machine cannot make the cursor crawl.
		const scale = this.options.cursorMoveScale ?? 1.8;
		await this.page.evaluate(({ sx, sy, x, y, ms, scale }) => {
			const cursor = document.getElementById('tutorial-cursor');
			if (!cursor) return;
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
			const w = window as any;
			const token = (w.__tutorialCursorMove = (w.__tutorialCursorMove ?? 0) + 1);
			setTimeout(() => { if (w.__tutorialCursorMove === token) cursor.style.transition = 'none'; }, ms);
		}, { sx: this.x, sy: this.y, x: targetX, y: targetY, ms, scale });

		if (ms > 0) await this.page.waitForTimeout(ms);

		this.x = targetX;
		this.y = targetY;
		await this.page.mouse.move(targetX, targetY);
		await this.page.waitForTimeout(this.options.pauseBeforeClick);
	}

	async animateClick(): Promise<void> {
		await this.page.evaluate(() => {
			const cursor = document.getElementById('tutorial-cursor');
			if (cursor) {
				cursor.classList.add('tutorial-cursor-clicking');
				setTimeout(() => cursor.classList.remove('tutorial-cursor-clicking'), 150);
			}
		});
		await this.page.waitForTimeout(150);
	}

	async hide(): Promise<void> {
		await this.page.evaluate(() => {
			const cursor = document.getElementById('tutorial-cursor');
			if (cursor) cursor.style.display = 'none';
		});
	}
}
