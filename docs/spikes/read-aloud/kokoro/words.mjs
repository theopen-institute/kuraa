// Word start/end times from the timestamped export's per-token durations.
//   node words.mjs <tag>   (reads out/<tag>.json, and out/<tag>.whisper.json if there)
//
// Kokoro's tokens are phoneme characters (one id each), with a pad at either end. The model turns
// each token's float duration d into max(1, round(d)) frames of 600 samples (25 ms at 24 kHz).
// kokoro-js phonemizes whole chunks with espeak, which sometimes runs words together ("had been"
// -> "hɐdbɪn", "to be" -> "təbi"), so text words are aligned to phoneme words by a small DP over
// their solo phonemizations' lengths; a merged group's time is shared in proportion to those.
import fs from "node:fs";
import path from "node:path";
import { OUT, CACHE, MODEL_ID } from "./common.mjs";
import { phonemize } from "phonemizer";

const tag = process.argv[2] ?? "kokoro-fp32-af_heart";
const { sentences } = JSON.parse(fs.readFileSync(path.join(OUT, `${tag}.json`), "utf8"));
const PUNCT = /[;:,.!?¡¿—…"«»“”(){}\[\]]/;
const STRESS = /[ˈˌː]/g;
const SR = 24000, HOP = 600;

const clean = (w) => w.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "");
const rows = [];
let offset = 0; // seconds: sentences are concatenated in the WAV
let frameCheck = [];

// The tokenizer silently drops characters outside its 115-symbol vocabulary, so read the
// phonemes back from the ids rather than assume one token per character of s.phonemes.
const vocab = JSON.parse(fs.readFileSync(path.join(CACHE, MODEL_ID + "-timestamped", "tokenizer.json"), "utf8")).model.vocab;
const idToChar = Object.fromEntries(Object.entries(vocab).map(([c, id]) => [id, c]));

for (const s of sentences) {
  const ph = s.ids.slice(1, -1).map((id) => idToChar[id]);
  if (ph.join("") !== s.phonemes) console.warn("tokenizer dropped characters:", s.phonemes.length - ph.length);
  const frames = s.durations.map((d) => Math.max(1, Math.round(d)));
  frameCheck.push({ framesTimesHop: frames.reduce((a, b) => a + b, 0) * HOP, samples: s.samples });
  // start time of each token
  const start = [];
  let acc = 0;
  for (const f of frames) (start.push(acc), (acc += f));
  const tokTime = (i) => (start[i] * HOP) / SR; // token i (0 = pad)
  const tokEnd = (i) => ((start[i] + frames[i]) * HOP) / SR;

  // phoneme words: runs of non-space, non-punctuation characters, as token index ranges
  const pw = [];
  let cur = null;
  ph.forEach((c, k) => {
    const tok = k + 1;
    if (c === " " || PUNCT.test(c)) cur = null;
    else if (cur) cur.end = tok;
    else pw.push((cur = { begin: tok, end: tok }));
  });
  pw.forEach((w) => (w.len = ph.slice(w.begin - 1, w.end).join("").replace(STRESS, "").length));

  const tw = s.text.split(/\s+/).map(clean).filter(Boolean);
  const solo = await Promise.all(tw.map(async (w) => (await phonemize(w, "en-us")).join(" ").replace(STRESS, "").length || 1));

  // DP: text words i.., phoneme words j..; steps (a text words : b phoneme words)
  const STEPS = [[1, 1], [2, 1], [3, 1], [1, 2], [1, 3]];
  const n = tw.length, m = pw.length;
  const cost = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(Infinity));
  const back = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
  cost[0][0] = 0;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      if (cost[i][j] === Infinity) continue;
      for (const [a, b] of STEPS) {
        if (i + a > n || j + b > m) continue;
        const tl = solo.slice(i, i + a).reduce((x, y) => x + y, 0);
        const pl = pw.slice(j, j + b).reduce((x, y) => x + y.len, 0);
        const c = cost[i][j] + Math.abs(Math.log(tl / pl)) + (a === 1 && b === 1 ? 0 : 0.6);
        if (c < cost[i + a][j + b]) (cost[i + a][j + b] = c), (back[i + a][j + b] = [a, b]);
      }
    }
  if (cost[n][m] === Infinity) throw new Error("no alignment for: " + s.text);
  const groups = [];
  for (let i = n, j = m; i > 0 || j > 0; ) {
    const [a, b] = back[i][j];
    groups.unshift({ t: [i - a, i], p: [j - b, j] });
    i -= a, j -= b;
  }
  for (const g of groups) {
    const t0 = tokTime(pw[g.p[0]].begin), t1 = tokEnd(pw[g.p[1] - 1].end);
    const ws = tw.slice(g.t[0], g.t[1]);
    const lens = solo.slice(g.t[0], g.t[1]);
    const total = lens.reduce((x, y) => x + y, 0);
    let t = t0;
    ws.forEach((w, k) => {
      const d = ((t1 - t0) * lens[k]) / total;
      rows.push({
        word: w,
        start: offset + t,
        end: offset + t + d,
        phonemes: pw.slice(g.p[0], g.p[1]).map((x) => ph.slice(x.begin - 1, x.end).join("")).join(" "),
        merged: ws.length > 1 || g.p[1] - g.p[0] > 1,
        sentence: sentences.indexOf(s),
      });
      t += d;
    });
  }

  // Fallback estimate with no durations: the sentence's audio shared by characters per word.
  const chars = tw.map((w) => w.length + 1);
  const ctot = chars.reduce((a, b) => a + b, 0);
  const sec = s.samples / SR;
  let e = 0;
  const firstRow = rows.length - tw.length;
  tw.forEach((w, k) => {
    rows[firstRow + k].estStart = offset + (e * sec) / ctot;
    e += chars[k];
    rows[firstRow + k].estEnd = offset + (e * sec) / ctot;
  });
  offset += s.samples / SR;
}

// Whisper reference, matched by normalized word in order (greedy, skipping misses).
const wfile = path.join(OUT, `${tag}.whisper.json`);
if (fs.existsSync(wfile)) {
  const norm = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, "");
  const wh = JSON.parse(fs.readFileSync(wfile, "utf8")).chunks.map((c) => ({ w: norm(c.text), s: c.timestamp[0], e: c.timestamp[1] }));
  let j = 0;
  for (const r of rows) {
    for (let k = j; k < Math.min(j + 4, wh.length); k++)
      if (wh[k].w === norm(r.word)) {
        r.whStart = wh[k].s, r.whEnd = wh[k].e, j = k + 1;
        break;
      }
  }
  const matched = rows.filter((r) => r.whStart != null);
  const mae = (f) => matched.reduce((a, r) => a + Math.abs(f(r) - r.whStart), 0) / matched.length;
  const within = (f, lim) => matched.filter((r) => Math.abs(f(r) - r.whStart) <= lim).length / matched.length;
  console.log(`Whisper matched ${matched.length}/${rows.length} words`);
  console.log(`start-time MAE vs Whisper: durations ${(mae((r) => r.start) * 1000).toFixed(0)} ms, char-estimate ${(mae((r) => r.estStart) * 1000).toFixed(0)} ms`);
  console.log(`within 100 ms: durations ${(within((r) => r.start, 0.1) * 100).toFixed(0)}%, estimate ${(within((r) => r.estStart, 0.1) * 100).toFixed(0)}%;  within 250 ms: durations ${(within((r) => r.start, 0.25) * 100).toFixed(0)}%, estimate ${(within((r) => r.estStart, 0.25) * 100).toFixed(0)}%`);
}

console.log("frames*600 vs samples:", frameCheck.map((f) => `${f.framesTimesHop}/${f.samples}`).join(" "));
const f = (x) => (x == null ? "" : x.toFixed(2));
console.log("| # | word | phonemes | start | end | Whisper start | char-estimate start |");
console.log("|---|---|---|---|---|---|---|");
rows.forEach((r, i) => console.log(`| ${i} | ${r.word} | ${r.phonemes}${r.merged ? " (merged)" : ""} | ${f(r.start)} | ${f(r.end)} | ${f(r.whStart)} | ${f(r.estStart)} |`));
fs.writeFileSync(path.join(OUT, `${tag}.words.json`), JSON.stringify(rows, null, 1));
