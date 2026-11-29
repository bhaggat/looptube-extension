// Assembles the landing site (https://looptube.bhaggat.in) from site/ plus store screenshots and icons into site-dist/.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Chrome Web Store item ID: set once the package is uploaded (dev console → item → ID). */
export const STORE_ITEM_ID = '';

const root = resolve(import.meta.dirname, '..');
const MARKER = '<!-- STORE_CTA -->';
const BASE_MARKER = '<!-- SITE_BASE -->';
const PLUS_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

function storeCta(storeUrl) {
  return storeUrl
    ? `<a class="btn btn-primary" href="${storeUrl}" rel="noopener">${PLUS_ICON}Add to Chrome — it’s free</a>`
    : '<span class="btn btn-soon" aria-disabled="true">Coming soon to the Chrome Web Store</span>';
}

export async function buildSite(
  outDir,
  {
    storeUrl = STORE_ITEM_ID ? `https://chromewebstore.google.com/detail/${STORE_ITEM_ID}` : '',
    base = process.env.SITE_BASE ?? '',
  } = {},
) {
  rmSync(outDir, { recursive: true, force: true });
  cpSync(join(root, 'site'), outDir, { recursive: true });

  const shots = join(outDir, 'assets', 'screenshots');
  mkdirSync(shots, { recursive: true });
  const srcShots = join(root, 'store-assets', 'screenshots');
  if (existsSync(srcShots)) {
    for (const f of readdirSync(srcShots)) {
      if (f.endsWith('.png')) cpSync(join(srcShots, f), join(shots, f));
    }
  }
  for (const f of ['icon-128.png', 'icon-32.png', 'icon.svg']) {
    const srcIcon = join(root, 'public', 'icons', f);
    if (existsSync(srcIcon)) cpSync(srcIcon, join(outDir, 'assets', f));
  }

  const index = join(outDir, 'index.html');
  const html = readFileSync(index, 'utf8');
  if (!html.includes(MARKER)) throw new Error(`site/index.html is missing ${MARKER}`);
  writeFileSync(index, html.replaceAll(MARKER, storeCta(storeUrl)));

  const notFound = join(outDir, '404.html');
  const page = readFileSync(notFound, 'utf8');
  if (!page.includes(BASE_MARKER)) throw new Error(`site/404.html is missing ${BASE_MARKER}`);
  const baseHref = `${base.replace(/\/+$/, '')}/`;
  writeFileSync(notFound, page.replace(BASE_MARKER, `<base href="${baseHref}" />`));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const out = join(root, 'site-dist');
  await buildSite(out);
  console.log(`✓ site built → ${out}${existsSync(join(out, 'CNAME')) ? ' (CNAME ok)' : ''}`);
}
