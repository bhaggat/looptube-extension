// Renders extension icons (public/icons) and site/favicon.ico from scripts/brand.mjs using Playwright's Chromium.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { logoSvg } from './brand.mjs';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'public/icons');
mkdirSync(out, { recursive: true });

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(entries.length, 4);

  let offset = 6 + entries.length * 16;
  const dir = [];
  const bodies = [];

  for (const { size, data } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // palette colors
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dir.push(entry);
    bodies.push(data);
    offset += data.length;
  }

  return Buffer.concat([header, ...dir, ...bodies]);
}

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function render(svg, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg}</body></html>`,
  );
  await page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

for (const size of [16, 32, 48, 128]) {
  await render(logoSvg({ size, simple: size <= 32 }), size, resolve(out, `icon-${size}.png`));
}
writeFileSync(resolve(out, 'icon.svg'), logoSvg());
await browser.close();

const ico = buildIco([
  { size: 16, data: readFileSync(resolve(out, 'icon-16.png')) },
  { size: 32, data: readFileSync(resolve(out, 'icon-32.png')) },
]);
writeFileSync(resolve(root, 'site/favicon.ico'), ico);
console.log('icons written to', out, 'and site/favicon.ico');
