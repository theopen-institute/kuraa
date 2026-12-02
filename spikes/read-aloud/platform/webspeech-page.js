// Runs in a page (Playwright's WebKit, or the WKWebView host in wkwebview.swift).
// Resolves to a JSON report: voices, then boundary events for a few texts.
// The texts are the same as live.swift's, so the two can be compared.
async function webSpeechProbe(opts) {
  const report = { userAgent: navigator.userAgent, hasSpeechSynthesis: 'speechSynthesis' in window, runs: [] };
  if (!report.hasSpeechSynthesis) return report;
  const synth = window.speechSynthesis;
  let voices = synth.getVoices();
  if (voices.length === 0) {
    await new Promise((r) => { synth.addEventListener('voiceschanged', r, { once: true }); setTimeout(r, 3000); });
    voices = synth.getVoices();
  }
  report.voiceCount = voices.length;
  report.voiceLangs = [...new Set(voices.map((v) => v.lang))].length;
  report.voices = voices.map((v) => `${v.lang} ${v.name} ${v.voiceURI}${v.default ? ' (default)' : ''}${v.localService ? '' : ' (remote)'}`);
  const texts = opts.texts;
  for (const { voiceURI, lang, text } of texts) {
    const u = new SpeechSynthesisUtterance(text);
    const voice = voices.find((v) => v.voiceURI === voiceURI);
    if (voice) u.voice = voice;
    u.lang = lang;
    u.volume = opts.volume;
    const events = [];
    const t0 = performance.now();
    const at = () => Math.round(performance.now() - t0);
    await new Promise((resolve) => {
      u.onstart = () => events.push({ t: at(), type: 'start' });
      u.onboundary = (e) => events.push({ t: at(), type: 'boundary', name: e.name, charIndex: e.charIndex, charLength: e.charLength, elapsedTime: Math.round(e.elapsedTime), word: text.substr(e.charIndex, e.charLength || 0) });
      u.onmark = (e) => events.push({ t: at(), type: 'mark', name: e.name });
      u.onend = () => { events.push({ t: at(), type: 'end' }); resolve(); };
      u.onerror = (e) => { events.push({ t: at(), type: 'error', error: e.error }); resolve(); };
      synth.speak(u);
      setTimeout(() => { events.push({ t: at(), type: 'timeout' }); synth.cancel(); resolve(); }, 60000);
    });
    report.runs.push({ voiceURI, voiceFound: !!voice, text, events });
  }
  return report;
}
