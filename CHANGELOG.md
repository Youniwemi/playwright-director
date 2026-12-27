# Changelog

## 0.6.12

### Added

- **Your own header and footer** (`header` / `footer` options of the site config): raw HTML in place of the logo + title link and of the footer line, on every gallery page, both themes. One string, or one per language. The language links, theme links and app button stay. It is inserted without any check.

## 0.6.11

### Added

- **Custom analytics** (`head` option of the site config): raw HTML written as is in the `<head>` of every gallery page — your analytics snippet, a site verification tag, any other head tag. It is inserted without any check.

## 0.6.10

### Added

- **`encode` reporter option** (env `TUTORIAL_ENCODE`): `'always'` (default) encodes every video; `'auto'` copies the recording when the result fits in 25 MiB (Cloudflare Pages' limit per file) and encodes it otherwise; `'never'` always copies. A copy costs almost no CPU but is several times bigger. Voice sync is unchanged. Fast-forwarded videos are always encoded.

### Changed

- **The merge encodes about 7× cheaper.** VP9 now runs in realtime mode (`-deadline realtime -cpu-used 6`): a 38 s recording takes 7.5 CPU-seconds instead of 51, with no visible difference. Files are about 35% bigger (0.82 → 1.11 MB on that recording, video track only).

## 0.6.9

### Added

- **`langSeparator` option** (env `TUTORIAL_LANG_SEPARATOR`): `'-'` names `TUTORIAL_LANG` recordings `look-en` instead of `look.en`, so page URLs carry no dot (`/look-en/`). Default `'.'`: nothing changes. The site groups both forms, so a gallery can mix them while it migrates (rename video, `_timeline.json` + its `testName`, transcript, poster and steps, then redirect `/<slug>.<lang>/`).

## 0.6.8

### Added

- **Video sitemap.** `sitemap.xml` now carries a Google `<video:video>` entry for every video page that has a poster: thumbnail, title, description (followed by the step titles), video file URL, duration and publication date. Nothing to configure; needs a full `baseUrl` like the rest of the SEO output.
- Demo gallery: a tour of the Académie site filmed on the site itself, desktop and mobile (`e2e/zz-academy-tour.spec.ts`).

### Changed

- **Académie video page is laid out as a watch page.** `<main>` now holds only a bar (course button + breadcrumb), the player (full page width, letterboxed past 78vh) and its title, description and links. The thumbnail strip, step guide and prev/next sit below it, beside the call-to-action (`<aside>`, only when there is an app link). Before, the player shared its row with the course sidebar and `<main>` wrapped the whole page. Aim: make the single video the page's unmistakable main content for Google's "video isn't on a watch page" classification — no guarantee, the classifier is opaque. Overrides of `src/theme/VideoPage.astro` or rules on `.ac-video` (no longer a grid — see `.ac-video-body`) need a look.
- **The course list is a drawer**, on phones and desktop alike: a button above the player shows the section and position ("Payroll 1/4") and opens a modal `<dialog>` docked on the start side (Esc, backdrop click or × closes; focus returns to the button). It no longer sits beside the player nor at the bottom of the page on phones.
- The steps open with a heading, "Step by step — Jump straight to the step you need." (strings `stepsTitle`, `stepsHint`, en/fr/ar, overridable through `strings`).

## 0.6.7

### Changed

- **Cursor moves are one browser round-trip.** `moveTo` used to run `mouseSteps` (25) × (`page.evaluate` + 16 ms wait). Every evaluate is a CDP round-trip; on a loaded machine or busy page each took long, so one move crawled for seconds. Now a single `evaluate` sets a CSS transition (`left`/`top`, eased) and the target; the browser animates at its own frame rate.
- New option **`cursorMoveMs`** (default `'auto'`): `'auto'` scales the glide with distance (0.5 ms/px, clamped 150–600 ms, ease-in-out); a number is a fixed duration, `0` = jump. Explicit values win over pace defaults. `pauseBeforeClick` still starts after the move ends.
- New option **`cursorMoveScale`** (default `1.8`, `1` = off): the cursor swells to this scale mid-move and settles back, for a bit of drama.
- **`mouseSteps` is deprecated and ignored.**

### Fixed

- **`build-site` in monorepos:** besides `astro`, it now links astro's sibling packages (and astro's own nested `node_modules`, which win over same-named siblings) into the build dir. The prerender chunk imports `cookie` bare; it used to resolve to a consumer's hoisted `cookie@0.6` (SvelteKit) and the build failed on `parseCookie`.
- The cursor no longer lags `zoom()` after a move (the glide transition is cleared once landed).

## 0.6.5

### Added

- **`--tutorial-overlay-bottom`** (and `--tutorial-overlay-bottom-mobile`) — inset of the
  bottom overlay cards (`BL`/`BR`). It defaults to `--tutorial-overlay-top`, so existing
  setups look the same. Raise it when the recorded video is shorter than the viewport
  (headless Chrome 154+ records a 1280x808 viewport as 1280x720; `108px` keeps the card
  in the picture; from a test, set it inline on `<html>` with `style.setProperty`). Before, the bottom cards reused `--tutorial-overlay-top` and could not
  be moved on their own.

### Changed

- `sharp` is now a regular dependency (was an optional peer), so step screenshots and
  posters are always WebP.
- `astro` bumped to `^7.4.4` (security fixes); `@types/sharp` removed.

## 0.6.3

### Added

- **Build targets** — `targets: { <name>: { …overrides } }` in the site config,
  picked with `build-site --target <name>` (or `--target=<name>`): the target is
  deep-merged over the config (objects merged, arrays and values replaced, `null`
  deletes a key). One config builds an internal and a public site. An unknown
  name fails and lists the targets; the build log prints the target used.
- **`tutorials.exclude` / `tutorials.include`** — `{ categories?: string[], slugs?: string[] }`
  (slugs are globs: `admin-*`). A tutorial is published if it matches `include`
  (or there is none) and not `exclude`; its languages and variants follow it.
  An excluded tutorial leaves nothing in the output: no page, embed payload,
  `embed/index.json` entry, video/poster/screenshot, sitemap or search entry,
  count or duration. Sections and role chips left empty are hidden. An excluded
  `featured` falls back to the first published tutorial (warning); excluded
  `items` / `premium` slugs warn; nothing left to publish fails.

### Changed

- `videos/` in the built site only holds the published tutorials' files (video,
  `-poster`, `-step-N`) instead of a copy of the whole folder — `--only` builds
  no longer ship the other videos either.
- A published tutorial whose category is not in `tutorials.categories` now
  warns: removing a section from the config does not unpublish its tutorials —
  use `exclude.categories`.

## 0.6.2

### Fixed

- **Languages grouped by test, not by id** — recordings named after their
  translated title (`creer-ma-facture`, `create-my-invoice.en`) now form one
  tutorial: the manifest `slug`, `langs`, `featured`, `items`/`links`/`premium`,
  language switch, prev/next and hreflang use the site-language recording's
  slug, found by `testFile` + `testTitle` + variant. Ids and URLs are unchanged.

## 0.6.1

### Changed

- **Role chips** — the Académie hero chips now come from `tutorials.roles`
  (`{ id: { label, sections } }`): one chip per reader profile ("Je suis
  comptable"), a click shows only that profile's sections, "All" resets. They
  combine with search and the variant filter.

### Migration

- The 0.6.0 section chips are gone (they repeated the table of contents).
  Add `tutorials.roles` to get chips back.

## 0.6.0

### Added

1. **Académie theme** (new default) — hero with search and section chips, a
   featured "start here" video, side table of contents, numbered cards
   (thumbnail = quick view, title = page), video page with a course sidebar
   and a "your turn" call-to-action. The quick-view dialog takes the video's
   aspect ratio.
2. **Theme system** — `theme: 'academy' | 'classic'` (`build-site --theme`),
   built from shared components. Customize with `tokens` (`--pd-*`), `css`,
   `overrides` (folder copied over the site `src/`) and `googleFonts`.
   `themeSwitcher` links builds of the same gallery.
3. **Sections** — `categories.<id>.items` sets the reading order, `blurb`,
   `featured`, `premium` (PRO badge); computed stats ("3 videos · ~4 min").
4. **App and docs links** — test option `links: { app, docs }` or config
   `tutorials.links`, resolved on `appUrl` / `docsUrl` (`{lang}` replaced).
5. **SEO** (full `baseUrl`) — VideoObject JSON-LD with chapter `Clip`s,
   canonical, hreflang, Open Graph; `sitemap.xml`, `robots.txt`, `links.json`.
6. **CLI** — `build-site --output=<dir>` and `--dev` (astro dev, live reload).
7. **Demo** — the GitHub Pages gallery is built in both themes, with docs links.
8. **Tests** — `e2e/site.spec.ts`: both themes, fr + ar, no overflow at
   375 / 1280 px, search, chapter seek and `?t=`, axe.

### Fixed

- RTL: prev/next arrows were mirrored twice (`‹ ›` are already
  bidi-mirrored); the course sidebar chevron pointed sideways.
- Contrast (WCAG AA): Classic primary `#6366f1` → `#4f46e5` (4.46:1 → 6.3:1 on
  white; also the widget fallback accent); Académie section counts.

### Migration

- The default look changes to Académie. Set `theme: 'classic'` to keep the
  previous one. `primaryColor` / `font` still work (= `tokens.primary` /
  `tokens.fontBody`).
- Classic's default primary is now `#4f46e5`: set `tokens.primary` to keep
  the old color.

## 0.5.0

### Added

1. **Monorepo / bun workspace** — `build-site` resolves astro from
   playwright-director itself; the consuming app needs no `astro` dependency.
   Proven with bun, pnpm and npm on `tests/fixtures/workspace`
   (`PD_WORKSPACE_TEST=1 npm test`). Site config `timelines` / `videos` point
   at non-default output dirs.
2. **Headless data API** — `import { load, loadIndex } from 'playwright-director/client'`
   or `PlaywrightDirector.load()` from `widget.js`. Payloads carry
   `schemaVersion: 1`; JSON Schema in `schemas/embed-v1.schema.json`. Clear
   errors for 404 (lists the index URL) and CORS/network failures.
3. **Per-language tutorials** — `TUTORIAL_LANG=xx` records a spec per language
   (outputs suffixed `.<lang>`). Gallery groups languages by slug, writes
   `embed/<slug>.<lang>.json` (+ `embed/<slug>.json` = default language).
4. **i18n** — site chrome in en/fr/ar (override with `strings` in the config),
   one home page per language (`/`, `/en/`, `/ar/`), RTL pages; widget strings
   in en/fr/ar, chosen from `data-tutorial-lang` or `<html lang>`.
5. **Theming** — the widget reads `--pd-accent`, `--pd-surface`, `--pd-text`,
   `--pd-muted`, `--pd-border`, `--pd-radius`, `--pd-font`, `--pd-focus-ring`
   defined by the app.
6. **Accessible widget** — native modal `<dialog>` (focus trap, Esc, focus
   return), chapter list with `aria-current`, arrow/Home/End keys, 44px
   targets. `e2e/widget.spec.ts` runs axe on fr and ar.
7. **Chapters** — every step has `at` (seconds), `key`, a human `title`;
   tutorials have `durationSeconds` and a recorded `poster`. Clicking a step
   on the site or in the widget seeks the video.
8. **Deploy** — `_headers` (CORS + cache) generated for Cloudflare Pages /
   Netlify (`cors: false` disables it); `baseUrl` may be a bare path;
   `build-site --base=/help/`.
9. **Voice cache** — clips live in `tutorials/.cache/voice`
   (`TUTORIAL_VOICE_DIR`), served to the page with `page.route`; nothing is
   written to `static/` anymore. Clips from the old `static/audio/tutorial-voice/`
   are adopted once.
10. **CLI** — `build-site -y` (never prompts; automatic without a TTY),
    `build-site --only=<slug,...>`. README documents re-recording one tutorial
    (`npx playwright test -g`) and the `tutorial-transcript apply` round-trip.
    macOS Arabic voice is now `Majed`.

### Deferred

- **Site theming beyond `primaryColor` / `font`** — `--pd-*` variables cover
  the widget, which is what apps embed; no demand yet for a full site theme.
- **`serve` command with Range support** — any static server does it
  (`npx http-server <output>`); not worth a new command and dependency.

### Migration

- Remove `astro` from your app's devDependencies.
- Delete `static/audio/tutorial-voice/` once a run has adopted the clips;
  add `tutorials/.cache/` to `.gitignore`.
- Drop any hand-written `_headers`: the build writes one.
- Embed payload steps now have `at`, `key` and a human `title`; read
  `schemaVersion` before relying on fields.
