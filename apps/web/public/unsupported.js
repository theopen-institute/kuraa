// A browser too old for Kuraa's page says so (0845), in place of a page that never starts: on Safari before 16.4 the
// page's code does not even parse (a regular expression's lookbehind, a class's static block), so nothing is drawn, and
// the desktop app's window went on showing "Opening your workspaces…" for good (seen on macOS 12.0.1, Safari 15.1).
//
// A classic script, run before the page's module, in JavaScript old browsers take (no let, no arrows: Safari 11.1's), and
// in English: the app's languages are in the code that cannot run. What it tests stands for what the page needs:
// lookbehind (Safari 16.4, Chrome 62, Firefox 78) and structuredClone (Chrome 98, Firefox 94, Safari 15.4), so a
// browser that passes both also has the static blocks (Chrome 94, Firefox 93, Safari 16.4) the build keeps.
/* global window, document */
(function () {
  var lookbehind;
  try {
    lookbehind = new RegExp('(?<=a)b').test('ab');
  } catch {
    lookbehind = false;
  }
  if (lookbehind && typeof window.structuredClone === 'function') return;

  // The desktop app's window: its bridge (apps/tauri/src/bridge.ts, built for Safari 15, so it runs here) has already
  // taken the connection out of the address's fragment and made window.kuraa; the fragment is checked too, should the
  // bridge not have run. There the engine is the system's, updated with it, not a browser to change; and the app opens
  // your workspaces in another browser on this computer instead, one with an engine of its own (0848).
  var app = !!window.kuraa || String(window.location.hash).indexOf('kuraa-config=') >= 0;
  var elsewhere = app && typeof window.kuraaOpenInBrowser === 'function' ? window.kuraaOpenInBrowser : null;
  var title = app ? 'Kuraa needs a newer version of this system' : 'This browser is too old for Kuraa';
  var lines = app
    ? [
        'Kuraa shows its pages with the system’s own web engine, and this one is too old for them: it needs the engine of Safari 16.4 or later.',
        'On a Mac, install the latest macOS update in Software Update (Safari is updated with it), then open Kuraa again. Your files are safe.',
      ]
    : [
        'Kuraa needs Safari 16.4 or later, or a recent Chrome, Edge or Firefox.',
        'Update this browser (on a Mac or an iPhone, Safari is updated with the system), or open this page in another.',
      ];

  var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  var body = document.body;
  body.style.cssText = 'margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font:15px/1.5 -apple-system,system-ui,sans-serif;' +
    (dark ? 'background:#171716;color:#e8e6e1;' : 'background:#fbfaf8;color:#1d1c1a;');
  var main = document.createElement('main');
  main.id = 'unsupported';
  main.setAttribute('role', 'alert');
  main.style.cssText = 'max-width:32em;padding:0 20px;text-align:center;';
  var h = document.createElement('h1');
  h.style.cssText = 'font-size:20px;margin:0 0 10px;';
  h.appendChild(document.createTextNode(title));
  main.appendChild(h);
  for (var i = 0; i < lines.length; i++) {
    var p = document.createElement('p');
    p.style.cssText = 'margin:0 0 8px;' + (dark ? 'color:#a5a198;' : 'color:#635f58;');
    p.appendChild(document.createTextNode(lines[i]));
    main.appendChild(p);
  }
  if (elsewhere) {
    var or = document.createElement('p');
    or.style.cssText = 'margin:18px 0 10px;' + (dark ? 'color:#a5a198;' : 'color:#635f58;');
    or.appendChild(document.createTextNode('Or use Kuraa in another browser on this computer, such as Chrome or Firefox, while this app stays open:'));
    main.appendChild(or);
    var button = document.createElement('button');
    button.type = 'button';
    button.id = 'unsupported-open-in-browser';
    button.style.cssText = 'font:inherit;font-weight:600;padding:7px 16px;border-radius:7px;border:0;cursor:pointer;' +
      (dark ? 'background:#e8e6e1;color:#171716;' : 'background:#1d1c1a;color:#fbfaf8;');
    button.appendChild(document.createTextNode('Open Kuraa in Your Browser'));
    var said = document.createElement('p');
    said.setAttribute('aria-live', 'polite');
    said.style.cssText = 'margin:10px 0 0;min-height:1.5em;' + (dark ? 'color:#a5a198;' : 'color:#635f58;');
    var say = function (text) {
      said.textContent = text;
    };
    button.addEventListener('click', function () {
      button.disabled = true;
      say('Opening…');
      elsewhere().then(
        function () {
          button.disabled = false;
          say('Kuraa is open in your browser. Keep this app open while you use it there: it looks after your workspaces.');
        },
        function (e) {
          button.disabled = false;
          say(String(e) === 'no-other-browser'
            ? 'There is no browser here but Safari, whose engine is this one. Install Chrome or Firefox, then try again.'
            : 'Kuraa could not be opened in a browser: ' + String(e && e.message ? e.message : e));
        }
      );
    });
    main.appendChild(button);
    main.appendChild(said);
  }
  body.appendChild(main);
  // The page's own code, should it start after all, finds no root to mount in, rather than drawing over the message.
  var root = document.getElementById('root');
  if (root) root.parentNode.removeChild(root);
})();
