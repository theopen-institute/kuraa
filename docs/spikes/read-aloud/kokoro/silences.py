# Plausibility of the derived word times against the WAV itself: speech energy inside words vs in the
# pauses the durations put between them, and where the WAV's own silences (>= 150 ms) fall.
#   python3 -I silences.py <out dir> <tag>
import json, sys, wave, struct, math

out, tag = sys.argv[1], sys.argv[2]
w = wave.open(f"{out}/{tag}.wav")
sr = w.getframerate()
pcm = struct.unpack(f"<{w.getnframes()}h", w.readframes(w.getnframes()))
words = json.load(open(f"{out}/{tag}.words.json"))
HOP = sr // 100  # 10 ms windows
rms = [math.sqrt(sum(x * x for x in pcm[i:i + HOP]) / HOP) / 32768 for i in range(0, len(pcm) - HOP, HOP)]
db = [20 * math.log10(max(r, 1e-6)) for r in rms]
TH = -45  # dBFS: below is silence

def mean_db(a, b):
    s = db[int(a * 100):max(int(b * 100), int(a * 100) + 1)]
    return sum(s) / len(s)

inside = [mean_db(x["start"], x["end"]) for x in words]
gaps = [(words[i]["end"], words[i + 1]["start"]) for i in range(len(words) - 1) if words[i + 1]["start"] - words[i]["end"] >= 0.1]
print(f"mean level inside words: {sum(inside) / len(inside):.1f} dBFS; in the {len(gaps)} gaps >= 100 ms: {sum(mean_db(a, b) for a, b in gaps) / len(gaps):.1f} dBFS")

# silences in the audio
sil, start = [], None
for i, d in enumerate(db + [0]):
    if d < TH and start is None: start = i
    elif d >= TH and start is not None:
        if i - start >= 15: sil.append((start / 100, i / 100))
        start = None
print(f"{len(sil)} silences >= 150 ms in the WAV (below {TH} dBFS):")
for a, b in sil:
    # which derived word boundary falls in it?
    before = [x for x in words if x["end"] <= b + 0.05]
    after = [x for x in words if x["start"] >= a - 0.05]
    prev = before[-1] if before else None
    nxt = after[0] if after else None
    ok = (prev is None or prev["end"] <= b + 0.03) and (nxt is None or nxt["start"] >= a - 0.03)
    print(f"  {a:6.2f}-{b:6.2f}  between {prev['word'] if prev else '^'!r} (ends {prev['end'] if prev else 0:.2f}) and {nxt['word'] if nxt else '$'!r} (starts {nxt['start'] if nxt else 0:.2f})  {'consistent' if ok else 'CHECK'}")
# How far off are the word edges at the audio's own pauses? Onset: next word's start minus the
# silence's end (should be ~0). Overshoot: previous word's end minus the silence's start.
on, over = [], []
for a, b in sil[1:-1]:
    prev = [x for x in words if x["start"] < a][-1]
    nxt = [x for x in words if x["start"] >= a - 0.05][0]
    on.append(nxt["start"] - b); over.append(prev["end"] - a)
print("onset error at pauses (next word start - silence end), ms:", sorted(round(x * 1000) for x in on))
print("overshoot at pauses (previous word end - silence start), ms:", sorted(round(x * 1000) for x in over))
