import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { scaffold } from '../src/site/scaffold.js';
import { applyTarget } from '../src/site/targets.js';
import type { SiteConfig, VideoManifest } from '../src/site/types.js';

const config: SiteConfig = { title: 'Docs', input: 'tutorials/', output: 'dist/', baseUrl: '/', lang: 'fr,en' };
const manifest: VideoManifest = { categories: {}, videos: [], ui: { heroTitle: 'Docs', heroSubtitle: 'Videos' } };
const HTML = `<a href="https://example.com">Example</a>`;
const PER_LANG = { fr: `<a href="https://example.com/fr">Exemple</a>`, en: HTML };

describe.each(['header', 'footer'] as const)('%s option', (option) => {
	const tempDir = join(tmpdir(), `playwright-director-${option}-test-${process.pid}`);
	afterEach(() => rmSync(tempDir, { recursive: true, force: true }));
	const siteConfig = (c: SiteConfig) => {
		scaffold(c, manifest, tempDir);
		return JSON.parse(readFileSync(join(tempDir, 'src', 'data', 'site-config.json'), 'utf-8'));
	};

	it('passes the HTML to the templates', () => {
		expect(siteConfig({ ...config, [option]: HTML })[option]).toBe(HTML);
	});

	it('accepts one HTML per language', () => {
		expect(siteConfig({ ...config, [option]: PER_LANG })[option]).toEqual(PER_LANG);
	});

	it('adds nothing without the option', () => {
		expect(option in siteConfig(config)).toBe(false);
	});

	it('can be set, replaced or removed by a build target', () => {
		const withTargets: SiteConfig = { ...config, [option]: PER_LANG, targets: { public: { [option]: HTML }, plain: { [option]: null } } };
		expect(siteConfig(applyTarget(withTargets))[option]).toEqual(PER_LANG);
		expect(siteConfig(applyTarget(withTargets, 'public'))[option]).toBe(HTML);
		expect(option in siteConfig(applyTarget(withTargets, 'plain'))).toBe(false);
	});
});
