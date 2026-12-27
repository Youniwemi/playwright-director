import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { scaffold } from '../src/site/scaffold.js';
import { applyTarget } from '../src/site/targets.js';
import type { SiteConfig, VideoManifest } from '../src/site/types.js';

const config: SiteConfig = { title: 'Docs', input: 'tutorials/', output: 'dist/', baseUrl: '/', lang: 'fr' };
const manifest: VideoManifest = { categories: {}, videos: [], ui: { heroTitle: 'Docs', heroSubtitle: 'Videos' } };
const SNIPPET = `<script>window.analytics = 'on';</script>`;

describe('head option (custom analytics)', () => {
	const tempDir = join(tmpdir(), `playwright-director-head-test-${process.pid}`);
	afterEach(() => rmSync(tempDir, { recursive: true, force: true }));
	const siteConfig = (c: SiteConfig) => {
		scaffold(c, manifest, tempDir);
		return JSON.parse(readFileSync(join(tempDir, 'src', 'data', 'site-config.json'), 'utf-8'));
	};

	it('passes the snippet to the templates', () => {
		expect(siteConfig({ ...config, head: SNIPPET }).head).toBe(SNIPPET);
	});

	it('adds nothing without the option', () => {
		expect('head' in siteConfig(config)).toBe(false);
	});

	it('can be set, replaced or removed by a build target', () => {
		const withTargets: SiteConfig = { ...config, head: '<meta name="a">', targets: { public: { head: SNIPPET }, quiet: { head: null } } };
		expect(siteConfig(applyTarget(withTargets)).head).toBe('<meta name="a">');
		expect(siteConfig(applyTarget(withTargets, 'public')).head).toBe(SNIPPET);
		expect('head' in siteConfig(applyTarget(withTargets, 'quiet'))).toBe(false);
	});
});
