import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { Server } from 'http';
import { execFileSync } from 'child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { buildSite } from '../src/site/build-site.js';
import { serveStatic } from './static-server.js';

/**
 * The built gallery, both themes, fr + ar: layout at phone and desktop width, search,
 * chapter seeking (+ `?t=`), axe, the `head`, `header` and `footer` options. Builds each theme with and without
 * the options, from a generated 12 s video (needs ffmpeg).
 */
const THEMES = ['academy', 'classic'] as const;
const HEAD = `<script>window.analytics = 'on';</script>`;
const HEADER = {
	fr: `<a href="https://example.com/fr">Exemple</a> <a href="https://example.com/fr/pricing">Tarifs</a>`,
	ar: `<a href="https://example.com/ar">مثال</a> <a href="https://example.com/ar/pricing">الأسعار</a>`
};
const FOOTER = {
	fr: `<a href="https://example.com/fr/terms">Conditions</a> · © Exemple`,
	ar: `<a href="https://example.com/ar/terms">الشروط</a> · © مثال`
};
let root: string;
const servers: Server[] = [];
const origins: Record<string, string> = {};

const serve = async (dir: string) => {
	const { origin, server } = await serveStatic(dir);
	servers.push(server);
	return origin;
};

/** Every built page of a site: 2 homes, 4 video pages */
const pagesOf = (site: string) => {
	const files = (readdirSync(join(root, site), { recursive: true }) as string[]).filter((f) => f.endsWith('.html'));
	expect(files.length).toBeGreaterThanOrEqual(6);
	return files.map((file) => ({ file, html: readFileSync(join(root, site, file), 'utf-8') }));
};
const count = (html: string, text: string) => html.split(text).length - 1;

test.beforeAll(async () => {
	test.setTimeout(240_000);
	root = mkdtempSync(join(tmpdir(), 'pd-site-e2e-'));
	const videos = join(root, 'videos');
	const timelines = join(root, 'timelines');
	mkdirSync(videos, { recursive: true });
	mkdirSync(timelines, { recursive: true });
	execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=10', '-t', '12', '-c:v', 'libvpx', '-b:v', '100k', '-y', join(videos, 'look.fr.webm')]);
	const texts = {
		fr: { title: 'Personnaliser l’apparence', steps: ['Ouvrez l’onglet', 'Choisissez le fond'] },
		ar: { title: 'تخصيص المظهر', steps: ['افتح التبويب', 'اختر الخلفية'] }
	};
	for (const [lang, t] of Object.entries(texts)) {
		if (lang !== 'fr') copyFileSync(join(videos, 'look.fr.webm'), join(videos, `look.${lang}.webm`));
		// A second tutorial in another section, for the role chips
		copyFileSync(join(videos, 'look.fr.webm'), join(videos, `pay.${lang}.webm`));
		writeFileSync(
			join(timelines, `pay.${lang}_timeline.json`),
			JSON.stringify({ testName: `pay.${lang}`, testTitle: 'pay', title: 'Paie', feature: 'payroll', lang, totalDurationMs: 12000, steps: [] })
		);
		writeFileSync(
			join(timelines, `look.${lang}_timeline.json`),
			JSON.stringify({
				testName: `look.${lang}`,
				testTitle: 'look',
				title: t.title,
				feature: 'settings',
				lang,
				totalDurationMs: 12000,
				steps: t.steps.map((title, i) => ({ step: i + 1, title, text: `${title}.`, startMs: i * 6000, durationMs: 0, audioFile: '' }))
			})
		);
	}
	const build = async (name: string, options: object) => {
		const output = join(root, name);
		// .mjs: Playwright's loader turns a .js config outside a "type": "module" package into CommonJS
		const configPath = join(root, `${name}.config.mjs`);
		writeFileSync(configPath, `export default ${JSON.stringify({ title: 'Aide', input: root, timelines, videos, output, lang: 'fr,ar', baseUrl: '/', tutorials: { roles: { payroll: { label: { fr: 'Je gère la paie', ar: 'أدير الأجور' }, sections: ['payroll'] } } }, ...options })};`);
		await buildSite(configPath);
		return output;
	};
	for (const theme of THEMES) {
		origins[theme] = await serve(await build(theme, { theme, head: HEAD, header: HEADER, footer: FOOTER }));
		await build(`${theme}-plain`, { theme });
	}
});

test.afterAll(() => {
	for (const s of servers) s.close();
	rmSync(root, { recursive: true, force: true });
});

for (const theme of THEMES) {
	test.describe(`${theme} site`, () => {
		test('head option: once in the <head> of every page', () => {
			for (const { file, html } of pagesOf(theme)) {
				expect(count(html, HEAD), file).toBe(1);
				expect(html.split('</head>')[0], file).toContain(HEAD);
			}
		});

		test('header and footer options: once on every page, in its language, language links kept', () => {
			for (const { file, html } of pagesOf(theme)) {
				const [lang, other] = html.includes('<html lang="ar"') ? (['ar', 'fr'] as const) : (['fr', 'ar'] as const);
				for (const option of [HEADER, FOOTER]) {
					expect(count(html, option[lang]), file).toBe(1);
					expect(count(html, option[other]), file).toBe(0);
				}
				expect(html, file).not.toContain('playwright-director</span>'); // the default footer
				for (const l of ['fr', 'ar']) expect(count(html, `hreflang="${l}"`), file).toBe(1);
			}
		});

		test('without the options: the default header and footer', () => {
			const logo = { academy: 'class="ac-logo"', classic: 'class="logo"' }[theme];
			for (const { file, html } of pagesOf(`${theme}-plain`)) {
				expect(html, file).toMatch(new RegExp(`<a href="[^"]*" ${logo}`));
				expect(html, file).toContain(`© ${new Date().getFullYear()} Aide</span>`);
				expect(count(html, 'playwright-director</span>'), file).toBe(1);
			}
		});

		for (const width of [375, 1280]) {
			test(`no horizontal overflow at ${width}px (fr + ar, home + video page)`, async ({ page }) => {
				await page.setViewportSize({ width, height: 800 });
				for (const path of ['', 'ar/', 'look.fr/', 'look.ar/']) {
					await page.goto(origins[theme] + path);
					expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path || 'home').toBeLessThanOrEqual(0);
				}
			});
		}

		test('a chapter button seeks the video and marks its step; ?t= starts there', async ({ page }) => {
			await page.goto(origins[theme] + 'look.fr/');
			const video = page.locator('#tutorial-video');
			await video.evaluate((v: HTMLVideoElement) => new Promise((r) => (v.readyState ? r(null) : v.addEventListener('loadedmetadata', r))));
			await page.locator('.step-time').nth(1).click();
			await expect.poll(() => video.evaluate((v: HTMLVideoElement) => Math.floor(v.currentTime))).toBeGreaterThanOrEqual(6);
			await expect(page.locator('[data-at="6"][aria-current="step"]')).toHaveCount(1);

			await page.goto(origins[theme] + 'look.fr/?t=6');
			await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThanOrEqual(6);
		});

		for (const [lang, path] of [['fr', ''], ['ar', 'ar/']]) {
			test(`axe: no violations on the ${lang} home and video page`, async ({ page }) => {
				// Off-screen cards sit at 25% opacity until the scroll-linked rise plays; reduced motion turns it off
				await page.emulateMedia({ reducedMotion: 'reduce' });
				for (const p of [path, `look.${lang}/`]) {
					await page.goto(origins[theme] + p);
					expect(await page.locator('html').getAttribute('dir')).toBe(lang === 'ar' ? 'rtl' : 'ltr');
					const { violations } = await new AxeBuilder({ page }).analyze();
					expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`), p || 'home').toEqual([]);
				}
			});
		}
	});
}

test('academy video page is a watch page: <main> holds only the full-width player block, steps below, course list in a drawer', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(origins.academy + 'look.fr/');
	await expect(page.locator('main')).toHaveCount(1);
	await expect(page.locator('main #tutorial-video, main h1')).toHaveCount(2);
	await expect(page.locator('main .ac-course, main .steps-text, main .step-strip')).toHaveCount(0);
	// The steps open with a heading inviting to jump to a step; it names the section
	await expect(page.getByRole('region', { name: 'Étape par étape' }).locator('.step-time')).toHaveCount(2);
	await expect(page.locator('.ac-steps-head p')).toHaveText('Allez directement à l’étape qui vous intéresse.');
	const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
	const [main, video, steps] = [await box('main'), await box('#tutorial-video'), await box('.ac-video-steps')];
	expect(video.width).toBeGreaterThan(main.width - 2);
	expect(steps.y).toBeGreaterThanOrEqual(main.y + main.height);

	// Course list: out of the page until its button opens the drawer; Esc closes and restores the button state
	for (const width of [1280, 375]) {
		await page.setViewportSize({ width, height: 800 });
		const toggle = page.locator('.ac-course-toggle');
		await expect(page.locator('.ac-course')).toBeHidden();
		await expect(toggle).toHaveAttribute('aria-expanded', 'false');
		await toggle.click();
		await expect(page.getByRole('dialog', { name: 'Contenu du parcours' }).locator('a[aria-current="page"]')).toBeVisible();
		await expect(toggle).toHaveAttribute('aria-expanded', 'true');
		expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
		const { violations } = await new AxeBuilder({ page }).include('#ac-course-drawer').analyze();
		expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + n.failureSummary).join(' | ')}`)).toEqual([]);
		await page.keyboard.press('Escape');
		await expect(page.locator('.ac-course')).toBeHidden();
		await expect(toggle).toHaveAttribute('aria-expanded', 'false');
	}
});

test('academy search filters the cards and shows the empty state', async ({ page }) => {
	await page.goto(origins.academy);
	const search = page.locator('#ac-search-input');
	await search.fill('apparence');
	await expect(page.locator('.ac-card:visible')).toHaveCount(1);
	await search.fill('zzz');
	await expect(page.locator('.ac-card:visible')).toHaveCount(0);
	await expect(page.locator('.ac-empty')).toBeVisible();
	await expect(page.locator('.ac-empty')).toContainText('zzz');
});

test('academy role chips show only their sections, "All" resets', async ({ page }) => {
	await page.goto(origins.academy);
	const chip = page.getByRole('button', { name: 'Je gère la paie' });
	await chip.click();
	await expect(chip).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('.ac-card:visible')).toHaveCount(1);
	await expect(page.locator('#settings')).toBeHidden();
	await expect(page.locator('.ac-toc li:visible')).toHaveCount(1);
	await page.getByRole('button', { name: 'Tous' }).click();
	await expect(page.locator('.ac-card:visible')).toHaveCount(2);
});
