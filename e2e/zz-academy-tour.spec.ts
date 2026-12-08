import { test, expect } from '@playwright/test';
import type { Server } from 'http';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { tmpdir } from 'os';
import { pathToFileURL } from 'url';
import { Tutorial, mobileStage } from '../src/index.js';
import { buildSite } from '../src/site/build-site.js';
import { serveStatic } from './static-server.js';

/**
 * A tour of the Académie gallery, filmed on the gallery itself: the site is built here from the
 * recordings the specs before this one left in tutorials/ (hence the `zz-` prefix: it runs last),
 * served locally, and visited like a reader would — search, role chips, a video page, its steps,
 * the course drawer.
 *
 *   TUTORIAL_MODE=true npx playwright test                                             # desktop cut
 *   TUTORIAL_MODE=true TUTORIAL_VARIANT=mobile npx playwright test e2e/zz-academy-tour  # phone cut
 *
 * Skipped when tutorials/ holds no recording of the zoom and fast-forward demos (a plain run).
 */
// Desktop cut at the full 1280x720 (Playwright's default video is scaled down to 800x450); the phone cut keeps mobileStage's size
test.use({ ...(process.env.TUTORIAL_MODE === 'true' ? { video: { mode: 'on' as const, size: { width: 1280, height: 720 } } } : {}), ...mobileStage(1) });

const ROOT = resolve('tutorials');
const VIDEOS = join(ROOT, 'videos');
const NEEDED = ['zoom-demo.webm', 'fast-forward-demo.webm'];
const recorded = existsSync(VIDEOS) && NEEDED.every((f) => readdirSync(VIDEOS).includes(f));

let origin: string;
let server: Server | undefined;
let out: string;

test.beforeAll(async () => {
	if (!recorded) return;
	test.setTimeout(240_000);
	out = mkdtempSync(join(tmpdir(), 'pd-academy-tour-'));
	// The repo's own gallery config, served from the root of a local server. An earlier take of this
	// tour stays out of the gallery it films. `.mjs`: see site.spec.ts.
	const configPath = join(out, 'tour.config.mjs');
	writeFileSync(
		configPath,
		`import base from ${JSON.stringify(pathToFileURL(resolve('tutorial-site.config.js')).href)};
export default { ...base, input: ${JSON.stringify(ROOT)}, output: ${JSON.stringify(join(out, 'site'))}, baseUrl: '/', themeSwitcher: undefined, targets: undefined,
	tutorials: { ...base.tutorials, exclude: { slugs: ['academy-tour'] } } };`
	);
	await buildSite(configPath);
	({ origin, server } = await serveStatic(join(out, 'site')));
});

test.afterAll(() => {
	server?.close();
	if (out) rmSync(out, { recursive: true, force: true });
});

test('a tour of the Académie help center', { tag: '@tutorial' }, async ({ page }) => {
	test.skip(!recorded, 'needs the recordings of the other specs in tutorials/ (run the suite in TUTORIAL_MODE first)');
	test.slow();

	const tutorial = new Tutorial(page, {
		title: 'Your help center, built from your tests',
		testName: 'academy-tour',
		testTitle: 'a tour of the Académie help center',
		testFile: 'zz-academy-tour.spec.ts',
		projectName: 'chromium',
		lang: 'en',
		audioBaseUrl: origin,
		backgroundMusic: '',
		overlayPosition: 'BR',
		scenes: { site: { label: 'Help center', baseUrl: origin } },
		focus: 'site'
	});
	const site = tutorial.scene('site');

	await tutorial.stage();
	await tutorial.goto('site', '/');

	tutorial.context('Your tests already know your product', {
		style: 'goal',
		text: 'One command turns their recordings into a help center. Here is what your users get — nothing on this site was written by hand.'
	});

	tutorial.step('Search for what you need', async () => {
		await tutorial.typeSlowly(site.locator('#ac-search-input'), 'zoom');
		await expect(site.locator('.ac-card:visible')).toHaveCount(1);
		await page.waitForTimeout(900);
		await site.locator('#ac-search-input').fill('');
	}, { explain: 'The cards filter as you type, across every section.' });

	tutorial.step('Or pick your profile', async () => {
		await tutorial.click(site.locator('.ac-chips .ac-chip', { hasText: 'I polish videos' }));
		await page.waitForTimeout(1200);
		await tutorial.click(site.locator('.ac-chips .ac-chip').first());
	}, { explain: 'A profile keeps only the sections that matter to it.' });

	tutorial.step('Open a tutorial', async () => {
		await tutorial.click(site.locator('.ac-card[data-video-id="zoom-demo"] .video-title'));
		await expect(site.locator('h1')).toHaveText('Zooming on what matters');
		await tutorial.zoom(site.locator('#tutorial-video'), { duration: 1400 });
	}, { explain: 'Each video has its own page, and the player comes first, across the full width.', overlayPosition: 'TR' });

	tutorial.step('Jump straight to a step', async () => {
		await tutorial.click(site.locator('.step-time').nth(2));
		await expect(site.locator('.step-row[aria-current="step"]')).toHaveCount(1);
		await page.waitForTimeout(1500);
		await site.locator('#tutorial-video').evaluate((v: HTMLVideoElement) => v.pause());
	}, { explain: 'Every step is listed under the video. Its play button starts the video at that exact moment.', overlayPosition: 'TR' });

	tutorial.step('Or read instead of watching', async () => {
		await tutorial.click(site.locator('.step-row-head').nth(1));
		await expect(site.locator('.step-row-head').nth(1)).toHaveAttribute('aria-expanded', 'true');
		await page.waitForTimeout(1200);
	}, { explain: 'A step opens on its screenshot, for readers in a hurry.', overlayPosition: 'TR' });

	tutorial.step('Move on to the next tutorial', async () => {
		await tutorial.click(site.locator('.ac-course-toggle'));
		await expect(site.locator('#ac-course-drawer')).toBeVisible();
		await page.waitForTimeout(1000);
		await tutorial.click(site.locator('.ac-course a[href*="fast-forward-demo"]'));
		await expect(site.locator('h1')).not.toHaveText('Zooming on what matters');
	}, { explain: 'The whole course sits in a drawer, one click away, and never crowds the video.' });

	await tutorial.complete('Search, steps and a course outline, all generated. Your next test is your next tutorial.');

	// Plain runs reach here too: the tour ends on the fast-forward page with the drawer gone
	await expect(site.locator('#ac-course-drawer')).toBeHidden();
	await expect(site.locator('main #tutorial-video')).toBeVisible();
});
