# Running R chunks

Where the host runs code, each R chunk has **Run** in its header. ⇧⌘↩ runs the chunk; ⌘↩ runs
the current line or the selection. Output appears under the chunk for everyone with the document
open: text, messages, warnings, errors, data frames as tables, and plots at the chunk's
`fig.width` and `fig.height`. Each document has its own R session, so objects carry over between
runs; **Interrupt**, **Restart**, **Run all** and **Run out of date** are in the menu, which also says where code runs. Outputs are kept in the workspace's git folder (`kuraa/`, beside the workspace since [0700](../decisions/0700-a-workspaces-history-beside-its-folder.md)), never in the `.Rmd`.

**Files…** at an output's head (as you point at it) saves the workspace's files as they were when it ran, in a zip
([1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)).

**Up to date or not** ([0842](../decisions/0842-a-sessions-state-named-and-kept.md)). A chunk's output depends on the
chunks above it as much as on its own code. A dot before Run says how its output stands: filled when it is up to date
(made from the code above as it now reads, run in order), orange when it is not, hollow when the chunk has not run; its
tooltip says why. An output that is not up to date is dimmed and says why: "code changed since", "chunk 2 changed
since", "chunks above changed since" (one added, deleted or moved, or an option such as `eval` changed), or "ran out
of order" (its session held something else when it ran: one run after a later chunk, or one that failed).
Where only the chunk itself or ones below it ran in between, as when you change a plot and run it again, it says "run
again" instead and is not dimmed ([1111](../decisions/1111-ten-more-open-questions-answered-again.md)).
Options that only change how output is shown (`echo`, `fig.width`, …) change nothing. Where the session does not hold
what the chunks above make, the chunk offers **Rebuild above**; **Run out of date** in the menu runs every chunk from
the first one out of date to the last.

**Kept states.** After a chunk runs in full, R keeps the session as it is then, in a copy of its process that waits: a
**kept** mark beside the dot says so. A chunk run again after the chunk above it is kept starts from that copy, not on
top of what ran since, and Rebuild above and Run out of date start from the nearest kept chunk above: the libraries
loaded at the top are not loaded again when the data below them changes. Copies share memory with the session until
either changes it, so in time each costs about what R held when it was kept; they are kept within a quarter of the
session's memory, ten at most, letting go of the quickest to make again first. They last as long as the session:
Restart, an hour without runs, or restarting the host lets them go. Connections to databases and libraries that run
threads of their own may not survive being copied: a workspace that meets that turns keeping off with
`{ "r": { "keep": false } }` in `.kuraa/run.json`. R on Windows keeps nothing.

Every code block, a chunk or not, has **Copy** at the right of its header. A click on the header (not on its
language) selects the whole block: Delete or Backspace then takes it away, and typing puts what is typed in its place
(Undo brings it back). Backspace in an empty block takes it away too. A block drawn (a Mermaid
diagram) shows its header once it is clicked.

A plain code block's header says when its kind is likely not what was meant
([decision 0510](../decisions/0510-a-blocks-kind-cued.md)), to whoever may change the document. In R Markdown, a block
written ```` ```r ```` shows R and runs nothing: where R runs, its header says **Shown, not run**, with **Make it a chunk**,
which makes it ```` ```{r} ```` (one step for Undo). A block with more after its language (```` ```r {.numberLines} ````) was
written to be shown, and is left without the cue. A language nothing knows, a letter or two from one something does
(```` ```mermiad ````, ```` ```pyhton ````), offers **Did you mean mermaid?**, which puts it right. Words for plain text
(`text`, `output`, `none`) are known. Plain blocks of any language stay as they are written: they show code, and
Markdown from elsewhere is full of them.

A `mermaid` block is drawn as its diagram by Mermaid. Most people never draw one, so the desktop app and servers do not
carry Mermaid ([0492](../decisions/0492-smaller-downloads.md)): the first `mermaid` block offers to **Download** it
(28 MB from npm's registry, checked against the checksum Kuraa was built with, of which about 5 MB is kept once per computer and listed
on its page in Settings › Components). The iPhone app, which may download no code, carries
it, and draws Mermaid diagrams without asking.

A `dagitty` block is drawn as its causal diagram ([0475](../decisions/0475-a-dagitty-block-edited-from-its-drawing.md),
[0784](../decisions/0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md),
[0840](../decisions/0840-a-causal-diagrams-variables-as-circles-its-editor-kept-in-webkit.md)): each variable a circle
with its name in it, the exposure green, the outcome blue,
an unobserved variable dashed, and the arrows on a causal path green, those on a biasing path left open red. A click on
it opens it to be changed there, and each change is written into the block's text (DAGitty's own form of it, with each
variable's place):

- **Add a variable**: double-click empty space (or **＋ Variable**, or N) and type its name; Enter keeps it, Esc gives
  it up. A new, empty diagram offers **Start with an exposure and an outcome**.
- **Join two**: point at a variable to see its dots, and drag from a dot onto another variable. Dropped on empty space,
  it makes a new variable there, already joined, its name typed in place. Tab on a selected variable makes a new one it
  points to, Shift-Tab one pointing to it.
- **Change one**: click a variable, and its toolbar marks it as the exposure, the outcome, adjusted for, unobserved or
  selected on (E, O, A, U, S), renames it (Enter, or double-click) or deletes it (Delete). Click an arrow, and its toolbar
  makes it one way, both ways (a common cause left out, `<->`) or of no direction (`--`), flips it or deletes it; drag the dot at its middle to bend it. An
  arrow that would make a cycle in a DAG is refused, saying which.
- **Several at once**: Shift-click variables, or draw a box round them with Shift; they are then moved, marked and
  deleted together ([1137](../decisions/1137-ten-more-open-questions-windows-items-and-scrivener-folders.md)).
- **Move about**: drag a variable to move it (the arrow keys nudge it), drag empty space to move the whole drawing,
  pinch to zoom; **Fit** shows it all again, **Tidy layout** lays it out anew.
- **Analysis**, beside or below the drawing, says what DAGitty works out as you draw: what to adjust for to estimate the
  exposure's effect on the outcome (**Mark as adjusted** marks it so), whether a biasing path is still open, what to
  adjust for to estimate its direct effect (not through what lies between), the instruments for it (with what each is
  conditional on, where so; for one exposure and one outcome), and what the diagram says should hold in data.

⌘Z undoes there as in the text; **Code** at the block's header changes it as text instead, **Drawing** goes back, and Esc
leaves it (the first Esc lets go of what is selected).
DAGitty is GPL, so Kuraa does not carry it: the first `dagitty` block offers to **Download** it (200 KB, from
DAGitty's own repository, checked, kept once per computer and listed on its page in Settings › Components). Where nothing can be downloaded (a phone), the block shows its text and says why.

In a shared workspace, outputs reach the other devices too: each device publishes its latest
outputs on a git ref of its own (`refs/kuraa/data/code/<device>`, the code component's shelf of the device's data, not a branch, never merged, pushed
to backups or to a personal backup), and the others fetch it. Devices connected with the document
open are also sent each run as it happens, so it shows there within moments, and a run under way
on another device shows where ("Running on ada-laptop… 3 s"). A run this device asked another to do (a server, or a
computer that runs code for it: [decision 0368](../decisions/0368-work-sent-to-a-device-that-can-do-it.md); only one whose
person can read the document, [0073](../decisions/0073-encrypted-spaces.md); a line or a selection run there is
whole lines of a chunk unless its person may change the document,
[0973](../decisions/0973-the-rest-of-the-audit-closed.md)) shows **Stop**, as one
run here does, queued or under way, and still after the page is loaded again; once the app has started again, it no
longer can be stopped from here. An output from
another device says where it ran and whose device that is ("Ada · on ada-laptop · 14:02": the person as the workspace
knows the device, not as the output says); the newest output of a chunk is
shown, whichever device it came from, dimmed as usual if the code has changed since. Clearing an
output clears it on every device, where your person may change the document; otherwise only on yours
([decisions 0058](../decisions/0058-shared-outputs.md),
[0062](../decisions/0062-outputs-as-they-happen.md), [0319](../decisions/0319-device-data.md),
[0978](../decisions/0978-whose-device-on-a-shelf.md)). `KURAA_TIMINGS=1` logs how long each step takes.

Code runs through two kinds of component, which meet only through the contract in `@kuraa-writer/run-kit`
([decision 0019](../decisions/0019-engine-and-environment-components.md)): **engines** are
languages (R), and **environments** are where their processes run. The host itself knows neither;
the ones that ship are R and **Podman**: a container with no network, the workspace read-only and
`.git` hidden, nothing else of the computer visible. Files a document's readers may not read are not in
its container under any spelling of their names: each folder holding one is shown as a folder of its own,
of only what may be read, made again before each run, and read-only to code even where the workspace is
written ([decision 0137](../decisions/0137-before-a-public-release.md)). Install Podman once: `brew install podman`,
`podman machine init`, `podman machine start`. The first run builds an R image, which takes a few
minutes. On a Mac (and on Windows), a run started within a few seconds of the last one, after a file was saved
meanwhile, waits until about 5 seconds after that one ended: Podman's machine may not find the newly saved file
before then. Package installs run in containers too. A workspace may name another base image only if the host allows it (**Other base images**, under *R* in Settings › Running code; on a server, `kuraa server components engine-r images=<image>`; or `--option engine-r.images=<image>`); containers a host left behind (it crashed) are removed by the next host to start one on that computer.
The images the app builds from are pinned by digest, their tags kept to be read
(`docker.io/rocker/tidyverse:4.5@sha256:…`, and Ubuntu for TinyTeX's installer), and pak by version
and SHA-256, so what is published under a name later is not taken unseen; updating them is a step of
its own: `node dev/scripts/pin-images.mjs` says what the tags point to now and which pak CRAN has,
`--write` pins them to that (the pins are in each package's `pins.json`; [decision 0136](../decisions/0136-what-a-review-of-the-whole-application-found.md)).
R's images and `r.image` take a name with a digest or without, as given.

**Nothing in a document runs on the computer itself** ([decision 0018](../decisions/0018-untrusted-users.md)):
code runs only where the environment keeps it from your files and network. No environment
that runs code on the computer itself ships. One can be written, but a host uses an environment
that is not sandboxed only when started with `--allow-unsandboxed`.

What runs and which formats are on are the host's Settings (or its flags): with running code on, every engine on for
the device runs. A component that runs code may have options of its own (R's base images, Podman's program), set in
Settings › Running code or with `--option <component>.<option>=<value>`, which wins ([decision
1000](../decisions/1000-what-the-review-of-21-december-found.md) M1). Loading a component, turning off the sandbox and
naming the Podman program are flags only (`--component`, `--allow-unsandboxed`, `--option env-podman.podman=<path>`, or
`--podman <path>` until 0.39), as they choose code that runs with your rights. The desktop app takes `--engine`
(`--engine none` for none), `--env`, `--format`, `--feature`, `--component`, `--allow-unsandboxed` and `--option` too. Settings' **Host** section shows what is on, read-only, and its **You** section lets each person turn their own
editing behaviour on and off (markdown cues and footnote ordering, chunk fences), kept in their
browser. Settings › Components also shows the **tools** the host knows (TeX, as TinyTeX), each on its component's page, what
each downloads, and where installs are allowed offers **Download** and **Remove**: tools are kept once per computer in
the data folder and used only where code runs ([decision 0045](../decisions/0045-tools.md)). Every
format the host has is on; a file of one it lacks opens as a Text file, and a PDF on a host without
its format is not opened
([decision 0201](../decisions/0201-settings-the-hosts-the-workspaces-and-yours.md)). A workspace can say what it needs in
`.kuraa/run.json`, but cannot loosen what the host allows:

```json
{
  "r": { "packages": ["dplyr", "ggplot2"], "system": ["libxml2-dev"], "renv": true },
  "access": { "workspace": "read-write" }
}
```

Write access and the network are granted only where Settings (or `--allow-write`,
`--allow-network`) allow them. What `r.packages`, `r.system` and `r.renv` ask for is installed as
the image is built, with the network, so only where installs are allowed: elsewhere code does not
run for a workspace that asks, saying why. `renv.lock` is restored only from CRAN, Bioconductor and
GitHub, from the image's own repositories whatever the lockfile names.

**Packages.** The environment starts with the tidyverse. Install more with `install.packages()` in
a chunk, or **Packages…** in the menu (CRAN names, `name@version`, `bioc::name`, or
`owner/repo` from GitHub). Installs run apart from your data, with the network; your code keeps
running without it. Each workspace records its packages in `.kuraa/r-packages.json` (committed),
so collaborators and other machines get the same ones; each package version is stored once per
computer. Installs are allowed unless Settings (or `--no-allow-installs`) turn them off
([decision 0014](../decisions/0014-packages.md)). A language, a place code runs or a tool is a feature's, a device's,
contributed to the core's point for it (`contribute(ENGINES, …)`, `ENVIRONMENTS`, `TOOLS`, `RENDERERS` from
`@kuraa-writer/run-kit`; [decision 0427](../decisions/0427-run-kits-kinds-become-brokers-points.md) §6), in a package:
examples of [an engine](../../core/host/test/fixtures/echo-engine/),
[environments](../../core/host/test/fixtures/environments/) and [a tool](../../core/host/test/fixtures/tools/),
loaded with `--component <folder>`. R (`engine-r`), Podman (`env-podman`), Pandoc (`render-pandoc`) and TinyTeX
(`tool-tinytex`) are Kuraa's own: R, Pandoc and TinyTeX are on for the device until turned off, and Podman is off
until turned on, as it starts a machine and containers on the computer
([decision 0874](../decisions/0874-components-with-no-workspace-open-and-podman-off-until-wanted.md)); Settings ›
Components lists them in its Device tab, each on or off for this device (an environment not available is listed under
*Needs attention*), its page saying what it gives and how it stands (a tool with its Download or Remove). A hub that
keeps no settings of its own (a server's) has no switch: every one it was given is on there. Whether code
runs at all, and where, stays the host's: the switches in Settings › Running code, and `--engine` and `--env`. Where
they do not fit together (Podman switched off with R on, say, or two places to run with none chosen), code does not
run and the log says why, but the workspaces open as ever
([decision 0797](../decisions/0797-what-runs-code-never-keeps-a-workspace-shut.md)).

A component of any kind is a package (or a folder laid out as one) whose `package.json` says what it is in a `kuraa`
field, its manifest ([decision 0196](../decisions/0196-components-from-elsewhere.md), its shape
[0403](../decisions/0403-one-manifest-versioned-points.md)), read before any of its code runs: its id, its modules
(`host`, `page`), where its host half runs (`runtimes`: `node`, `bare` for phones; Node alone where unsaid), what it
brings by id (`brings`: `features`, `formats`, `blocks`, `devices`), and the points it requires (`requires`, each `major.minor`: `kuraa.host` for a
feature's host part, `kuraa.page` and each point it contributes to, such as `shell.surfaces`, for its page part, `kuraa.format`, `kuraa.run.engines`, …), uses and provides. The
host module's default export is a feature's host part (`defineHost` from `@kuraa-writer/host-kit`:
what it brings, and its parts, `workspace` for each workspace where it is on and `person` for its person), a format,
or a list of them: what `brings` says, all of it and nothing more. A feature's name for people, a sentence on what it does and whether a workspace has
it on until someone turns it off are its manifest's (`label`, `description`, `onByDefault`); a feature whose work is all
in the page has no host module, and is known by its manifest alone (0417). Where it is switched on is its `scope`:
`workspace` (the default), `person` (for you, in every workspace and with none open: a host part for the person
alone) or `device` (for the device it is on, in Settings › Components' Device tab: a host part only contributing to running
code's points), each refused, saying why, where its host module has more (0417 §10). A feature's host part may ask
the person for a key of theirs as a device does (`credentials`: each a name, what is entered, and a `check`): it is entered on the feature's page in
Settings › Components, kept with the person's other keys and never in a workspace, and its parts have it from
`ctx.credential(name)`, its page never. Its parts reach the network through `ctx.fetch`, only with `"network"` in the
manifest's `may` and only to the hosts it declares: its manifest's `hosts` and its credentials' (`*.example.org` for
any below one). The platform's own `fetch`, or a socket opened with Node's modules, the host cannot see in its own
process: `kuraa-component check` says where a component's code uses one without `"network"` (0417, the credentials
step). A component from elsewhere has ids with its
publisher's name (`acme.cloud`); Kuraa's own are single words. An example: [a feature in a package](../../core/host/test/fixtures/acme-cloud/).

```json
"kuraa": { "id": "acme.cloud", "label": "Cloud", "host": "./host.mjs", "brings": { "features": ["acme.cloud"] }, "requires": { "kuraa.host": "6.0" } }
```

A theme is a component with no code: a package whose manifest names only a `theme`, a JSON file of the app's
colours (light and dark, `#rgb` or `#rrggbb`), fonts (by name, Kuraa's own among them: `Kuraa Face Plex Mono`, `Kuraa
Face Literata` and the others of 0274, offered in the theme editor; the interface's, a document's text, its title and
headings, and its code; where a theme names none, the interface is in Inter, a document's text in Recursive (a quarter
monospaced, at weight 360), its title and headings in Literata and its code in Plex Mono, 0567; a theme naming a face
for the text and none for the title has its title in the text's), a
document's sizes (`doc-text`, `doc-leading`, `doc-measure`, its column in characters, 0274; `doc-paragraph`, the space
between its paragraphs, 0558; `doc-above` and `doc-below`, the room above its text and below it, in hundredths of the
window's height, 12 and 50 where a theme says none, [0648](../decisions/0648-the-room-around-the-text-a-themes.md)), the settings of a variable face's axes for each font (`axes`: a face's own, such as
Recursive's `CASL`, `CRSV` and `MONO`, and a document's weights, `wght`; Kuraa's faces include DM Mono, Recursive, Recursive
Mono and Drafting Mono, whose axes the theme editor offers as sliders, [0561](../decisions/0561-recursive-drafting-mono-and-a-faces-axes.md)) and fonts it brings beside it, WOFF2, TTF or OTF, for a document's text, title and code (`fontFiles`; one chosen for none
of them is kept with the theme, not loaded, 0556). It is checked to be
only that, and legible (its text at least 7:1 on the page, 0558), before it is offered; everyone using the host chooses
their own in Settings › You › Theme, beside **Kuraa Default** (Recursive, its titles in Literata) and the three that come with it, **Kuraa Sans** (Inter),
**Kuraa Serif** (Literata, its titles too) and **Kuraa Draft** (Plex Mono, a typewriter's page), where **Edit…** opens the theme editor (0212): on one of your own, that
theme; on any other, which can't be changed, a theme of your own based on it, kept once you change something. The editor
shows what the theme changes from the one it is based on, each value put back to that one's by **Reset** and all at once
by **Reset all**; **Based on** takes another, your changes kept and the rest from it. The base is kept beside the theme,
never in its file ([0566](../decisions/0566-a-theme-based-on-another.md)). **Add a theme from a file…** adds one saved as a file
(its JSON, or a .zip with its fonts); the editor saves it as such a file too, and removes it (**Remove this theme**). It saves
as each change is made; colours too hard to read are kept as a draft beside the theme, not in use until they can be read,
the theme keeping the colours it could read meanwhile, and **Edit…** goes on from the draft ([0559](../decisions/0559-a-theme-too-hard-to-read-kept-as-a-draft.md)). Where your settings follow you (the desktop app,
a computer of yours), your own themes, with their fonts, and the theme you chose follow you to your other computers
too ([0471](../decisions/0471-export-styles.md), step 5); light or dark stays each device's. Examples:
[Sepia](../../core/host/test/fixtures/acme-sepia/theme.json), and
[Fraktur](../../core/host/test/fixtures/acme-fraktur/theme.json), which brings a font.

```json
{ "label": "Sepia", "light": { "bg": "#f4ecd8", "text": "#3b2f1e" }, "fonts": { "serif": "Literata, Georgia, serif" } }
```

```json
{ "label": "Casual", "fonts": { "serif": "'Kuraa Face Recursive', sans-serif", "mono": "'Kuraa Face Recursive', monospace" },
  "axes": { "serif": { "CASL": 1, "MONO": 0, "wght": 380 }, "mono": { "MONO": 1 } } }
```

A style is CSS of the host's owner's: a package whose manifest names a `style` (a CSS file) and a `label`. It is
not checked, as nothing in CSS can be made safe: it can change anything on the page, hide the app's warnings and
send what is shown elsewhere. So only the owner adds one, Settings says so plainly, and it is shown only to those
who choose it in Settings › You. It may rely on the page's tokens (`var(--accent)`), not its class names. An
example: [Compact](../../core/host/test/fixtures/acme-compact).

```json
"kuraa": { "id": "acme.compact", "label": "Compact", "style": "./style.css" }
```

A language is a component with no code too ([decision 0269](../decisions/0269-languages-as-components.md)): a
package whose manifest names `languages`, JSON files each giving the app's words in one language, by component (`core`
for the app's own) and key, in ICU MessageFormat. A pack may give only some: the rest are shown in English. Each
translation is checked against the English (the same values, none dropped) and the English shown where it fails.
Everyone using the host chooses their language in Settings › You › Language, where anyone can also add a pack of their
own from a file. Kuraa's own English is such a component, built in: start a translation from a copy of
[its pack](../../components/language-en/en.json) (written from the code by `pnpm english`). An example:
[some French](../../core/host/test/fixtures/acme-french/fr.json).

```json
"kuraa": { "id": "acme.french", "label": "French", "languages": ["./fr.json"], "requires": { "kuraa.language": "1.0" } }
```

The repository is also served over git's HTTP protocol at `/w/<workspace>/git`, with the token as
the password (the host prints the command):

```sh
git clone http://kuraa:<token>@127.0.0.1:4321/w/notes/git notes
```

If the folder is not a git repository yet, add `--init` to make it one, committing what is
already there.
