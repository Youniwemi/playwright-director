import { posterOf } from './embed.js';
/** Absolute site URL with a trailing slash, or undefined when baseUrl is only a path */
export function siteUrlOf(config) {
    if (!/^https?:\/\//.test(config.baseUrl ?? ''))
        return undefined;
    return config.baseUrl.endsWith('/') ? config.baseUrl : `${config.baseUrl}/`;
}
/** 206 → "PT3M26S" */
export function isoDuration(seconds) {
    const s = Math.round(seconds);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s % 60 || (!h && !m) ? `${s % 60}S` : ''}`;
}
const pageUrl = (site, v) => `${site}${v.id}/`;
const homeUrl = (site, lang, defaultLang) => (lang === defaultLang ? site : `${site}${lang}/`);
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** schema.org VideoObject for one video page, chapters as `hasPart` Clips (Google "key moments") */
export function videoJsonLd(v, site) {
    const url = pageUrl(site, v);
    const poster = posterOf(v);
    const chapters = (v.stepsDetail ?? []).filter((s) => !s.context && s.at !== undefined && (s.title || s.text));
    // A title derived from the narration's first sentence is already in the text.
    const transcript = (v.stepsDetail ?? [])
        .map((s) => (s.title && s.text?.startsWith(s.title) ? s.text : [s.title, s.text].filter(Boolean).join('. ')))
        .filter(Boolean)
        .join(' ');
    return {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: v.title,
        description: v.description || v.title,
        ...(poster ? { thumbnailUrl: [`${site}videos/${poster}`] } : {}),
        contentUrl: `${site}videos/${v.file}`,
        url,
        ...(v.durationSeconds ? { duration: isoDuration(v.durationSeconds) } : {}),
        ...(v.lang ? { inLanguage: v.lang } : {}),
        uploadDate: `${v.uploadDate}T00:00:00+00:00`,
        ...(v.dateModified ? { dateModified: `${v.dateModified}T00:00:00+00:00` } : {}),
        ...(transcript ? { transcript } : {}),
        ...(chapters.length > 1
            ? {
                hasPart: chapters.map((s, i) => {
                    const start = Math.floor(s.at);
                    const end = Math.floor(chapters[i + 1]?.at ?? v.durationSeconds) || start + 1;
                    return { '@type': 'Clip', name: s.title || s.text, startOffset: start, endOffset: Math.max(end, start + 1), url: `${url}?t=${start}` };
                })
            }
            : {})
    };
}
/** Google video sitemap entry of a video page; needs a thumbnail, so a video without poster gets none */
function videoSitemapTag(v, site) {
    const poster = posterOf(v);
    if (!poster)
        return '';
    // The steps are the only place the video sitemap format has for what the video shows: append their titles
    const stepTitles = (v.stepsDetail ?? []).filter((s) => !s.context && s.title).map((s) => s.title);
    const description = [v.description || v.title, stepTitles.join(' · ')].filter(Boolean).join(' — ').slice(0, 2048);
    const duration = Math.min(Math.max(Math.round(v.durationSeconds || 0), 0), 28800);
    return [
        '\n    <video:video>',
        `      <video:thumbnail_loc>${xml(`${site}videos/${poster}`)}</video:thumbnail_loc>`,
        `      <video:title>${xml(v.title)}</video:title>`,
        `      <video:description>${xml(description)}</video:description>`,
        `      <video:content_loc>${xml(`${site}videos/${v.file}`)}</video:content_loc>`,
        ...(duration ? [`      <video:duration>${duration}</video:duration>`] : []),
        ...(v.uploadDate ? [`      <video:publication_date>${v.uploadDate}T00:00:00+00:00</video:publication_date>`] : []),
        '    </video:video>'
    ].join('\n');
}
/** Home pages (one per language) + every video page, each with its language alternates and its `<video:video>` entry */
export function buildSitemap(manifest, site, defaultLang) {
    const langs = [...new Set(manifest.videos.map((v) => v.lang).filter(Boolean))];
    const homeLangs = langs.length > 1 ? langs : [];
    const alt = (lang, href) => `\n    <xhtml:link rel="alternate" hreflang="${xml(lang)}" href="${xml(href)}"/>`;
    const entry = (loc, alternates, lastmod, video = '') => `  <url>\n    <loc>${xml(loc)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}${alternates}${video}\n  </url>`;
    const urls = [];
    const homeAlternates = homeLangs.map((l) => alt(l, homeUrl(site, l, defaultLang))).join('');
    for (const lang of homeLangs.length ? homeLangs : [defaultLang])
        urls.push(entry(homeUrl(site, lang, defaultLang), homeAlternates));
    for (const v of manifest.videos) {
        const translations = manifest.videos.filter((o) => (o.slug ?? o.id) === (v.slug ?? v.id) && (o.variant ?? '') === (v.variant ?? '') && o.lang);
        const alternates = translations.length > 1 ? translations.map((o) => alt(o.lang, pageUrl(site, o))).join('') : '';
        urls.push(entry(pageUrl(site, v), alternates, v.dateModified ?? v.uploadDate, videoSitemapTag(v, site)));
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n${urls.join('\n')}\n</urlset>\n`;
}
export function buildRobots(site) {
    return `User-agent: *\nAllow: /\nSitemap: ${site}sitemap.xml\n`;
}
/** links.json: docs URL → the tutorials that link to it, so a docs site can render "watch the video" cards */
export function buildLinksFile(manifest, site) {
    const out = {};
    for (const v of manifest.videos) {
        if (!v.links?.docs)
            continue;
        const poster = posterOf(v);
        (out[v.links.docs] ??= []).push({
            slug: v.slug ?? v.id,
            ...(v.lang ? { lang: v.lang } : {}),
            title: v.title,
            url: pageUrl(site, v),
            ...(poster ? { poster: `${site}videos/${poster}` } : {}),
            duration: v.duration,
            durationSeconds: v.durationSeconds
        });
    }
    return out;
}
//# sourceMappingURL=seo.js.map