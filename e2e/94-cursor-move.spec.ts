import { test, expect } from '@playwright/test';
import { Tutorial } from '../src/index.js';

test.describe('cursor move', () => {
	test.skip(process.env.TUTORIAL_MODE !== 'true', 'run with TUTORIAL_MODE=true');

	test('A to B is one fast glide', { tag: '@tutorial' }, async ({ page }) => {
		await page.goto('about:blank');
		await page.setContent(
			'<html><body style="margin:0"><button id="a" style="position:absolute;left:100px;top:100px;width:120px;height:50px">A</button><button id="b" style="position:absolute;left:900px;top:500px;width:120px;height:50px">B</button></body></html>'
		);

		const tutorial = new Tutorial(page, {
			title: 'Cursor move',
			testName: 'cursor-move',
			testTitle: 'A to B is one fast glide',
			testFile: '94-cursor-move.spec.ts',
			projectName: 'chromium',
			lang: 'en',
			backgroundMusic: '',
			enableVoice: false,
			pauseBeforeClick: 600 // long hold so frames before/after the glide are easy to tell apart
		});

		tutorial.step('Move to A', async () => {
			await tutorial.click(page.locator('#a'));
		});

		tutorial.step('Move to B', async () => {
			await tutorial.click(page.locator('#b'));
			// Landed: no leftover transition (it would lag zoom(), which rewrites left/top every frame), swell settled
			const cursor = await page.evaluate(() => {
				const c = document.getElementById('tutorial-cursor')!;
				return { transition: c.style.transition, scale: getComputedStyle(c).scale };
			});
			expect(cursor.transition).toContain('none');
			expect(['1', 'none']).toContain(cursor.scale);
		});

		await tutorial.complete();
	});
});
