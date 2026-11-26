import { existsSync, writeFileSync, cpSync, rmSync, mkdirSync, symlinkSync, readFileSync, readdirSync } from 'fs';
import { join, resolve, dirname } from 'path';
import { pathToFileURL, fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { createInterface } from 'readline';
import { scanTutorials } from './scan-tutorials.js';
import { generateManifest } from './generate-manifest.js';
import { scaffold } from './scaffold.js';
import { applyTarget } from './targets.js';
import type { SiteConfig } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const DEFAULT_CONFIG: SiteConfig = {
	title: 'Tutorials',
	input: 'tutorials/',
	output: 'tutorial-site-dist/',
	baseUrl: '/',
	lang: 'fr'
};

/**
 * Astro is playwright-director's dependency, not the consuming app's: resolve
 * it from here and link it into the scaffold's node_modules, so `astro/config`
 * and the compiled components' `astro/*` imports resolve from the build dir
 * under any linker (bun isolated, pnpm, npm workspaces). Returns the CLI path.
 */
export function linkAstro(buildDir: string): string {
	let pkgPath: string;
	try {
		pkgPath = createRequire(import.meta.url).resolve('astro/package.json');
	} catch {
		throw new Error('[build-site] astro is not installed next to playwright-director — reinstall playwright-director.');
	}
	const astroDir = dirname(pkgPath);
	// Link astro's siblings too: the prerender chunk bundled into <buildDir>/dist imports astro's
	// deps bare (cookie), and from there Node would otherwise reach a consumer's older hoisted copy.
	const modules = join(buildDir, 'node_modules');
	mkdirSync(modules, { recursive: true });
	const link = (name: string, target: string) => {
		const dest = join(modules, name);
		mkdirSync(dirname(dest), { recursive: true });
		rmSync(dest, { recursive: true, force: true });
		symlinkSync(target, dest, 'junction');
	};
	// Siblings first, then astro's own nested node_modules: where a hoisted install keeps a different
	// version next to astro, the nested one (what astro really uses) wins. Scopes are linked per package
	// so a nested @scope/x does not hide the sibling @scope/y.
	for (const dir of [dirname(astroDir), join(astroDir, 'node_modules')]) {
		if (!existsSync(dir)) continue;
		for (const name of readdirSync(dir)) {
			if (name.startsWith('.')) continue;
			if (name.startsWith('@')) {
				for (const pkg of readdirSync(join(dir, name))) link(`${name}/${pkg}`, join(dir, name, pkg));
			} else link(name, join(dir, name));
		}
	}
	const { bin } = JSON.parse(readFileSync(pkgPath, 'utf-8'));
	return join(astroDir, typeof bin === 'string' ? bin : bin.astro);
}

function ask(question: string): Promise<string> {
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	return new Promise((res) => {
		rl.question(question, (answer) => {
			rl.close();
			res(answer.trim().toLowerCase());
		});
	});
}

export interface BuildSiteOptions {
	/** Overrides config.baseUrl, e.g. "/help/" for a sub-path deployment */
	base?: string;
	/** Overrides config.theme */
	theme?: string;
	/** Overrides config.output */
	output?: string;
	/** Run `astro dev` on the scaffold (kept in <output>/.astro-build) instead of building */
	dev?: boolean;
	/** Never prompt (CI): a missing config is created with the defaults and used */
	yes?: boolean;
	/** Only these tutorials (slugs or ids) — all their languages and variants */
	only?: string[];
	/** Name of a config `targets` entry merged over the config, e.g. 'public' */
	target?: string;
}

/** `look` matches look, look.en, look-mobile.ar…; an exact id matches itself. */
export function matchesOnly(id: string, only: string[]): boolean {
	return only.some((s) => id === s || id.startsWith(`${s}.`) || id.startsWith(`${s}-`));
}

export async function buildSite(configPath?: string, options: BuildSiteOptions = {}) {
	const resolvedConfigPath = resolve(configPath || join(process.cwd(), 'tutorial-site.config.js'));

	let config: SiteConfig;

	if (existsSync(resolvedConfigPath)) {
		console.log(`  Using config: ${resolvedConfigPath}`);
		const imported = await import(pathToFileURL(resolvedConfigPath).href);
		config = { ...DEFAULT_CONFIG, ...imported.default };
	} else {
		console.log('  No config file found. Generating tutorial-site.config.js with defaults...');
		const configContent = `/** @type {import('playwright-director/site').SiteConfig} */
export default ${JSON.stringify(DEFAULT_CONFIG, null, 2)};
`;
		writeFileSync(resolvedConfigPath, configContent);
		console.log(`  Created ${resolvedConfigPath}`);

		const answer = options.yes || !process.stdin.isTTY ? 'y' : await ask('  Continue with defaults? [Y/n] ');
		if (answer && answer !== 'y' && answer !== 'yes') {
			console.log('  Edit the config file, then re-run build-site.');
			return;
		}
		config = { ...DEFAULT_CONFIG };
	}

	config = applyTarget(config, options.target);

	if (options.base) config.baseUrl = options.base;
	if (options.theme) config.theme = options.theme as SiteConfig['theme'];
	if (options.output) config.output = options.output;
	config.input = resolve(config.input);
	config.output = resolve(config.output);
	if (config.css) config.css = resolve(config.css);
	if (config.overrides) config.overrides = resolve(config.overrides);
	config.timelines = resolve(config.timelines ?? join(config.input, 'output'));
	config.videos = resolve(config.videos ?? join(config.input, 'videos'));
	console.log(`  Target: ${options.target ?? '(main config)'} → ${config.output}`);

	console.log(`\n  Scanning ${config.timelines} and ${config.videos} for tutorials...`);
	const tutorials = scanTutorials(config.input, config.timelines, config.videos).filter(
		(t) => !options.only?.length || matchesOnly(t.timeline.testName, options.only)
	);

	if (tutorials.length === 0) {
		console.error(
			`  No tutorials found: need .webm files in ${config.videos} (timelines in ${config.timelines}). Set \`videos\` / \`timelines\` in the config if they live elsewhere.`
		);
		process.exit(1);
	}

	console.log(`  Found ${tutorials.length} tutorial(s).`);

	const manifest = generateManifest(tutorials, config);
	console.log(
		`  Generated manifest: ${manifest.videos.length} videos, ${Object.keys(manifest.categories).length} categories.`
	);

	const tempDir = join(config.output, '.astro-build');
	console.log('  Scaffolding Astro project...');
	scaffold(config, manifest, tempDir);

	if (options.dev) {
		console.log('  Starting the dev server (Ctrl+C to stop)...');
		execFileSync(process.execPath, [linkAstro(tempDir), 'dev'], { cwd: tempDir, stdio: 'inherit' });
		return;
	}

	console.log('  Building static site...');
	try {
		execFileSync(process.execPath, [linkAstro(tempDir), 'build'], {
			cwd: tempDir,
			stdio: 'inherit',
			env: { ...process.env, NODE_ENV: 'production' }
		});
	} catch {
		console.error('  Astro build failed.');
		process.exit(1);
	}

	cpSync(join(tempDir, 'dist'), config.output, { recursive: true });
	rmSync(tempDir, { recursive: true, force: true });

	console.log(`\n  ✓ Site built to ${config.output}`);
	console.log(`  Open ${join(config.output, 'index.html')} to preview.\n`);
}
