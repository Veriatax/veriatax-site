// Veriatax-Website: gemeinsame Bausteine in alle Seiten schreiben.
//
//   node _src/build.mjs           schreibt alle Bausteine neu in die Seiten
//   node _src/build.mjs --check   prueft nur; Exit-Code 1, wenn eine Seite veraltet ist
//
// Die Seiten bleiben normales HTML. Ein Baustein steht zwischen zwei Markierungen:
//
//   <!-- gemeinsam:fusszeile -->            (in CSS und JS:  /* gemeinsam:name */)
//   ... wird von diesem Skript geschrieben ...
//   <!-- /gemeinsam:fusszeile -->
//
// Hinter dem Namen duerfen Schalter stehen, z. B. <!-- gemeinsam:fusszeile ohne-social flach -->.
// Alles ausserhalb der Markierungen gehoert der Seite selbst und wird nie angefasst.
// Den Inhalt zwischen den Markierungen nicht von Hand aendern, sondern hier.
// Benoetigt nur Node.js (ab Version 18), keine Pakete.

import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');

// ------------------------------------------------------------------ Inhalte

const NAVIGATION = [            // [Ziel auf der Startseite, Schluessel, englischer Text]
  ['', 'nav.home', 'Home'],
  ['#games', 'nav.games', 'Games'],
  ['#music', 'nav.music', 'Music'],
  ['#tools', null, 'Tools'],    // heisst in beiden Sprachen gleich
  ['#about', 'nav.about', 'About'],
];

const RECHTLICHES = [           // Fusszeile, erste Reihe
  ['', 'footer.home', 'Home'],
  ['privacy/', 'footer.privacy', 'Privacy'],
  ['impressum/', null, 'Impressum'],
  ['licenses/', 'footer.licenses', 'Open-source licenses'],
];

const SOCIAL = [                // Fusszeile, zweite Reihe
  ['Spotify', 'https://open.spotify.com/artist/7hwHYyhlmqEi4v1PnidxcT'],
  ['Apple Music', 'https://music.apple.com/de/artist/veriatax-interactive/1875692825'],
  ['Amazon Music', 'https://music.amazon.de/artists/B0GMD7WFGG'],
  ['Instagram', 'https://www.instagram.com/veriataxinteractive/'],
  ['YouTube', 'https://youtube.com/@veriataxinteractive'],
];

const PLAYLIST = 'https://open.spotify.com/playlist/6lLchaOgYox0LkAyA4uW80';   // "Veriatax Interactive – The Complete Collection"

// Texte, die auf allen Unterseiten gleich sind (die Startseite nutzt js/i18n.js)
const TEXTE = {
  de: {
    'nav.home': 'Startseite', 'nav.games': 'Spiele', 'nav.music': 'Musik', 'nav.about': 'Über uns',
    'footer.home': 'Startseite', 'footer.privacy': 'Datenschutz', 'footer.licenses': 'Open-Source-Lizenzen',
    'footer.notrack': 'Es werden keine Tracking- oder Werbe-Cookies verwendet.',
    'footer.rights': 'Alle Rechte vorbehalten.', 'skip': 'Zum Inhalt springen',
  },
  en: {
    'nav.home': 'Home', 'nav.games': 'Games', 'nav.music': 'Music', 'nav.about': 'About',
    'footer.home': 'Home', 'footer.privacy': 'Privacy', 'footer.licenses': 'Open-source licenses',
    'footer.notrack': 'No tracking or advertising cookies are used.',
    'footer.rights': 'All rights reserved.', 'skip': 'Skip to content',
  },
};

// Schriften vom eigenen Server (SIL OFL 1.1, Lizenztexte in fonts/)
// Exo 2 als variable Schrift: eine Datei je Zeichensatz fuer alle Staerken (Fontsource, @fontsource-variable/exo-2)
const SCHRIFTEN = [['Rajdhani', 'rajdhani', [400, 500, 600, 700]], ['Exo 2', 'exo-2', ['100 900']]];
const schriftDatei = (ordner, sub, w) => `${ordner}-${sub}-${String(w).includes(' ') ? 'wght' : w}-normal.woff2`;
const UNICODE = {
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  'latin': 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
};
const VORLADEN = ['exo-2-latin-wght-normal.woff2', 'rajdhani-latin-700-normal.woff2'];
const SCHRIFT_DATEIEN = SCHRIFTEN.flatMap(([, ordner, staerken]) => staerken.flatMap(w => ['latin-ext', 'latin'].map(sub => schriftDatei(ordner, sub, w))));

// ---------------------------------------------------------------- Bausteine
// Jeder Baustein bekommt { p: Pfad zur Wurzel, schalter: Set } und liefert Zeilen.

const esc = s => s.replace(/&/g, '&amp;');
const i18n = k => (k ? ` data-i18n="${k}"` : '');

const BAUSTEINE = {
  // Sprachfassungen: hreflang fuer Suchmaschinen und die Weiterleitung zur gewaehlten Sprache.
  // Englische Seite: gespeicherte Wahl "de" oder deutscher Browser -> deutsche Fassung.
  // Deutsche Seite: nur eine ausdrueckliche Wahl "en" fuehrt zur englischen Fassung.
  sprache({ lang, pfad }) {
    const en = `/${pfad}`, de = `/de/${pfad}`;
    return [
      `<link rel="alternate" hreflang="en" href="https://veriatax.com${en}">`,
      `<link rel="alternate" hreflang="de" href="https://veriatax.com${de}">`,
      `<link rel="alternate" hreflang="x-default" href="https://veriatax.com${en}">`,
      '<script>',
      '(function () {',
      `    var seite = '${lang}', andere = '${lang === 'en' ? de : en}', wahl = null;`,
      "    try { wahl = localStorage.getItem('veriatax-lang'); } catch (e) {}",
      "    var browserDe = (navigator.language || '').toLowerCase().indexOf('de') === 0;",
      "    if (seite === 'en' ? (wahl === 'de' || (!wahl && browserDe)) : wahl === 'en') location.replace(andere + location.hash);",
      '    window.spracheWechseln = function () {',
      "        try { localStorage.setItem('veriatax-lang', seite === 'en' ? 'de' : 'en'); } catch (e) {}",
      '        location.href = andere + location.hash;',
      '    };',
      '})();',
      '</script>',
    ];
  },

  navigation({ p, schalter, link, lang, deLink }) {
    const start = schalter.has('startseite');
    const ziel = z => (start ? (z || '#') : link(z));
    const klick = z => (start && !z ? ' onclick="scrollToTop(event)"' : '');
    return [
      '<header class="navbar" id="navbar">',
      '    <div class="nav-inner">',
      `        <a href="${ziel('')}"${start ? '' : deLink('')} class="logo"${klick('')}>`,
      `            <img src="${p}images/logo-120.webp" alt="Veriatax Interactive" class="logo-img" width="38" height="38">`,
      '            <span class="logo-text">VERIATAX</span>',
      '        </a>',
      '        <nav class="nav-links" id="navLinks">',
      ...NAVIGATION.map(([z, k, t]) => `            <a href="${ziel(z)}"${start ? '' : deLink(z)} class="nav-link"${klick(z)}${i18n(k)}>${t}</a>`),
      `            <button type="button" class="lang-toggle" id="langToggle" onclick="toggleLang()" title="Sprache / Language">${lang === 'de' ? 'EN' : 'DE'}</button>`,
      '        </nav>',
      `        <button type="button" class="nav-toggle" id="navToggle" aria-label="${lang === 'de' ? 'Menü' : 'Menu'}" aria-expanded="false" aria-controls="navLinks">`,
      '            <span></span><span></span><span></span>',
      '        </button>',
      '    </div>',
      '</header>',
    ];
  },

  fusszeile({ p, schalter, link, deLink }) {
    const z = [
      `<footer class="site-footer${schalter.has('flach') ? ' flach' : ''}">`,
      '    <div class="site-footer-brand">',
      `        <img src="${p}images/logo-120.webp" alt="Veriatax" width="24" height="24">`,
      '        <span>VERIATAX INTERACTIVE</span>',
      '    </div>',
      '    <div class="site-footer-row">',
      ...RECHTLICHES.map(([ziel, k, t]) => `        <a href="${link(ziel)}"${deLink(ziel)}${i18n(k)}>${t}</a>`),
      '    </div>',
    ];
    if (!schalter.has('ohne-social')) {
      z.push('    <div class="site-footer-row social">',
        ...SOCIAL.map(([t, u]) => `        <a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`),
        '    </div>');
    }
    z.push(`    <p>&copy; ${new Date().getFullYear()} Veriatax Interactive. <span data-i18n="footer.rights">${TEXTE.en['footer.rights']}</span></p>`,
      `    <p>&#128274; <span data-i18n="footer.notrack">${TEXTE.en['footer.notrack']}</span></p>`,
      '</footer>');
    return z;
  },

  'fusszeile-css'() {
    return [
      '.site-footer { border-top: 1px solid rgba(255,255,255,0.04); padding: 32px 24px; margin-top: 60px; text-align: center; }',
      '.site-footer.flach { margin-top: 0; }',
      '.site-footer-brand { display: flex; align-items: center; justify-content: center; gap: 10px; margin-bottom: 16px; }',
      '.site-footer-brand img { border-radius: 4px; }',
      ".site-footer-brand span { font-family: 'Rajdhani', sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 2px; background: linear-gradient(135deg, #f0a030, #ff3090); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; }",
      '.site-footer-row { display: flex; gap: 20px; justify-content: center; margin-bottom: 10px; flex-wrap: wrap; }',
      '.site-footer-row a { font-size: 12px; color: rgba(238,242,247,0.5); text-decoration: none; }',
      '.site-footer-row a:hover { color: #f0a030; text-decoration: none; }',
      '.site-footer-row.social { gap: 16px; margin-bottom: 16px; }',
      '.site-footer p { font-size: 11px; color: rgba(238,242,247,0.5); margin: 0; }',
      '.site-footer p + p { margin-top: 6px; }',
    ];
  },

  // Handy-Menue wie auf der Startseite: Eintraege linksbuendig ueber die volle Breite,
  // Hintergrund deckend. Der Weichzeichner der Leiste liess das offene Menue sonst durchscheinen.
  'menue-css'() {
    return [
      '@media (max-width: 640px) {',
      '    .nav-links { align-items: stretch; }',
      '    .navbar:has(.nav-links.open) { backdrop-filter: none; -webkit-backdrop-filter: none; background: rgba(6,8,15,0.97); }',
      '}',
    ];
  },

  // Rechtliches und 404 haben keine eigene deutsche Fassung, nur einen Umschalter. Steht die Seite
  // auf Deutsch, zeigen Navigation und Fusszeile direkt auf die deutschen Seiten (data-href-de).
  sprachlinks() {
    return [
      '<script>',
      '(function () {',
      '    function links() {',
      "        var de = document.documentElement.lang === 'de';",
      "        document.querySelectorAll('a[data-href-de]').forEach(function (a) {",
      "            if (!a.hasAttribute('data-href-en')) a.setAttribute('data-href-en', a.getAttribute('href'));",
      "            a.setAttribute('href', a.getAttribute(de ? 'data-href-de' : 'data-href-en'));",
      '        });',
      '    }',
      "    new MutationObserver(links).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });",
      "    document.addEventListener('DOMContentLoaded', links);",
      '})();',
      '</script>',
    ];
  },

  // Wer im System „Bewegung reduzieren“ eingestellt hat, bekommt keine Animationen und Uebergaenge
  'bewegung-css'() {
    return [
      '@media (prefers-reduced-motion: reduce) {',
      '    *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }',
      '}',
    ];
  },

  'sprunglink-css'() {
    return [
      '.skip-link { position: absolute; left: 12px; top: -60px; z-index: 10000; padding: 10px 18px; border-radius: 8px; background: #f0a030; color: #0a0a0a; font-size: 14px; font-weight: 700; text-decoration: none; transition: top 0.2s ease; }',
      '.skip-link:focus { top: 12px; }',
      'main:focus { outline: none; }',
    ];
  },

  schriften({ p }) {
    const z = [];
    for (const [fam, ordner, staerken] of SCHRIFTEN) for (const w of staerken) for (const sub of ['latin-ext', 'latin']) {
      z.push(`@font-face{font-family:'${fam}';font-style:normal;font-display:swap;font-weight:${w};src:url(${p}fonts/${schriftDatei(ordner, sub, w)}) format('woff2');unicode-range:${UNICODE[sub]}}`);
    }
    return z;
  },

  'schriften-vorladen'({ p }) {
    return VORLADEN.map(f => `<link rel="preload" href="${p}fonts/${f}" as="font" type="font/woff2" crossorigin>`);
  },

  texte() {
    const zeile = l => '    ' + l + ': ' + JSON.stringify(TEXTE[l]).replace(/":"/g, '": "').replace(/","/g, '", "') + ',';
    return ['const COMMON_TRANS = {', zeile('de'), zeile('en'), '};'];
  },

  statistik() {
    return ['<script data-goatcounter="https://veriatax.goatcounter.com/count"', '        async src="https://gc.zgo.at/count.js"></script>'];
  },
};

// ------------------------------------------------------------------ Musik
// Alle Songs stehen in _src/musik.json. Daraus entstehen die Songseiten (music/<slug>/),
// die Uebersicht (music/), der Musikbereich der Startseite und die Sitemap.

const fehler = [];
for (const f of [...SCHRIFT_DATEIEN, ...VORLADEN]) if (!fs.existsSync(path.join(ROOT, 'fonts', f))) fehler.push(`Schrift fehlt: fonts/${f}`);
const MUSIK = JSON.parse(fs.readFileSync(path.join(ROOT, '_src/musik.json'), 'utf8'));
for (const s of MUSIK) {
  for (const f of ['slug', 'titel', 'titelZusatz', 'datum', 'genre', 'text']) if (!s[f]) fehler.push(`musik.json: "${s.slug || '?'}" ohne ${f}`);
  if (s.titelZusatz && typeof s.titelZusatz !== 'string' && !(s.titelZusatz.de && s.titelZusatz.en)) fehler.push(`musik.json: "${s.slug}" titelZusatz braucht de und en`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.datum || '')) fehler.push(`musik.json: "${s.slug}" Datum bitte als JJJJ-MM-TT`);
  if (!s.spotify && !s.vormerken) fehler.push(`musik.json: "${s.slug}" braucht "spotify" oder "vormerken"`);
  for (const b of [`images/${s.slug}.jpg`, `images/${s.slug}.webp`, `images/${s.slug}-400.webp`, `images/thumbs/${s.slug}.webp`, `images/share/${s.slug}.jpg`]) {
    if (!fs.existsSync(path.join(ROOT, b))) fehler.push(`musik.json: Bild fehlt: ${b} (erzeugen mit python3 _src/bilder.py)`);
  }
}
// neueste zuerst; bei gleichem Datum gilt die Reihenfolge in der Datei
const SONGS = MUSIK.map((s, i) => ({ ...s, _i: i })).sort((a, b) => b.datum.localeCompare(a.datum) || a._i - b._i);
const STARTSEITE_GROSS = 2, STARTSEITE_KLEIN = 4;           // so viele Songs zeigt die Startseite
const ANZAHL = { spiele: 3, tools: 1 };                     // Zahlen in "Ueber uns" (Musik zaehlt das Skript)
const STAND_MUSIK = '2026-11-27';                          // letzte Aenderung an den Musik-Vorlagen
const STAND_DEUTSCH = '2026-11-27';                        // seit diesem Tag gibt es die deutschen Fassungen

const MONATE = {
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const datumText = (iso, lang) => {
  const [j, m, t] = iso.split('-').map(Number);
  return lang === 'de' ? `${t}. ${MONATE.de[m - 1]} ${j}` : `${t} ${MONATE.en[m - 1]} ${j}`;
};
const datumZeile = (s, lang) => s.vormerken
  ? (lang === 'de' ? `Erscheint am ${datumText(s.datum, 'de')}` : `Out ${datumText(s.datum, 'en')}`) + ' · Veriatax Interactive'
  : (lang === 'de' ? `Veröffentlicht: ${datumText(s.datum, 'de')}` : `Released: ${datumText(s.datum, 'en')}`) + ' · Veriatax Interactive';
const zusatz = (s, lang) => (typeof s.titelZusatz === 'string' ? s.titelZusatz : s.titelZusatz[lang]);   // Text oder { de, en }
const kurztext = (s, lang) => (s.kurz && s.kurz[lang]) || s.text[lang].split(/(?<=[.!?])\s/)[0];

const html = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const js = s => JSON.stringify(String(s)).slice(1, -1);
const vorlage = n => fs.readFileSync(path.join(ROOT, '_src/vorlagen', n), 'utf8');
const ICON = { spotify: vorlage('icon-spotify.svg').trim(), apple: vorlage('icon-apple.svg').trim() };
const fuellen = (text, werte) => text.replace(/\{\{([A-Z_]+)\}\}/g, (g, k) => {
  if (!(k in werte)) { fehler.push(`Vorlage: Platzhalter {{${k}}} ohne Wert`); return g; }
  return werte[k];
});
const KUENSTLER = { '@type': 'MusicGroup', name: 'Veriatax Interactive', url: 'https://veriatax.com/', sameAs: SOCIAL.map(([, u]) => u) };

function songseite(s) {
  const ein = '            ';
  const hoeren = s.vormerken ? [
    `${ein}<div class="listen-buttons">`,
    `${ein}    <a href="${html(s.vormerken)}" target="_blank" rel="noopener" class="btn-presave">`,
    `${ein}        ${ICON.spotify}`,
    `${ein}        <span data-i18n="presave">Pre-Save on Spotify</span>`,
    `${ein}    </a>`,
    `${ein}</div>`,
    `${ein}<p class="presave-note" data-i18n="presave.note">Pre-save now and the track lands in your library the moment it drops.</p>`,
  ] : [
    `${ein}<div class="listen-buttons">`,
    `${ein}    <a href="${html(s.spotify)}" target="_blank" rel="noopener" class="btn-spotify">`,
    `${ein}        ${ICON.spotify}`,
    `${ein}        <span data-i18n="play">Play on Spotify</span>`,
    `${ein}    </a>`,
    ...(s.apple ? [
      `${ein}    <a href="${html(s.apple)}" target="_blank" rel="noopener" class="btn-apple">`,
      `${ein}        ${ICON.apple}`,
      `${ein}        <span data-i18n="apple">Listen on Apple Music</span>`,
      `${ein}    </a>`] : []),
    `${ein}</div>`,
  ];
  // "Mehr": erst die aehnlichen Songs, dann alle uebrigen, neueste zuerst
  const vorne = (s.aehnlich || []).filter(x => x !== s.slug && SONGS.some(o => o.slug === x));
  const rest = SONGS.map(o => o.slug).filter(x => x !== s.slug && !vorne.includes(x));
  const mehr = [...vorne, ...rest].map(x => SONGS.find(o => o.slug === x)).map(o =>
    `            <a href="../${o.slug}/" class="more-item"><img src="../../images/thumbs/${o.slug}.webp" alt="" width="48" height="48" loading="lazy"><span>${html(o.titel)}</span></a>`);
  const ld = {
    '@context': 'https://schema.org', '@type': 'MusicRecording', name: s.titel,
    url: `https://veriatax.com/music/${s.slug}/`, image: `https://veriatax.com/images/${s.slug}.jpg`,
    genre: s.genre.en, description: s.text.en, inLanguage: 'en', byArtist: KUENSTLER,
    datePublished: s.datum, sameAs: [s.spotify, s.apple].filter(Boolean),
  };
  return fuellen(vorlage('musik-song.html'), {
    SLUG: s.slug, TITEL: html(s.titel), TITEL_ZUSATZ: html(zusatz(s, 'en')), TEXT_EN: html(s.text.en), GENRE_EN: html(s.genre.en),
    DATUM_ZEILE_EN: html(datumZeile(s, 'en')), JSON_LD: JSON.stringify(ld, null, 2), HOEREN: hoeren.join('\n'), MEHR: mehr.join('\n'),
    JS_GENRE_DE: js(s.genre.de), JS_TEXT_DE: js(s.text.de), JS_DATUM_ZEILE_DE: js(datumZeile(s, 'de')),
    JS_GENRE_EN: js(s.genre.en), JS_TEXT_EN: js(s.text.en), JS_DATUM_ZEILE_EN: js(datumZeile(s, 'en')),
  });
}

function uebersicht() {
  const intro = {
    de: `Elektronische Musik von Veriatax Interactive — Tropical House, Melodic Chill, Synthwave & Neon-EDM. Bisher ${SONGS.length} Singles, die neueste zuerst.`,
    en: `Electronic music by Veriatax Interactive — tropical house, melodic chill, synthwave & neon-lit EDM. ${SONGS.length} singles so far, newest first.`,
  };
  const karten = SONGS.map((s, i) => [
    `        <a class="release-card" href="${s.slug}/">`,
    `            <img src="../images/${s.slug}-400.webp" alt="" width="400" height="400"${i === 0 ? ' fetchpriority="high"' : i < 4 ? '' : ' loading="lazy"'}>`,
    `            <span class="release-title">${html(s.titel)}</span>`,
    `            <span class="release-genre" data-i18n="g.${s.slug}">${html(s.genre.en)}</span>`,
    `            <span class="release-date" data-i18n="d.${s.slug}">${html(s.vormerken ? 'Out ' + datumText(s.datum, 'en') : datumText(s.datum, 'en'))}</span>`,
    '        </a>'].join('\n'));
  const texte = lang => SONGS.flatMap(s => [
    `        "g.${s.slug}": "${js(s.genre[lang])}",`,
    `        "d.${s.slug}": "${js(s.vormerken ? (lang === 'de' ? 'Erscheint am ' : 'Out ') + datumText(s.datum, lang) : datumText(s.datum, lang))}",`]).join('\n');
  const ld = {
    '@context': 'https://schema.org', '@type': 'MusicGroup', name: 'Veriatax Interactive', url: 'https://veriatax.com/music/',
    sameAs: SOCIAL.map(([, u]) => u),
    track: SONGS.map(s => ({ '@type': 'MusicRecording', name: s.titel, url: `https://veriatax.com/music/${s.slug}/`, datePublished: s.datum })),
  };
  return fuellen(vorlage('musik-uebersicht.html'), {
    NEUESTER: SONGS[0].slug, INTRO_EN: html(intro.en), JS_INTRO_DE: js(intro.de), JS_INTRO_EN: js(intro.en),
    KARTEN: karten.join('\n'), JS_KARTEN_DE: texte('de'), JS_KARTEN_EN: texte('en'),
    ICON_SPOTIFY: ICON.spotify, ICON_APPLE: ICON.apple, JSON_LD: JSON.stringify(ld, null, 2), PLAYLIST: html(PLAYLIST),
  });
}

// Musikbereich und Zahlen der Startseite
Object.assign(BAUSTEINE, {
  'musik-startseite'({ p }) {   // Links zu music/ gelten auf / und /de/ gleichermassen
    const gross = SONGS.slice(0, STARTSEITE_GROSS), klein = SONGS.slice(STARTSEITE_GROSS, STARTSEITE_GROSS + STARTSEITE_KLEIN);
    const z = ['<!-- Neueste Releases -->', '<div class="music-featured">'];
    gross.forEach((s, i) => z.push(
      `    <a class="music-card-featured glass" href="music/${s.slug}/">`,
      '        <div class="music-cover">',
      `            <img src="${p}images/${s.slug}-400.webp" alt="${html(s.titel)}" width="400" height="400" loading="lazy">`,
      '            <div class="music-cover-play">&#9654;</div>',
      '        </div>',
      '        <div class="music-info">',
      `            <span class="music-label" data-i18n="${i === 0 ? 'music.latest' : 'music.previous'}">${i === 0 ? 'Latest Release' : 'Previous Release'}</span>`,
      `            <h3 class="music-title">${html(s.titel)}</h3>`,
      `            <p class="music-genre" data-i18n="m.${s.slug}.genre">${html(s.genre.en)}</p>`,
      `            <p class="music-desc" data-i18n="m.${s.slug}.kurz">${html(kurztext(s, 'en'))}</p>`,
      s.vormerken ? '            <span class="music-platform" data-i18n="music.presave">Pre-save now &rarr;</span>'
                  : '            <span class="music-platform" data-i18n="music.listen">Listen now &rarr;</span>',
      '        </div>',
      '    </a>'));
    z.push('</div>', '', '<!-- Weitere Releases -->', '<h3 class="music-grid-heading" data-i18n="music.more">More Releases</h3>', '<div class="music-grid">');
    for (const s of klein) z.push(
      `    <a class="music-card-compact glass" href="music/${s.slug}/">`,
      `        <img src="${p}images/thumbs/${s.slug}.webp" alt="${html(s.titel)}" class="music-thumb" width="144" height="144" loading="lazy">`,
      '        <div class="music-card-text">',
      `            <h4>${html(s.titel)}</h4>`,
      `            <p data-i18n="m.${s.slug}.genre">${html(s.genre.en)}</p>`,
      '        </div>',
      '        <span class="music-card-arrow">&rarr;</span>',
      '    </a>');
    z.push('</div>', '<div class="music-all">',
      `    <a href="music/" class="btn btn-ghost" data-i18n="music.all">View all ${SONGS.length} releases &rarr;</a>`, '</div>');
    return z;
  },
  // Texte dazu in js/i18n.js
  'musik-texte'({ schalter }) {
    const lang = schalter.has('de') ? 'de' : 'en';
    const z = [];
    for (const s of SONGS.slice(0, STARTSEITE_GROSS + STARTSEITE_KLEIN)) z.push(`"m.${s.slug}.genre": "${js(s.genre[lang])}",`);
    for (const s of SONGS.slice(0, STARTSEITE_GROSS)) z.push(`"m.${s.slug}.kurz": "${js(kurztext(s, lang))}",`);
    z.push(`"music.all": "${lang === 'de' ? `Alle ${SONGS.length} Releases ansehen →` : `View all ${SONGS.length} releases →`}",`);
    return z;
  },
  zahlen() {
    const karte = (wert, ziel, k, t) => ['<div class="stat-card glass">',
      `    <div class="stat-value"${ziel ? ` data-target="${wert}"` : ''}>${wert}</div>`,
      `    <div class="stat-label" data-i18n="${k}">${t}</div>`, '</div>'];
    return [...karte(ANZAHL.spiele, true, 'stat.games', 'Games'), ...karte(SONGS.length, true, 'stat.music', 'Music Releases'),
      ...karte(ANZAHL.tools, false, 'stat.tools', 'Tool'), ...karte('∞', false, 'stat.ideas', 'Ideas in the Queue')];
  },
});

// Sitemap: feste Seiten mit Stand und Gewicht; Musikseiten kommen aus musik.json
const SITEMAP = [
  ['', '2026-11-27', '1.0'],
  ['games/flame-leap-lion/', '2026-11-27', '0.9'],
  ['tools/meter-scout/', '2026-11-27', '0.8'],
  ['games/mindforge/', '2026-11-27', '0.8'],
  ['music/', null, '0.8'],
  ['privacy/', '2026-12-23', '0.4'],
  ['licenses/', '2026-11-27', '0.3'],
  ['impressum/', '2026-11-27', '0.4'],
];
function sitemap() {
  const max = (...d) => d.filter(Boolean).sort().pop();
  const neuester = SONGS[0].datum;
  const eintraege = [];
  for (const [p, stand, prio] of SITEMAP) {
    if (p === 'music/') {
      eintraege.push([p, max(STAND_MUSIK, neuester), prio]);
      SONGS.forEach((s, i) => eintraege.push([`music/${s.slug}/`, max(STAND_MUSIK, s.datum), i < 3 ? '0.8' : '0.7']));
    } else eintraege.push([p, p === '' ? max(stand, neuester) : stand, prio]);
  }
  const mitDe = eintraege.flatMap(e => (hatDeutsch(e[0]) ? [e, ['de/' + e[0], max(e[1], STAND_DEUTSCH), e[2]]] : [e]));
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...mitDe.flatMap(([p, d, pr]) => ['    <url>', `        <loc>https://veriatax.com/${p}</loc>`, `        <lastmod>${d}</lastmod>`, `        <priority>${pr}</priority>`, '    </url>']),
    '</urlset>', ''].join('\n');
}

// ----------------------------------------------------------------- Ablauf

function pfadZurWurzel(datei) {
  const rel = path.relative(ROOT, datei).split(path.sep);
  if (rel.length === 1 && rel[0] === '404.html') return '/';   // 404 wird unter jeder Adresse gezeigt
  return '../'.repeat(rel.length - 1);
}

function dateien(dir = ROOT, liste = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name.startsWith('_') || e.name === 'node_modules') continue;
    if (dir === ROOT && e.name === 'de') continue;            // /de/ wird ganz aus den englischen Seiten erzeugt
    const voll = path.join(dir, e.name);
    if (e.isDirectory()) dateien(voll, liste);
    else if (/\.(html|css|js)$/.test(e.name)) liste.push(voll);
  }
  return liste;
}

const MARKE = /^([ \t]*)(<!--|\/\*) gemeinsam:([a-z-]+)((?: [a-z-]+)*) (-->|\*\/)\n([\s\S]*?)^([ \t]*)(<!--|\/\*) \/gemeinsam:\3 (-->|\*\/)$/gm;
let bausteine = 0;

// Seiten mit deutscher Fassung unter /de/ (Pfade ohne index.html). Rechtliches und 404 bleiben
// eine Seite mit Umschalter, weil dort beide Sprachen schon im HTML stehen.
const DEUTSCH = ['', 'games/flame-leap-lion/', 'games/mindforge/', 'tools/meter-scout/', 'music/', ...SONGS.map(s => `music/${s.slug}/`)];
const hatDeutsch = z => DEUTSCH.includes(z.replace(/#.*$/, ''));

// Titel und Beschreibungen der deutschen Fassungen (Songs: aus musik.json)
const META_DE = {
  '': {
    title: 'Veriatax Interactive – Spiele · Musik · Tools',
    description: 'Veriatax Interactive entwickelt Handyspiele, produziert elektronische Musik und baut datenschutzfreundliche Tools. Entdecke Flame Leap Lion, MindForge und unsere Musik.',
    ogTitle: 'Veriatax Interactive – Spiele · Musik · Tools',
    ogDescription: 'Unabhängiges Studio aus Deutschland: Handyspiele, elektronische Musik und datenschutzfreundliche Tools.',
  },
  'games/flame-leap-lion/': {
    title: 'Flame Leap Lion: Circus Run – kostenloses Ein-Tipp-Arcade-Spiel',
    description: 'Tippe, damit dein Zirkuslöwe durch lodernde Feuerringe springt. Kostenloses Ein-Tipp-Arcade-Spiel für Android mit sieben Charakteren, drei Schwierigkeitsgraden, weltweiten Bestenlisten, täglichen Herausforderungen, Power-Ups und Boss-Ringen.',
    ogTitle: 'Flame Leap Lion: Circus Run – kostenloses Ein-Tipp-Arcade-Spiel',
    ogDescription: 'Tippe und spring durch lodernde Feuerringe. Sieben Charaktere, weltweite Bestenlisten, tägliche Herausforderungen, Power-Ups und Boss-Ringe – kostenlos bei Google Play.',
    videoDescription: 'Spielszenen vom Hauptmenü über Feuerringe und Kombos bis zum neuen Highscore.',
  },
  'games/mindforge/': {
    title: 'MindForge – Sudoku, Mathe-Rätsel & Kreuzworträtsel für Android',
    description: 'MindForge – drei Rätselarten in einer Android-App: Sudoku, Mathe-Rätsel und Kreuzworträtsel. Mit drei Tagesrätseln, 16 Designs, Zen-Modus, Erfolgen und Google-Play-Bestenlisten.',
    ogTitle: 'MindForge – Sudoku, Mathe-Rätsel & Kreuzworträtsel',
    ogDescription: 'Drei Rätselarten in einer App – Sudoku, Mathe-Rätsel und Kreuzworträtsel – mit Tagesrätseln, 16 Designs, Erfolgen und Bestenlisten.',
  },
  'tools/meter-scout/': {
    title: 'Meter Scout – Zählerstände & Abschlag-Check für Android',
    description: 'Meter Scout erfasst deine Zählerstände für Strom, Gas, Wasser und Wärme und schätzt, ob dein Abschlag für die Jahresabrechnung reicht. Offline, ohne Konto, ohne Werbung.',
    ogTitle: 'Meter Scout – Zählerstände & Abschlag-Check',
    ogDescription: 'Zählerstände erfassen und sehen, ob dein Abschlag reicht. Offline, ohne Konto, ohne Werbung.',
  },
  'music/': {
    title: 'Musik – Veriatax Interactive',
    description: 'Alle Musikveröffentlichungen von Veriatax Interactive: elektronische Singles von Tropical House und Melodic Chill bis Synthwave und Neon-EDM.',
    ogTitle: 'Musik – Veriatax Interactive',
    ogDescription: 'Alle Musikveröffentlichungen von Veriatax Interactive: elektronische Singles von Tropical House und Melodic Chill bis Synthwave und Neon-EDM.',
  },
};
for (const s of SONGS) META_DE[`music/${s.slug}/`] = {
  title: `${s.titel} – ${zusatz(s, 'de')} | Veriatax`, description: s.text.de,
  ogTitle: `${s.titel} – Veriatax Interactive`, ogDescription: s.text.de, genre: s.genre.de,
};

function seitenpfad(datei) {          // Adresse einer Datei relativ zur Wurzel, ohne de/ und index.html
  let r = path.relative(ROOT, datei).split(path.sep).join('/');
  if (r.startsWith('de/')) r = r.slice(3);
  return r.replace(/(^|\/)index\.html$/, '$1');
}

function bausteineEinsetzen(text, datei, lang = 'en') {
  const p = pfadZurWurzel(datei);
  const pfad = seitenpfad(datei);
  const link = z => (lang === 'de' && hatDeutsch(z) ? `${p}de/${z}` : p + z);
  const deLink = z => (lang === 'en' && !hatDeutsch(pfad) && hatDeutsch(z) ? ` data-href-de="${p}de/${z}"` : '');
  const neu = text.replace(MARKE, (ganz, einzug, auf, name, schalterText, zu, _innen, einzug2, auf2, zu2) => {
    const fn = BAUSTEINE[name];
    if (!fn) { fehler.push(`${path.relative(ROOT, datei)}: unbekannter Baustein "${name}"`); return ganz; }
    bausteine++;
    const schalter = new Set(schalterText.trim().split(/\s+/).filter(Boolean));
    const zeilen = fn({ p, schalter, lang, pfad, link, deLink }).map(l => (l ? einzug + l : l));
    return `${einzug}${auf} gemeinsam:${name}${schalterText} ${zu}\n${zeilen.join('\n')}\n${einzug}${auf2} /gemeinsam:${name} ${zu2}`;
  });
  const offen = (neu.match(/gemeinsam:[a-z-]+/g) || []).length - 2 * ((neu.match(/\/gemeinsam:[a-z-]+/g) || []).length);
  if (offen !== 0) fehler.push(`${path.relative(ROOT, datei)}: Markierung ohne Gegenstueck`);
  if (/\/gemeinsam:[a-z-]+ (?!-->|\*\/)/.test(neu)) fehler.push(`${path.relative(ROOT, datei)}: Schlussmarkierung bitte ohne Schalter, z. B. <!-- /gemeinsam:fusszeile -->`);
  if (DEUTSCH.includes(pfad) && !neu.includes('gemeinsam:sprache')) fehler.push(`${path.relative(ROOT, datei)}: Baustein "sprache" fehlt`);
  if (neu.includes('gemeinsam:menue-css') && !neu.includes('gemeinsam:bewegung-css')) fehler.push(`${path.relative(ROOT, datei)}: Baustein "bewegung-css" fehlt`);
  if (neu.includes('data-href-de=') && !neu.includes('gemeinsam:sprachlinks')) fehler.push(`${path.relative(ROOT, datei)}: Baustein "sprachlinks" fehlt`);
  return neu;
}

// ------------------------------------------------------------- deutsche Fassung
// Aus der fertigen englischen Seite entsteht die deutsche: Texte aus dem Woerterbuch der Seite
// stehen direkt im HTML (fuer Suchmaschinen und ohne JavaScript), Links zeigen auf /de/,
// Bilder und Video in der deutschen Fassung.

const htmlAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function klammerEnde(text, start) {   // Index der schliessenden } zu text[start] === '{', Zeichenketten beachtet
  let tiefe = 0, str = null;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (str) { if (c === '\\') i++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') str = c;
    else if (c === '{') tiefe++;
    else if (c === '}' && --tiefe === 0) return i;
  }
  return -1;
}
function objektCode(text, name) {
  const m = new RegExp(`const ${name} = \\{`).exec(text);
  if (!m) return null;
  const ende = klammerEnde(text, m.index + m[0].length - 1);
  return text.slice(m.index, ende + 1) + ';';
}
function woerterbuch(text, i18nJs) {
  if (text.includes('js/i18n.js')) return new Function(`${i18nJs}\nreturn translations;`)().de;
  const common = objektCode(text, 'COMMON_TRANS') || '';
  const name = /const pageTrans = \{/.test(text) ? 'pageTrans' : 'navTrans';
  return new Function(`${common}\n${objektCode(text, name)}\nreturn ${name};`)().de;
}

// Teile ausserhalb von <script> und <style> bearbeiten
function ohneSkripte(text, fn) {
  return text.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>)/).map((t, i) => (i % 2 ? t : fn(t))).join('');
}
function attr(tag, name, wert) {
  const re = new RegExp(`(\\s${name}=")[^"]*(")`);
  return re.test(tag) ? tag.replace(re, `$1${htmlAttr(wert)}$2`) : tag.replace(/\s*\/?>$/, m => ` ${name}="${htmlAttr(wert)}"${m}`);
}
const holeAttr = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? m[1] : null; };

function texteEinsetzen(text, d) {   // Inhalt jedes Elements mit data-i18n durch den deutschen Text ersetzen
  const re = /<([a-zA-Z][a-zA-Z0-9]*)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>/g;
  let aus = '', pos = 0, m;
  while ((m = re.exec(text))) {
    const [start, tagName, key] = m;
    const innenAb = m.index + start.length;
    // passendes Ende suchen (gleiche Tags zaehlen)
    const tagRe = new RegExp(`<(/?)${tagName}\\b[^>]*>`, 'gi');
    tagRe.lastIndex = innenAb;
    let tiefe = 1, t, ende = -1;
    while ((t = tagRe.exec(text))) { tiefe += t[1] ? -1 : 1; if (!tiefe) { ende = t.index; break; } }
    if (ende < 0) { fehler.push(`deutsche Fassung: </${tagName}> fehlt nach data-i18n="${key}"`); break; }
    if (d[key] === undefined || d[key] === '') continue;
    aus += text.slice(pos, innenAb) + html(d[key]);
    pos = ende; re.lastIndex = ende;
  }
  return aus + text.slice(pos);
}

function deutscheFassung(enText, enDatei, deDatei, i18nJs) {
  const pfad = seitenpfad(enDatei);
  const meta = META_DE[pfad];
  if (!meta) { fehler.push(`deutsche Fassung: META_DE fuer "${pfad}" fehlt`); return enText; }
  const d = woerterbuch(enText, i18nJs);
  const enDir = path.posix.dirname('/' + path.relative(ROOT, enDatei).split(path.sep).join('/'));
  const deDir = path.posix.dirname('/' + path.relative(ROOT, deDatei).split(path.sep).join('/'));
  // 1. Bausteine leeren (werden fuer /de/ neu geschrieben)
  let t = enText.replace(MARKE, (g, einzug, auf, name, sch, zu, _i, e2, auf2, zu2) => `${einzug}${auf} gemeinsam:${name}${sch} ${zu}\n${e2}${auf2} /gemeinsam:${name} ${zu2}`);
  // 2. relative Adressen fuer den neuen Ort umrechnen; Seiten mit deutscher Fassung -> /de/
  const umrechnen = u => {
    if (!u || /^([a-z]+:|\/|#)/i.test(u)) return u;
    const ziel = path.posix.normalize(path.posix.join(enDir, u.replace(/[?#].*$/, '')));
    const rest = u.slice(u.replace(/[?#].*$/, '').length);
    let z = ziel.replace(/^\//, '') + (u.replace(/[?#].*$/, '').endsWith('/') && !ziel.endsWith('/') ? '/' : '');
    if (z === '.') z = '';
    const neuZiel = hatDeutsch(z) ? `/de/${z}` : `/${z}`;
    let r = path.posix.relative(deDir, neuZiel) || '.';
    if (neuZiel.endsWith('/') && r !== '.') r += '/';
    if (r === '.') r = './';
    return r + rest;
  };
  t = ohneSkripte(t, teil => teil.replace(/(\s(?:href|src|poster|data-src-en|data-src-de|data-poster-en|data-poster-de)=")([^"]*)(")/g,
    (g, a, u, z) => a + umrechnen(u) + z).replace(/(\ssrcset=")([^"]*)(")/g, (g, a, s, z) =>
    a + s.split(',').map(x => { const [u, w] = x.trim().split(/\s+/); return umrechnen(u) + (w ? ' ' + w : ''); }).join(', ') + z))
    .replace(/(<script\b[^>]*\ssrc=")([^"]*)(")/g, (g, a, u, z) => a + umrechnen(u) + z);     // externe Skripte
  // 3. Sprache, Titel, Beschreibungen, Adresse
  const enUrl = `https://veriatax.com/${pfad}`, deUrl = `https://veriatax.com/de/${pfad}`;
  t = t.replace(/<html lang="en">/, '<html lang="de">')
    .replace(/<title>[^<]*<\/title>/, `<title>${html(meta.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${htmlAttr(meta.description)}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${htmlAttr(meta.ogTitle)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${htmlAttr(meta.ogDescription)}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${htmlAttr(meta.ogTitle)}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${htmlAttr(meta.ogDescription)}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${deUrl}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${deUrl}$2`);
  // strukturierte Daten: Adresse, Beschreibung und Sprache der deutschen Fassung
  const videoDe = {};   // Dateiname englisches Video/Vorschaubild -> deutsches
  for (const [v] of enText.matchAll(/<video\b[^>]*>/g)) for (const a of ['src', 'poster']) {
    const e = holeAttr(v, `data-${a}-en`), d = holeAttr(v, `data-${a}-de`);
    if (e && d) videoDe[path.posix.basename(e)] = path.posix.basename(d);
  }
  t = t.replace(/(<script type="application\/ld\+json">\s*)([\s\S]*?)(\s*<\/script>)/, (g, a, j, z) => {
    const ld = JSON.parse(j);
    if (ld.url === enUrl) ld.url = deUrl;
    if (ld.description) ld.description = meta.description;
    if (ld.inLanguage) ld.inLanguage = 'de';
    if (meta.genre && ld.genre) ld.genre = meta.genre;
    if (ld.trailer) {
      if (meta.videoDescription) ld.trailer.description = meta.videoDescription;
      else fehler.push(`deutsche Fassung: META_DE fuer "${pfad}" braucht videoDescription`);
      for (const k of ['contentUrl', 'thumbnailUrl']) if (videoDe[path.posix.basename(ld.trailer[k] || '')])
        ld.trailer[k] = ld.trailer[k].replace(/[^/]+$/, videoDe[path.posix.basename(ld.trailer[k])]);
    }
    return a + JSON.stringify(ld, null, 2) + z;
  });
  // 4. Bausteine fuer /de/ schreiben
  t = bausteineEinsetzen(t, deDatei, 'de');
  // 5. Texte, Bilder und Video in der deutschen Fassung
  t = ohneSkripte(t, teil => texteEinsetzen(teil, d)
    .replace(/<img\b[^>]*\sdata-(?:src|alt)-de="[^"]*"[^>]*>/g, tag => {
      let n = tag;
      if (holeAttr(tag, 'data-src-de') !== null) n = attr(n, 'src', holeAttr(tag, 'data-src-de'));
      if (holeAttr(tag, 'data-alt-de') !== null) n = attr(n, 'alt', holeAttr(tag, 'data-alt-de'));
      return n;
    })
    .replace(/<[a-z]+\b[^>]*\saria-label="[^"]*"[^>]*\sdata-alt-de="[^"]*"[^>]*>/g, tag => attr(tag, 'aria-label', holeAttr(tag, 'data-alt-de')))
    .replace(/(<video\b[^>]*>)([\s\S]*?<\/video>)/g, (g, v, rest) => {
      const src = holeAttr(v, 'data-src-de'), poster = holeAttr(v, 'data-poster-de');
      if (poster) v = attr(v, 'poster', poster);
      if (src) rest = rest.replace(/(<source\b[^>]*\ssrc=")[^"]*(")/, `$1${src}$2`);
      return v + rest;
    }));
  return t;
}

// Ergebnis je Datei: erzeugte Seiten ganz aus Vorlagen, alle anderen nur ihre Bausteine
const ergebnis = new Map();
if (!fehler.length) {
  for (const s of SONGS) {
    const d = path.join(ROOT, 'music', s.slug, 'index.html');
    ergebnis.set(d, bausteineEinsetzen(songseite(s), d));
  }
  const u = path.join(ROOT, 'music', 'index.html');
  ergebnis.set(u, bausteineEinsetzen(uebersicht(), u));
  ergebnis.set(path.join(ROOT, 'sitemap.xml'), sitemap());
  for (const datei of dateien()) {
    if (ergebnis.has(datei)) continue;
    const alt = fs.readFileSync(datei, 'utf8');
    if (alt.includes('gemeinsam:')) ergebnis.set(datei, bausteineEinsetzen(alt, datei));
  }
  // deutsche Fassungen unter /de/
  const i18nDatei = path.join(ROOT, 'js', 'i18n.js');
  const i18nJs = ergebnis.get(i18nDatei) || fs.readFileSync(i18nDatei, 'utf8');
  for (const z of DEUTSCH) {
    const en = path.join(ROOT, ...z.split('/').filter(Boolean), 'index.html');
    const de = path.join(ROOT, 'de', ...z.split('/').filter(Boolean), 'index.html');
    const enText = ergebnis.get(en) || fs.readFileSync(en, 'utf8');
    ergebnis.set(de, deutscheFassung(enText, en, de, i18nJs));
  }
  // Versionsnummern fuer CSS und JS: ?v= ist ein Pruefwert des Inhalts. So holen Browser nach
  // jeder Aenderung die neue Datei, ohne dass jemand die Nummer von Hand erhoehen muss.
  const inhalt = d => ergebnis.get(d) ?? fs.readFileSync(d, 'utf8');
  const versionen = new Map();
  const version = rel => {
    if (!versionen.has(rel)) {
      const d = path.join(ROOT, rel);
      versionen.set(rel, fs.existsSync(d) ? createHash('sha256').update(inhalt(d)).digest('hex').slice(0, 10) : null);
    }
    return versionen.get(rel);
  };
  for (const datei of [...ergebnis.keys(), ...dateien()]) {
    if (!datei.endsWith('.html')) continue;
    const t = inhalt(datei);
    const neu = t.replace(/(\s(?:href|src)="[^"?#]*?)((?:css|js)\/[\w.-]+\.(?:css|js))\?v=[^"]*"/g, (g, vorne, rel) => {
      const h = version(rel);
      if (!h) { fehler.push(`${path.relative(ROOT, datei)}: ${rel} gibt es nicht`); return g; }
      return `${vorne}${rel}?v=${h}"`;
    });
    if (neu !== t) ergebnis.set(datei, neu);
  }
}

if (fehler.length) { console.error(fehler.join('\n')); console.error('Nichts geschrieben.'); process.exit(1); }

let geaendert = 0;
for (const [datei, neu] of ergebnis) {
  const alt = fs.existsSync(datei) ? fs.readFileSync(datei, 'utf8') : null;
  if (neu === alt) continue;
  geaendert++;
  if (CHECK) fehler.push(`${path.relative(ROOT, datei)}: ${alt === null ? 'fehlt' : 'veraltet'}, bitte "node _src/build.mjs" ausfuehren`);
  else { fs.mkdirSync(path.dirname(datei), { recursive: true }); fs.writeFileSync(datei, neu); }
}

if (fehler.length) { console.error(fehler.join('\n')); process.exit(1); }
console.log(CHECK ? `Alles aktuell (${SONGS.length} Songs, ${bausteine} Bausteine geprueft).`
  : `${SONGS.length} Songs, ${bausteine} Bausteine, ${geaendert} Dateien geaendert.`);
