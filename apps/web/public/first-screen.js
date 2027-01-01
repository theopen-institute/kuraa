// (And its words, in the language chosen there, 1155: core/client's firstWords.ts keeps them; put in by the style, as
// nothing of the page is there yet.)
// The first screen, "Starting Kuraa…" (0982), in the person's own colours (1134): the light or dark they chose, or the
// system's, and their theme's, as the page last painted them (core/client's theme.ts keeps them under this key). Run
// before anything is drawn, so a classic script, in JavaScript old browsers take; nothing kept, or nothing readable
// (a private window, a server's page, whose keys are each person's own), and it stays in Kuraa's colours for the system's.
/* global window, document, localStorage */
(function () {
  try {
    var words = localStorage.getItem('kuraa:first-words');
    if (words) document.documentElement.style.setProperty('--starting-words', JSON.stringify(words));
    var kept = JSON.parse(localStorage.getItem('kuraa:first-screen') || 'null');
    if (!kept) return;
    var dark = kept.scheme === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : kept.scheme === 'dark';
    var colours = dark ? kept.dark : kept.light;
    document.documentElement.style.setProperty('--starting-bg', colours[0]);
    document.documentElement.style.setProperty('--starting-text', colours[1]);
  } catch {
    // Kuraa's own colours.
  }
})();
