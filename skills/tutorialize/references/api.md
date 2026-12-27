# API Reference — playwright-director

Technical reference for the `Tutorial` class, timing model, and implementation rules.

## 1. Setup

```typescript
import { Tutorial } from 'playwright-director';

const tutorial = new Tutorial(page, {
  title: 'My Tutorial',
  lang: 'en',
  audioBaseUrl: 'http://localhost:5173',
  testTitle: testInfo.title,
  testFile: testInfo.file,
  projectName: testInfo.project.name,
  backgroundMusic: '',
});
```

Or use a fixture that wraps this (the consuming project typically provides a `tutorial` fixture in its test setup).

### Constructor options

| Option | Type | Default | Description |
|---|---|---|---|
| `title` | `string` | *required* | Overlay title |
| `lang` | `string` | `'en'` (`env TUTORIAL_LANG` wins) | Narration + TTS language. `TUTORIAL_LANG=xx` records one spec per language: outputs get `.<lang>` (`-<lang>` with `langSeparator: '-'` / `TUTORIAL_LANG_SEPARATOR=-`; leave it unset for the site's main language); read `tutorial.lang` to drive the app UI (`?lang=`) |
| `translate` | `(key: string) => string` | identity | i18n function — pass your `t()` |
| `audioBaseUrl` | `string` | `'http://localhost:5173'` | Origin the narration plays from — Playwright serves the clips from `tutorials/.cache/voice` (`TUTORIAL_VOICE_DIR`) |
| `testTitle` | `string` | auto | Raw test title (for reporter matching) |
| `testFile` | `string` | `''` | Test file path (metadata) |
| `projectName` | `string` | `''` | Playwright project name |
| `enableVoice` | `boolean` | `true` | TTS enabled |
| `voiceName` | `string` | auto | TTS voice override |
| `voiceRate` | `number` | `1.0` | Speech rate multiplier |
| `backgroundMusic` | `string` | `''` | Music file URL |
| `musicVolume` | `number` | `0.15` | Music volume (0–1) |
| `voiceVolume` | `number` | `2.5` | Voice volume multiplier |
| `stepDelay` | `number` | `500` | Delay between steps (ms) |
| `cursorMoveScale` | `number` | `1.8` | Cursor swells to this scale mid-move, then settles; `1` = off |
| `cursorMoveMs` | `number \| 'auto'` | `'auto'` | Cursor move duration: `'auto'` = by distance (150–600 ms, eased), number = fixed ms, `0` = jump; one CSS transition. `mouseSteps` is deprecated and ignored |
| `customStyles` | `string` | built-in | CSS for overlay |
| `overlayPosition` | `'TL' \| 'TR' \| 'BL' \| 'BR'` | `'TR'` | Overlay corner position |
| `links` | `{ app?, docs? }` | — | Gallery buttons + docs cross-links: paths on the site's `appUrl` / `docsUrl`, or full URLs. No effect on the recording (`site.md` §5) |
| `pace` | `'walkthrough' \| 'snippet' \| 'demo'` | `env TUTORIAL_PACE`, else `'walkthrough'` | Rendering cut of the same written tutorial (§15). Non-walkthrough paces suffix `testName` `-<pace>` (after the variant). Read `tutorial.pace` in the spec if needed |
| `variant` | `string` | `env TUTORIAL_VARIANT` | Suffixes `testName` (`<testName>-<variant>`) so a second recording never overwrites the first. `'mobile'` also compacts the overlay and pins the multi-scene split (see below) |

## 2. Core Methods

### `tutorial.context(key, options?)`

Add a context screen — an overlay card that explains something before the next steps.

```typescript
tutorial.context('Setting Up Your Company', {
  text: 'This will configure your invoicing identity',
  style: 'goal',        // 'goal' | 'clarification' | 'attention'
  voiceText: '...',      // TTS override (optional)
});
```

**Queued — no `await`.** Executed in order when `complete()` runs.

| Style | Icon | Use |
|---|---|---|
| `goal` | 🎯 | Tutorial opening — the ONE objective |
| `clarification` | 💡 | Framing before a complex section |
| `attention` | ⚠️ | Important warning |

### `tutorial.step(key, action, options?)`

Add a step — an action wrapped in narration and visual effects.

```typescript
// Simple step — action during title narration
tutorial.step('Save the document', async () => {
  await tutorial.click(page.locator('button[type="submit"]'));
});

// Two-phase — "do" narration, then action during "explain"
tutorial.step('Company Name', async () => {
  await tutorial.typeSlowly('input[name="name"]', 'ACME Corp');
}, {
  do: 'Enter your company name',
  explain: 'This will appear on all your invoices',
});

// With voiceText override (for acronym pronunciation)
tutorial.step('Tax Identifier', async () => {
  await tutorial.typeSlowly('input[name="ice"]', '001234567000089');
}, {
  do: 'Enter the ICE number',
  explain: 'ICE identifies your company for tax purposes',
  voiceText: "Enter the I.C.E. number. I.C.E. identifies your company for tax purposes",
});
```

**Queued — no `await`.** Step options:

| Option | Type | Description |
|---|---|---|
| `do` | `string` | Short action narration (≤ 8 words) |
| `explain` | `string` | WHY narration (plays during action) |
| `voiceText` | `string` | TTS override (on-screen text unchanged) |
| `skipVoice` | `boolean` | Skip voice for this step |
| `description` | `string` | Description below step title |
| `delay` | `number` | Custom post-step delay (ms) |
| `overlayPosition` | `'TL' \| 'TR' \| 'BL' \| 'BR'` | Override overlay position for this step |

### `await tutorial.complete(message?)`

Execute all queued contexts and steps, then show the completion screen.

```typescript
await tutorial.complete('Client added! You can now invoice them.');
```

**This is the only `await`.** It runs everything in order.

## 3. Interaction Methods

Use these inside step actions instead of raw Playwright calls — they add cursor animation and visual highlights.

| Method | Replaces | Effect |
|---|---|---|
| `tutorial.click(locator)` | `page.click(...)` | Cursor animation → highlight → click |
| `tutorial.fill(locator, value)` | `page.fill(...)` | Highlight → fill |
| `tutorial.typeSlowly(locator, value, delay?)` | `page.fill(...)` | Highlight → character-by-character typing |
| `tutorial.typeBlurred(locator, value, options?)` | `page.fill(...)` | Highlight → blur the field → type. Options `{ delay?: 50, blur?: 4, reveal?: false }`; the field **stays blurred** afterwards (use for passwords, API keys, tokens) |
| `tutorial.unblur(locator)` | — | Remove the blur left by `typeBlurred` |
| `tutorial.selectOption(locator, value)` | `page.selectOption(...)` | Highlight → select |
| `tutorial.highlight(locator, duration?)` | — | Pulsing highlight around element |
| `tutorial.unhighlight(locator)` | — | Remove highlight |
| `tutorial.zoom(locator, options?)` | — | Camera zoom on the element (button, field, whole card), hold `duration` (1500ms), zoom back out. Options: `scale` (auto: fit ~70% of viewport, max 2.5×), `blur` (`true` = 4px, or px), `transition` (600ms per direction) |
| `tutorial.zoomIn(locator, options?)` / `tutorial.zoomOut()` | — | Zoom in and stay zoomed — `tutorial.click()` etc. work in the zoomed view — then zoom out. Keep the pair inside one step |
| `tutorial.fastForward(speed, action, options?)` | — | Run `action` with the final video playing `speed`× faster (VHS look). Returns the action's result. Options: `vhs` (default `true`). See §14 |
| `tutorial.startFastForward(speed, options?)` / `tutorial.endFastForward()` | — | Explicit start / end markers of a fast-forwarded span. Keep the pair inside one step |
| `tutorial.moveMouseToElement(locator)` | — | Animate cursor to element |
| `tutorial.showEmailPreview(options)` | — | Simulated email popup |
| `tutorial.switchPage(page)` | — | Switch recording to another tab |
| `tutorial.clearFields()` | — | Clear form fields on next load |

`locator` can be a Playwright `Locator` or a CSS selector string.

**Zoom timing:** `zoom()` takes `2 × transition + duration` (default 2.7s) of the step's action time. In a voiced step it runs inside the narration like any action; pick `duration` so the zoom covers the sentence that talks about the element. Use it for "look here" moments (a total, a setting, a whole panel) — not on every click.

## 4. Timing Model

### Single-phase step (no `do`/`explain`)

```
|------ Voice plays title (0–2000ms) ------|
    |-- Action (25%–100%) --|
```

Action starts at 25% of voice duration.

### Two-phase step (`do` + `explain`)

```
|-- "do" voice --|-- "explain" voice --|
                 |-- Action happens --|
```

"Do" voice plays first. Action starts when "explain" begins.

The narration is one merged audio clip; the do/explain boundary inside it is
*estimated* by character share (`duration × (len(do) + 2) / len(full)`), so the
action may start slightly before or after the audible end of the "do". A
`voiceText` override is split at its first `'. '` (same rule as
`tutorial-transcript apply`); a voiceText with no sentence boundary behaves as
single-phase (action at 25%). Wall clock is always clamped to
`max(clip duration, offset + action)`, so the next clip never overlaps in the
ffmpeg mix.

### Between steps

Voiced steps overlap narration and action (no `stepDelay` pause). Steps without
voice (`skipVoice`, voice disabled) pause `stepDelay` ms (default 500ms) before
the action. Every step ends with a trailing pause — override per-step with
`{ delay: 1000 }` (default 300ms).

Unvoiced steps/contexts are still recorded in the timeline JSON (empty
`audioFile`, `durationMs: 0`) so the generated site's step guide can show their
text; the merge, transcript, and voice-prerender pipelines ignore them.

## 5. Critical Rules

### 5.1 No blank-screen opening

Navigate to the first screen **BEFORE** any `tutorial.context()`. TTS preloads and voice plays before step actions run — if navigation is inside step 1, viewers see `about:blank` for 5–10 seconds.

```typescript
// WRONG
test('my-flow', async ({ page, tutorial }) => {
  tutorial.context('Goal', { text: '...', style: 'goal' });
  tutorial.step('Open page', async () => {
    await page.goto('/page/');  // blank until here
  });
  await tutorial.complete('Done');
});

// RIGHT
test('my-flow', async ({ page, tutorial }) => {
  await page.goto('/page/');
  await expect(page.getByRole('heading', { name: 'Expected' })).toBeVisible();

  tutorial.context('Goal', { text: '...', style: 'goal' });
  tutorial.step('The page', async () => {
    // no-op — screen is already visible
  }, { do: 'Here is the page', explain: 'This is where...' });
  await tutorial.complete('Done');
});
```

### 5.2 Navigation transitions

When a step triggers a page change (form submit → redirect), either:
1. `waitForURL(...)` at the end of that step, or
2. Describe the new screen in the *following* step

Un-awaited client-side `goto()` calls (e.g., onboarding auto-advance) **must** be awaited:
```typescript
await page.waitForURL(url => url.pathname.startsWith('/next/'), { timeout: 5000 }).catch(() => {});
```

Without this, the next step's voice is killed by "Execution context was destroyed."

### 5.3 Dual-mode (test + tutorial)

The same file runs as both:
- `playwright test` → fast E2E test (tutorial calls are no-op)
- `TUTORIAL_MODE=true playwright test` → narrated video

**Never create separate tutorial files.** One file, two modes.

### 5.4 Tag requirement

```typescript
test('My Tutorial', { tag: ['@tutorial'] }, async ({ page, tutorial }) => { ... });
```

Tutorial-mode runners filter by `--grep "@tutorial"`.

### 5.5 Queue vs execute

- `tutorial.context()` → **queues** (no await)
- `tutorial.step()` → **queues** (no await)  
- `await tutorial.complete()` → **executes everything** (the only await)

## 6. Acronym Pronunciation (voiceText)

TTS engines mispronounce acronyms. `voiceText` overrides what TTS says without changing on-screen text.

Only add when TTS actually mispronounces — not preemptively.

| Language | Strategy | Example |
|---|---|---|
| French | Phonetic spelling | "cé-i-ène" for CIN, "caisse nationale de sécurité sociale" for CNSS |
| English | Dotted abbreviations | "C.I.N.", "C.N.S.S." |
| Arabic | Usually fine (full terms) | Only if a Latin acronym appears in Arabic text |

When using i18n, put `voiceText` in the translation file alongside `do`/`explain`:
```json
{
  "employee_identity": {
    "do": "Entrez le nom et la CIN",
    "explain": "La CIN est le numéro de la carte d'identité nationale",
    "voiceText": "Entrez le nom et le numéro de carte d'identité nationale."
  }
}
```

## 7. TTS Configuration

| Provider | Setup | Best for |
|---|---|---|
| macOS `say` | Default, no config | Local dev |
| Edge TTS | `pip install edge-tts` | Free neural voices |
| Custom | `TUTORIAL_TTS_CMD='cmd {lang} {text} {output}'` | Premium voices |

Environment variables:
- `TUTORIAL_MODE` — master switch (`'true'` to generate video)
- `TUTORIAL_VOICE` — `'false'` disables TTS
- `TUTORIAL_TTS_CMD` — custom TTS command with `{lang}`, `{text}`, `{output}` placeholders
- `TUTORIAL_VOICE_NAME` — voice name override
- `TUTORIAL_OUTPUT_DIR` — timeline output dir (default: `tutorials/output`)
- `TUTORIAL_ENCODE` — `always` (default), `auto` or `never`: when the video is re-encoded (§8)

## 8. Playwright Reporter

Auto-merges audio into video after each tutorial test:

```typescript
// playwright.config.ts
export default defineConfig({
  reporter: [
    ['playwright-director/reporter', {
      mappingFile: 'path/to/tutorial-mapping.txt',
      tutorialsJson: 'path/to/tutorials.json',
      encode: 'auto', // 'always' (default) | 'auto' | 'never'; else env TUTORIAL_ENCODE
    }],
  ],
});
```

`encode`: `always` gives the smallest files; `auto` copies the recording when the
result fits in 25 MiB (Cloudflare Pages' limit) and encodes it otherwise; `never`
always copies. A copy costs almost no CPU but is several times bigger.
Fast-forwarded videos are always encoded.

Never override `--reporter` on the CLI — it disables the merge step.

## 9. Output

```
tutorials/
├── output/
│   └── {name}_timeline.json      # Timing (+ fast-forward spans) + ffmpeg command
├── transcripts/
│   └── {name}.md                 # Auto-generated transcript (editable — see below)
└── videos/
    ├── {name}.webm               # Merged video + audio
    ├── {name}-poster.webp        # Poster image (step 1)
    └── {name}-step-{n}.webp      # Per-step screenshots
```

`npx playwright-director build-site` turns this directory into a static gallery
site (no astro needed in the project; `timelines` / `videos` in the site config
point elsewhere when `TUTORIAL_OUTPUT_DIR` is overridden). Besides the pages, the build emits `widget.js` + `embed/<slug>.json`
payloads so any app can embed a tutorial in-app: load
`<script src="<site>/widget.js" defer>` and add a `data-tutorial="<slug>"`
attribute to any element (slug = video id, i.e. the tutorial `name` plus
`-<variant>` if any). `window.PlaywrightDirector.open(slug)` is the programmatic
equivalent. Apps with their own player use the headless API:
`PlaywrightDirector.load(slug, { lang })` or, bundled,
`import { load } from 'playwright-director/client'` — the payload with absolute
URLs and chapter times (`steps[].at`, seconds). Schema:
`schemas/embed-v1.schema.json`.

Custom analytics: the site config `head` option writes your snippet (or any other
tag) into every page's `<head>`, without any check (`site.md` §5b). `header` and `footer` put your own HTML in place
of the gallery's logo + title and footer line, per language if needed (`site.md` §5c).

One config can build several sites: `build-site --target public` merges
`targets.public` over the config, and `tutorials.exclude` / `include`
(`{ categories, slugs }`, slug globs like `admin-*`) leave whole tutorials out —
no page, embed, video or sitemap entry (`site.md` §7b).

Widget: a native modal `<dialog>` (focus trap, Esc, focus returned), chapters
that seek (arrows/Home/End), fr/en/ar strings picked from `data-tutorial-lang`
or `<html lang>`. Theme it from the app with `--pd-accent`, `--pd-surface`,
`--pd-text`, `--pd-muted`, `--pd-border`, `--pd-radius`, `--pd-font`,
`--pd-focus-ring` on `.playwright-director-widget`. The build writes `_headers`
(CORS + cache) for Cloudflare Pages / Netlify; `--base=/help/` deploys under a
sub-path, `-y` never prompts, `--only=<slug>` builds just that tutorial.

### Reviewing & correcting narration

The transcript is the review surface: edit the narration texts in
`tutorials/transcripts/{name}.md`, then run `npx tutorial-transcript apply` —
it locates each original text in the test source (via the timeline JSON) and
rewrites the string literals in place. Entries are paired by the `**key:**`
lines in order (a key used twice corrects each occurrence in turn;
`**[Complete]**` is the completion message). Two-part narrations
(`do` + `explain`, title + description) are split at the first sentence
boundary and both halves replaced. Texts sourced from an i18n catalog, or a
first sentence that is the verbatim step key, are never rewritten — they are
reported with their key for a manual fix in the translations. Re-run with
`TUTORIAL_MODE=true` afterwards — `npx playwright test -g "<test title>"`
re-records just that tutorial; only changed TTS clips are regenerated
(content-hash caching). `npx tutorial-transcript` (no subcommand) just
regenerates the transcripts from the timeline JSON.

## 10. Multiple user profiles (scenes)

When the story needs two people — one acts, the other reacts — declare each as a
**scene**. The stage becomes a browser-like tab bar with one `<iframe>` per scene.

```typescript
const tutorial = new Tutorial(page, {
  title: t('tutorial.invoice.title'),
  scenes: {
    accountant: { label: 'Sara — Accountant', baseUrl: 'http://localhost:5173' },
    client:     { label: 'ACME — Client',     baseUrl: 'http://localhost:5174' },
  },
  focus: 'accountant',
});

const accountant = tutorial.scene('accountant');   // a Playwright FrameLocator
const client     = tutorial.scene('client');

await tutorial.stage();                       // mount tab bar + iframes
await tutorial.goto('accountant', '/invoices/new');

tutorial.step('issue_invoice', () => tutorial.click(accountant.getByRole('button')),
  { scene: 'accountant' });

tutorial.step('client_pays', () => tutorial.click(client.getByRole('button')),
  { scene: 'client' });                       // tab switches automatically
```

### Scene methods

| Method | Effect |
|---|---|
| `tutorial.stage()` | Mount the stage — call once, before any `goto` |
| `tutorial.scene(name)` | The scene as a `FrameLocator` (full locator API) |
| `tutorial.goto(name, url)` | Navigate a scene; relative to its `baseUrl`, or absolute |
| `tutorial.focus(name \| names[], options?)` | Bring scene(s) on stage with optional `{ ratio: [30, 70] }` |

### Rules

**10.1 Scenes must be different origins.** Same-origin iframes share cookies and
`localStorage`, so the second login overwrites the first. Two users of the same
app need a second hostname (`app.localhost` / `app2.localhost`).

**10.2 Tag every step with its scene.** A hidden scene is not interactive —
acting on an off-stage scene times out. `{ scene }` switches the stage first.

**10.3 Split layout with ratios.** `{ scene: ['a', 'b'] }` splits the stage
for one step. By default panes share equally; pass `ratio` to `focus()` for
asymmetric splits:

```typescript
// 30/70 — focus on the right pane
await tutorial.focus(['accountant', 'client'], { ratio: [30, 70] });

// 50/50 — equal split
await tutorial.focus(['accountant', 'client'], { ratio: [50, 50] });

// 70/30 — focus on the left pane
await tutorial.focus(['accountant', 'client'], { ratio: [70, 30] });

// Back to single tab
await tutorial.focus('client');
```

In split mode the shared tab bar hides; each pane gets its own label header
above its iframe, and a visible separator divides the two sides. In single
mode the regular tab bar shows all tabs (so the viewer knows who else is in
the story). In the array, the first scene is the one acting.

**10.4 Alternation is free.** Changing `scene` between steps switches tabs — you
never write the switch. Narration should acknowledge it ("meanwhile, the client…"),
otherwise the cut feels abrupt.

**10.5 The target app must allow framing.** `X-Frame-Options` or a strict
`frame-ancestors` blocks the scene and leaves an empty pane. Relax it in tutorial
mode only.

## 11. Overlay Position

The overlay defaults to **top-right** (`TR`). Set `overlayPosition` globally or per-step to move it.

```typescript
// Global — all steps in bottom-right
const tutorial = new Tutorial(page, {
  title: 'My Tutorial',
  overlayPosition: 'BR',
});

// Per-step override — this step only
tutorial.step('Look here', async () => { ... }, {
  overlayPosition: 'TR',
});
```

| Position | Placement |
|---|---|
| `TL` | Top-left |
| `TR` | Top-right (default) |
| `BL` | Bottom-left |
| `BR` | Bottom-right |

**Bottom inset**: `BL`/`BR` sit `--tutorial-overlay-bottom` from the viewport bottom (default: same as `--tutorial-overlay-top`, 20px; mobile: `--tutorial-overlay-bottom-mobile`). If the recorded video is shorter than the viewport (headless Chrome 154+ records a 1280x808 viewport as 1280x720), the card falls below the picture — raise it with `:root { --tutorial-overlay-bottom: 108px; }` in the app stylesheet (viewport height − video height + 20). From a test, set it inline on `<html>` — it beats the library stylesheet whenever that is injected: `await page.evaluate(() => document.documentElement.style.setProperty('--tutorial-overlay-bottom', '108px'))`. Do not use `customStyles` for this: it *replaces* the default stylesheet.

**RTL mirroring**: when `lang: 'ar'`, positions mirror automatically — `TL`↔`TR`, `BL`↔`BR`. No manual override needed.

**When to move the overlay**: place it where it won't cover the action. If the step interacts with a top-left form, move the overlay to `BR`. If the action is bottom-right, keep `TL`.

## 12. Variants (mobile recording)

Record a second, phone-sized version of the same tutorial without touching the spec: run with `TUTORIAL_VARIANT=mobile` (or pass `variant: 'mobile'`).

```typescript
import { Tutorial, mobileStage } from 'playwright-director';

// Top of the spec: widens viewport + video to N phones side by side.
// Inert unless TUTORIAL_VARIANT=mobile.
test.use(mobileStage(2)); // device name ('Pixel 7' default) or explicit {width, height}
```

```bash
TUTORIAL_MODE=true npx playwright test                          # <name>.webm
TUTORIAL_MODE=true TUTORIAL_VARIANT=mobile npx playwright test  # <name>-mobile.webm
```

The `mobile` variant automatically:

- suffixes every output (`-mobile`) — video, timeline, transcript, screenshots;
- **pins the split** on multi-scene tutorials: all scenes always visible at equal width, tab bar hidden, per-scene labels shown (inactive dimmed), `focus()` ratios ignored;
- **compacts the overlay** (smaller card and type, icon + step badge hidden). All of it is CSS variables scoped on `html[data-tutorial-variant='mobile']` remapping `--tutorial-*` to `--tutorial-*-mobile` values — tune from the consuming project with a plain `:root { --tutorial-overlay-width-mobile: 220px; }` override, or bring the icon back with `--tutorial-icon-display-mobile: inline-flex`.

Any other variant name only suffixes outputs and stamps `data-tutorial-variant` (no preset). The reporter matches timelines by `testTitle` **and** variant (newest mtime wins), so both runs may share the same output dir.

In tutorial mode `mobileStage()` records **oversampled 2× by default** (Playwright never upscales video, so 1× phone video is blurry): it forces `--force-device-scale-factor=2`, aligns `deviceScaleFactor` and doubles `video.size` — layout unchanged. Tune with `mobileStage(2, 'Pixel 7', { scale })`. Caveat: `test.use()` replaces the config's `launchOptions`; repeat any tutorial-mode Chromium args via `{ launchArgs: [...] }`.

## 13. Camera zoom

`zoom()` is a camera push-in: the whole top-level page (stage and scenes included) scales up around an element, holds, and scales back. The step banner and cursor stay crisp and unscaled.

```typescript
// One-shot: zoom in, hold `duration`, zoom out
tutorial.step('Your total includes VAT', async () => {
  await tutorial.zoom(page.locator('.invoice-total'), { blur: true });
}, { explain: 'That is the amount your client will pay.' });

// Stay zoomed while acting — clicks, typing and the cursor all work zoomed
tutorial.step('Turn on reminders', async () => {
  await tutorial.zoomIn(page.locator('#reminders'), { blur: true });
  await tutorial.click(page.locator('#auto-remind'));
  await tutorial.typeSlowly(page.locator('#cc'), 'finance@acme.com');
  await tutorial.zoomOut();
});
```

| Option | Default | Effect |
|---|---|---|
| `scale` | auto | Auto fits the element to ~70% of the viewport, capped at 2.5×, never below 1× (a huge element only gets the blur) |
| `duration` | `1500` | `zoom()` only — hold time in ms |
| `blur` | `false` | Blur + slight dim of everything but the element. `true` = 4px, a number = radius in px |
| `transition` | `600` | Each zoom-in / zoom-out animation in ms |

### Rules

- **Timing:** `zoom()` costs `2 × transition + duration` (2.7s by default) of action time. In a voiced step the action starts inside the narration — make the zoom cover the sentence that talks about the element.
- **Pair `zoomIn()` / `zoomOut()` in the same step.** A new step's banner shown while zoomed would be scaled with the page.
- **Target what the narration names.** Zoom on the total the narration mentions, not the whole invoice; on a whole panel when the narration is about the panel.
- **Small targets get big:** a badge or icon goes straight to 2.5×. Pass `scale: 1.5`–`2` when context around it matters.
- **Blur when the page is busy**, or when the element must read as "the only thing that matters". Skip it on sparse pages — it adds nothing.
- **Highlight + zoom combine:** `highlight(el, 600)` then `zoom(el)` reads as "look here… closer".
- Pure decoration: no-op without `TUTORIAL_MODE`, not recorded in the timeline, safe in plain E2E runs.
- Don't zoom on every step — 1 to 3 zooms per tutorial, on the moments the viewer must not miss (see `storytelling.md` §9).

## 14. Fast-forward

For a stretch nobody wants to watch in real time — a slow generation, an import, a repetitive fill — mark it with start/end markers: ffmpeg plays it `speed`× faster in the final video, VHS-style (`▶▶ ×N` badge, scanlines, rolling tracking band, tape grain, chroma shift). The test still runs at normal speed.

```typescript
tutorial.step('Generate the quarterly report', async () => {
  await tutorial.click(page.locator('#generate'));
  await tutorial.fastForward(8, async () => {
    await expect(page.locator('#report')).toBeVisible({ timeout: 60_000 });
  });
}, { explain: 'It takes a while — we skip ahead.' });

// Explicit markers
tutorial.step('Fill the twelve rows', async () => {
  await tutorial.startFastForward(4, { vhs: false });   // plain speed-up, no VHS look
  for (const row of rows) await tutorial.fill(page.locator(`#amount-${row.id}`), row.amount);
  await tutorial.endFastForward();
});
```

| Argument / option | Default | Effect |
|---|---|---|
| `speed` | — (required, `> 1`) | Playback speed of the span in the final video |
| `vhs` | `true` | VHS look; `false` = plain speed-up |

### Timing

- Any number of spans per video, each with its own speed.
- A span of `L` ms at speed `S` lasts `L / S` ms on video. Final length = `tape − Σ L × (1 − 1/S)` — predictable to a few ms.
- Timeline JSON: `totalDurationMs` = final length, `tapeDurationMs` = recorded length, `fastForward[]` = spans (`startMs`/`endMs` tape time, `outputStartMs`/`outputEndMs` video time, `speed`). Step `startMs` values are already video time, so voice clips, transcripts and the gallery need nothing special.
- `startFastForward()` first **waits for the step's narration clip to finish** — speech is never sped up and never plays over sped-up video. So the step's narration plays at 1×, then the tape speeds up.

### Rules

- Call it **inside a step's action** — outside `complete()` it warns and does nothing.
- Keep the span inside its step; one left open is closed when the step's action returns (before the step screenshot).
- Say it in the narration ("this takes a moment — let's skip ahead") so the speed-up reads as intentional.
- Fast-forward the wait, not the payoff: end the span before the result the viewer must see.
- No-op without `TUTORIAL_MODE` — `fastForward()` just runs the action; a speed `≤ 1` throws in both modes.

## 15. Paces — one script, three cuts

Write the tutorial **once**, in full (goal context with text, `do` + `explain`
on every step that needs a why). The pace decides how much of it is narrated:

```bash
npx playwright test e2e/invoice                              # walkthrough (default)
TUTORIAL_PACE=snippet TUTORIAL_MODE=true npx playwright test e2e/invoice   # doc clip
TUTORIAL_PACE=demo    TUTORIAL_MODE=true npx playwright test e2e/invoice   # LinkedIn / showcase
```

| | `walkthrough` | `snippet` | `demo` |
|---|---|---|---|
| Step narration | `do` + `explain` | `do` only | `do` only |
| Overlay description | shown | shown | hidden |
| `goal` context | centered card, title + text | corner banner, title only | corner banner, title only |
| `clarification` context | shown | dropped | dropped |
| `attention` context | shown | corner banner, title only | dropped |
| Pause after context / unvoiced step (`stepDelay`) | 500 ms | 200 ms | 150 ms |
| Pause after each step (unless `delay`) | 300 ms | 150 ms | 100 ms |
| Hold on the completion screen | 2 s | 1 s | 1.5 s |
| Cursor (`cursorMoveMs` / `pauseBeforeClick`) | auto / 300 ms | auto / 150 ms | auto / 100 ms |
| `typeSlowly` / `typeBlurred` delay | ×1 | ×0.6 | ×0.4 |

- **Nothing is lost for the gallery.** What a short pace doesn't say stays in
  the timeline: steps get `fullText` (the whole `do. explain`), dropped contexts
  are recorded unvoiced with their text. The site's step guide, description and
  SEO read the full text; transcripts and `tutorial-transcript apply` work on
  what was actually said.
- **Splitting rule:** the narrated part is the first sentence — `do` with
  `do`/`explain`, the title with `description`, a context's title, or the text
  before the first `'. '` of a custom `voiceText`. So the first sentence must
  stand on its own.
- **Explicit options win:** `stepDelay`, `cursorMoveMs`, `pauseBeforeClick` passed
  to the constructor override the pace defaults; a step's `delay` overrides
  the after-step pause.
- Outputs coexist: `invoice`, `invoice-snippet`, `invoice-demo` (and
  `invoice-mobile-demo` with `TUTORIAL_VARIANT=mobile`). The reporter matches
  `TUTORIAL_PACE` when it is set. The gallery publishes one cut per tutorial
  (`tutorials.pace`, `site.md` §2); slugs, config entries and embeds never carry
  the pace suffix.
- An unknown pace throws, in both modes.

## 16. Checklist

Before submitting a tutorialized test:

- [ ] First screen rendered BEFORE `tutorial.context()` — no blank opening
- [ ] Every navigation inside a step either `waitForURL` or described in the next step
- [ ] Opens with a `goal` context
- [ ] No step has more than 2 sentences of narration
- [ ] Related fields grouped into single steps
- [ ] "Do" phrases ≤ 8 words
- [ ] "Explain" gives WHY, not WHAT
- [ ] Acronyms have `voiceText` where TTS mispronounces them
- [ ] Encouraging, specific completion message
- [ ] Test passes without `TUTORIAL_MODE` (plain E2E)
- [ ] Test passes with `TUTORIAL_MODE=true` (video generation)
- [ ] Video watched — does it feel human?
- [ ] Zooms (if any) land on what the narration names, ≤ 3 per tutorial, each `zoomIn` paired with a `zoomOut` in the same step
- [ ] Secrets (passwords, API keys) typed with `typeBlurred`, never `fill`/`typeSlowly`
- [ ] Long waits / repetitive chores wrapped in `fastForward(speed, …)` inside their step, and the narration announces the skip
- [ ] Every step's and context's first sentence works alone — it is all `snippet` / `demo` narrate (§15)
- [ ] The goal context's title is a one-liner (≤ 12 words): it is the whole opening of the short cuts

Multi-scene tutorials, additionally:

- [ ] Every step touching a scene carries `{ scene }`
- [ ] Scenes are on distinct origins (or aliased hostnames)
- [ ] Side-by-side used only where simultaneity carries meaning
- [ ] Narration acknowledges each tab switch
