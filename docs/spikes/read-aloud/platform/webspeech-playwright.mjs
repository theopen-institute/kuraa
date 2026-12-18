// Web Speech API in Playwright's WebKit (macOS): voices and boundary events.
// Run: node webspeech-playwright.mjs [--headed] > out.json
// Uses the repo's playwright-core (1.65.1, browser webkit-2388).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const { webkit } = await import(join(here, '../../../node_modules/.pnpm/playwright-core@1.65.1/node_modules/playwright-core/index.mjs'));
const probe = readFileSync(join(here, 'webspeech-page.js'), 'utf8');
const texts = [
  { voiceURI: 'com.apple.voice.premium.en-US.Ava', lang: 'en-US', text: 'Dr. Smith walked 3.5 km in 1999 — and then, quite suddenly, he stopped. See https://example.com/a/b?q=1 for details! Was it worth it? Yes: 42%, more or less.' },
  { voiceURI: 'com.apple.voice.compact.en-US.Samantha', lang: 'en-US', text: 'The quick brown fox jumps over the lazy dog. Then it slept.' },
  { voiceURI: 'com.apple.voice.super-compact.ja-JP.Kyoko', lang: 'ja-JP', text: '今日は良い天気ですね。散歩に行きましょう。' },
];

const browser = await webkit.launch({ headless: !process.argv.includes('--headed') });
const page = await browser.newPage();
await page.setContent('<!doctype html><title>speech</title><p>speech probe</p>');
await page.addScriptTag({ content: probe });
const report = await page.evaluate((texts) => webSpeechProbe({ texts, volume: 0 }), texts);
report.browserVersion = browser.version();
console.log(JSON.stringify(report, null, 1));
await browser.close();
