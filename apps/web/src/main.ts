// The web shell: the client with the standard formats (the same ones the host
// loads), their page halves (editor and view modules, 0428 §1), the standard features' client halves,
// and Kuraa's own block renderers (Mermaid: 0242; DAGitty: 0475, its library downloaded when first asked for), passed
// in as the rest are.
// First: whose storage in this browser the app and its components use (0173), before any of them loads.
import { personHere } from './scope.js';
// Then the person's language (0269), before anything reads a word: the app's, and every component's.
import '@kuraa-writer/client/language-start';
import '@kuraa-writer/client/style.css';
import { mountApp, type Page } from '@kuraa-writer/client';
import { standardTypes } from '@kuraa-writer/formats';
import { standardPages } from '@kuraa-writer/formats/editor';
import { standardFeatureClients } from '@kuraa-writer/features/client';
import { standardManifests } from '@kuraa-writer/features/manifests';
import { mermaidRenderer } from '@kuraa-writer/blocks-mermaid';
import { dagittyRenderer } from '@kuraa-writer/blocks-dagitty';
import { resolveShell } from './shell.js';

const features: Record<string, Page> = { ...standardFeatureClients };
// The browser tests' build (vite build --mode e2e) has the example feature too, whose host half
// their host loads (tests/e2e/serve.ts); in any other build this is not there at all.
if (import.meta.env.MODE === 'e2e') Object.assign(features, (await import('@kuraa-writer/feature-example/client')).clients);

// Awaited: a link naming a server this browser does not know asks first (M4, 0613).
const { shell, overrides, defaults: given } = await resolveShell();
// Someone added to a device several people use (0402), or the device signed out: no name taken from the computer (its
// git identity, a link's): the welcome asks who it is, and offers those kept here.
const defaults = personHere() ? {} : given;
// Their manifests with them (0403), for the parts started before the host has said (the editor's: 0423 step 4).
mountApp(document.getElementById('root')!, { types: standardTypes, formats: standardPages, features, manifests: standardManifests, blocks: [{ renderer: mermaidRenderer, component: 'blocks-mermaid' }, { renderer: dagittyRenderer, component: 'blocks-dagitty' }], shell, overrides, defaults });
