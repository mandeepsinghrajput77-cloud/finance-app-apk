#!/usr/bin/env node
/**
 * scripts/make-offline.mjs
 *
 * www/index.html ke online CDN links (Tailwind, Chart.js, Lucide, Google Fonts)
 * ko local offline files se replace karta hai:
 *
 *   Tailwind CDN  -> <link href="css/tailwind.css">   (tailwind CLI se build hota hai)
 *   Chart.js CDN  -> www/vendor/chart.umd.js          (node_modules/chart.js se copy)
 *   Lucide CDN    -> www/vendor/lucide.min.js         (node_modules/lucide se copy)
 *   Google Fonts  -> www/css/fonts.css + www/fonts/*.woff2  (@fontsource se)
 *
 * Use:
 *   node scripts/make-offline.mjs           # convert + copy files
 *   node scripts/make-offline.mjs --check   # sirf check; external link mila to exit code 1
 *
 * Script idempotent hai: dobara chalane par kuch nahi bigadta.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const WWW = path.join(ROOT, 'www');
const INDEX = path.join(WWW, 'index.html');
const CHECK_ONLY = process.argv.includes('--check');
const FONT_SUBSETS = ['latin', 'latin-ext', 'devanagari']; // latin-ext me Rupee sign (U+20B9) aata hai
const warnings = [];
const warn = (m) => { warnings.push(m); console.warn('  ! ' + m); };
const log = (m) => console.log('  - ' + m);

if (!fs.existsSync(INDEX)) {
  console.error('ERROR: www/index.html nahi mili. Ye script repo ke root se chalayein.');
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* CHECK MODE                                                          */
/* ------------------------------------------------------------------ */
function listFiles(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'vendor' || e.name === 'node_modules') continue;
      listFiles(p, exts, out);
    } else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

function findExternal() {
  const problems = [];
  const tagRe = /<(script|link|img|source|iframe|video|audio)\b[^>]*?\b(?:src|href)=["']((?:https?:)?\/\/[^"']+)["'][^>]*>/gi;
  for (const f of listFiles(WWW, ['.html'])) {
    const html = fs.readFileSync(f, 'utf8');
    let m;
    while ((m = tagRe.exec(html))) problems.push(`${path.relative(ROOT, f)}: <${m[1]}> -> ${m[2]}`);
    if (/@import\s+(?:url\()?["']?https?:/i.test(html)) problems.push(`${path.relative(ROOT, f)}: @import external`);
    if (/url\(\s*["']?https?:/i.test(html)) problems.push(`${path.relative(ROOT, f)}: CSS url(http...)`);
  }
  for (const f of listFiles(WWW, ['.css'])) {
    const css = fs.readFileSync(f, 'utf8');
    if (/(@import\s+(?:url\()?["']?https?:|url\(\s*["']?https?:)/i.test(css))
      problems.push(`${path.relative(ROOT, f)}: CSS me external URL`);
  }
  return problems;
}

if (CHECK_ONLY) {
  console.log('Offline check...');
  const problems = findExternal();
  const need = ['css/tailwind.css'];
  for (const n of need) if (!fs.existsSync(path.join(WWW, n))) problems.push(`missing: www/${n} (npm run build:web chalayein)`);
  if (problems.length) {
    problems.forEach((p) => console.error('  x ' + p));
    console.error('FAIL: www/ abhi poori tarah offline nahi hai.');
    process.exit(1);
  }
  console.log('OK: www/ me koi external CDN link nahi hai.');
  process.exit(0);
}

/* ------------------------------------------------------------------ */
/* HELPERS                                                             */
/* ------------------------------------------------------------------ */
function ensureDir(d) { fs.mkdirSync(d, { recursive: true }); }

function ensureNpmPackage(pkg) {
  const dir = path.join(ROOT, 'node_modules', ...pkg.split('/'));
  if (fs.existsSync(dir)) return dir;
  log(`npm install --no-save ${pkg}`);
  try {
    execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-save', pkg], {
      stdio: 'inherit', cwd: ROOT
    });
  } catch { /* neeche check hoga */ }
  return fs.existsSync(dir) ? dir : null;
}

function copyFirstExisting(candidates, dest) {
  for (const c of candidates) {
    if (fs.existsSync(c)) { ensureDir(path.dirname(dest)); fs.copyFileSync(c, dest); return true; }
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* GOOGLE FONTS PARSER                                                 */
/* ------------------------------------------------------------------ */
function parseGoogleFonts(href) {
  const clean = href.replace(/&amp;/g, '&');
  const u = new URL(clean.startsWith('//') ? 'https:' + clean : clean);
  const fams = [];
  const raw = u.searchParams.getAll('family');
  const entries = [];
  raw.forEach((r) => r.split('|').forEach((x) => x && entries.push(x)));
  for (const e of entries) {
    const [nameRaw, spec = ''] = e.split(':');
    const name = nameRaw.replace(/\+/g, ' ').trim();
    const weights = new Set();
    if (spec.includes('@')) {                       // css2: ital,wght@0,400;1,700  |  wght@400;500  |  wght@100..900
      const [axes, vals] = spec.split('@');
      const axisList = axes.split(',');
      const wi = axisList.indexOf('wght');
      vals.split(';').forEach((v) => {
        const parts = v.split(',');
        const w = wi >= 0 ? parts[wi] : null;
        if (!w) return;
        if (w.includes('..')) [400, 500, 600, 700].forEach((x) => weights.add(x));
        else if (/^\d+$/.test(w)) weights.add(Number(w));
      });
    } else if (spec) {                              // css v1: Inter:400,500,700italic
      spec.split(',').forEach((v) => { const n = parseInt(v, 10); if (n) weights.add(n); });
    }
    if (!weights.size) weights.add(400);
    fams.push({ name, weights: [...weights].sort((a, b) => a - b) });
  }
  return fams;
}

function buildFonts(families) {
  const outCss = [];
  const fontsDir = path.join(WWW, 'fonts');
  ensureDir(fontsDir);
  for (const fam of families) {
    const slug = fam.name.toLowerCase().replace(/\s+/g, '-');
    const dir = ensureNpmPackage(`@fontsource/${slug}`);
    if (!dir) { warn(`Font "${fam.name}" ka @fontsource package nahi mila; system font fallback chalega.`); continue; }
    for (const w of fam.weights) {
      // <weight>.css me har subset ka @font-face + unicode-range hota hai
      const cssFile = path.join(dir, `${w}.css`);
      if (!fs.existsSync(cssFile)) { warn(`${fam.name} ka weight ${w} available nahi hai.`); continue; }
      const blocks = fs.readFileSync(cssFile, 'utf8').match(/@font-face\s*\{[^}]*\}/g) || [];
      for (const block of blocks) {
        const m = block.match(/url\(\.\/files\/([^)]+?)\.woff2\)/);
        if (!m) continue;
        const base = m[1];                                          // e.g. inter-latin-ext-400-normal
        const subset = base.replace(`${slug}-`, '').replace(`-${w}-normal`, '');
        if (!FONT_SUBSETS.includes(subset)) continue;
        const src = path.join(dir, 'files', base + '.woff2');
        if (!fs.existsSync(src)) continue;
        fs.copyFileSync(src, path.join(fontsDir, base + '.woff2'));
        const cleaned = block.replace(/src:[^;]*;/, `src: url(../fonts/${base}.woff2) format('woff2');`);
        outCss.push(`/* ${base} */\n` + cleaned);
      }
    }
    log(`font: ${fam.name} (${fam.weights.join(', ')})`);
  }
  ensureDir(path.join(WWW, 'css'));
  fs.writeFileSync(path.join(WWW, 'css', 'fonts.css'), '/* auto-generated by scripts/make-offline.mjs */\n' + outCss.join('\n\n') + '\n');
}

/* ------------------------------------------------------------------ */
/* MAIN                                                                */
/* ------------------------------------------------------------------ */
console.log('Offline conversion: www/index.html');
let html = fs.readFileSync(INDEX, 'utf8');
const original = html;
const used = { tailwind: false, chart: false, lucide: false, fonts: false };
let fontFamilies = [];

// ---- <script src="..."> tags
html = html.replace(/[ \t]*<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>[ \t]*\r?\n?/gi, (tag, src) => {
  if (!/^(https?:)?\/\//i.test(src)) return tag;                       // local file hai, chhod do
  if (/cdn\.tailwindcss\.com/i.test(src)) {
    if (/[?&]plugins=/i.test(src)) warn('Tailwind CDN me plugins=... the; tailwind.config.js me plugins add karein (npm i -D @tailwindcss/forms etc).');
    if (used.tailwind) return '';
    used.tailwind = true;
    return '  <link rel="stylesheet" href="css/tailwind.css">\n';
  }
  if (/chartjs-(plugin|adapter)|chart\.js\/helpers/i.test(src)) { warn(`Chart.js plugin/adapter local nahi kiya: ${src} (npm se install karke www/vendor me copy karein)`); return tag; }
  if (/chart(\.js)?(@|\/|\.min|\.umd|$)|\/chart\./i.test(src) && /chart/i.test(src)) {
    if (used.chart) return '';
    used.chart = true;
    return '  <script src="vendor/chart.umd.js"></script>\n';
  }
  if (/lucide/i.test(src)) {
    if (/lucide-(react|vue|static)/i.test(src)) warn(`Ye Lucide variant auto-convert nahi hua: ${src}`);
    if (used.lucide) return '';
    used.lucide = true;
    return '  <script src="vendor/lucide.min.js"></script>\n';
  }
  warn(`External script abhi bhi hai: ${src}`);
  return tag;
});

// ---- Google Fonts <link>
html = html.replace(/[ \t]*<link\b[^>]*\bhref=["']([^"']*fonts\.googleapis\.com[^"']*)["'][^>]*>[ \t]*\r?\n?/gi, (tag, href) => {
  if (/rel=["']preconnect["']/i.test(tag)) return '';
  fontFamilies.push(...parseGoogleFonts(href));
  if (used.fonts) return '';
  used.fonts = true;
  return '  <link rel="stylesheet" href="css/fonts.css">\n';
});
html = html.replace(/[ \t]*<link\b[^>]*\bhref=["']https?:\/\/fonts\.gstatic\.com[^"']*["'][^>]*>[ \t]*\r?\n?/gi, '');

// ---- inline Tailwind config check
if (/tailwind\.config\s*=/.test(html)) {
  warn('index.html me inline `tailwind.config = {...}` mila. Use tailwind.config.js (theme/darkMode) me move karke inline script hata dein.');
}
if (/<style[^>]*type=["']text\/tailwindcss["']/i.test(html)) {
  warn('index.html me <style type="text/tailwindcss"> mila. Uska content src/tailwind.input.css me daal dein.');
}

// ---- Files banao / copy karo
if (used.chart || /new\s+Chart\s*\(/.test(html)) {
  const dir = ensureNpmPackage('chart.js');
  const ok = dir && copyFirstExisting(
    [path.join(dir, 'dist', 'chart.umd.js'), path.join(dir, 'dist', 'chart.umd.min.js'), path.join(dir, 'dist', 'chart.min.js')],
    path.join(WWW, 'vendor', 'chart.umd.js'));
  ok ? log('vendor/chart.umd.js ready') : warn('chart.js copy nahi hua (npm install chart.js)');
}
if (used.lucide || /lucide\.createIcons/.test(html)) {
  const dir = ensureNpmPackage('lucide');
  const ok = dir && copyFirstExisting(
    [path.join(dir, 'dist', 'umd', 'lucide.min.js'), path.join(dir, 'dist', 'umd', 'lucide.js')],
    path.join(WWW, 'vendor', 'lucide.min.js'));
  ok ? log('vendor/lucide.min.js ready') : warn('lucide copy nahi hua (npm install lucide)');
  if (!used.lucide && ok && !/vendor\/lucide\.min\.js/.test(html)) warn('index.html me lucide.createIcons() hai par lucide script tag nahi mila; <script src="vendor/lucide.min.js"></script> add karein.');
}
// index.html already links css/fonts.css but the generated font files are missing -> rebuild Inter
if (!fontFamilies.length && /css\/fonts\.css/.test(html) && !fs.existsSync(path.join(WWW, 'css', 'fonts.css'))) {
  log('css/fonts.css missing, rebuilding Inter');
  fontFamilies.push({ name: 'Inter', weights: [400, 500, 600, 700] });
}
if (fontFamilies.length) buildFonts(fontFamilies);

if (html !== original) {
  fs.writeFileSync(INDEX, html);
  log('www/index.html update ho gayi');
} else {
  log('index.html me badlav ki zaroorat nahi (already offline)');
}

const left = findExternal();
if (left.length) {
  console.warn('\nAbhi bhi external references:');
  left.forEach((l) => console.warn('  ? ' + l));
}
console.log(warnings.length || left.length ? '\nDone (warnings ke saath).' : '\nDone. Ab: npm run build:web ka tailwind step chalayein.');
