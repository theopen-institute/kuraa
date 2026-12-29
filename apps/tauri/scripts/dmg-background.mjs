#!/usr/bin/env node
// The picture behind the Mac disk image's window (1078): apps/tauri/dmg/background.svg drawn at its size and at twice
// it, the two kept as one TIFF (background.tiff, which Finder shows sharp on every screen). Run on a Mac after changing
// the SVG, and commit what it makes: node apps/tauri/scripts/dmg-background.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const DMG = join(dirname(fileURLToPath(import.meta.url)), '../dmg');
const svg = readFileSync(join(DMG, 'background.svg'), 'utf8');
const [, width, height] = /width="(\d+)" height="(\d+)"/.exec(svg);
const work = mkdtempSync(join(tmpdir(), 'kuraa-dmg-'));
const browser = await chromium.launch();
try {
  const shots = [];
  for (const scale of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: scale });
    await page.setContent(`<style>html,body{margin:0}svg{display:block}</style>${svg}`);
    const png = join(work, `background@${scale}x.png`);
    await page.screenshot({ path: png });
    await page.close();
    // 72 dots an inch for the first and 144 for the second: how tiffutil knows they are one picture at two sizes.
    execFileSync('sips', ['-s', 'dpiWidth', String(72 * scale), '-s', 'dpiHeight', String(72 * scale), png], { stdio: 'ignore' });
    shots.push(png);
  }
  execFileSync('tiffutil', ['-cathidpicheck', ...shots, '-out', join(DMG, 'background.tiff')], { stdio: 'inherit' });
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
