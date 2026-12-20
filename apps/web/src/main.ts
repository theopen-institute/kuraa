// The web shell: the client with Kuraa's own components' page halves (0841: made from their manifests): the formats'
// (editor and view modules, 0428 §1, the same formats the host loads), the other features', and the block renderers
// (Mermaid: 0242; DAGitty: 0475, its library downloaded when first asked for), passed in as the rest are.
// First of all: what Safari before 17.4 lacks, filled in before any library loads (0845).
import './polyfills.js';
// Then: whose storage in this browser the app and its components use (0173), before any of them loads.
import { personHere } from './scope.js';
// Then the person's language (0269), before anything reads a word: the app's, and every component's.
import '@kuraa-writer/client/language-start';
import '@kuraa-writer/client/style.css';
import { mountApp, type Page } from '@kuraa-writer/client';
import { standardBlocks, standardFeatureClients, standardFormatManifests, standardManifests, standardPages, standardTypes } from '@kuraa-writer/own-components/page';
import { resolveShell } from './shell.js';

const features: Record<string, Page> = { ...standardFeatureClients };
// The browser tests' build (vite build --mode e2e) has the example feature too, whose host half
// their host loads (dev/tests/e2e/serve.ts); in any other build this is not there at all.
if (import.meta.env.MODE === 'e2e') Object.assign(features, (await import('@kuraa-writer/feature-example/client')).clients);

// Awaited: a link naming a server this browser does not know asks first (M4, 0613).
const { shell, overrides, defaults: given } = await resolveShell();
// Someone added to a device several people use (0402), or the device signed out: no name taken from the computer (its
// git identity, a link's): the welcome asks who it is, and offers those kept here.
const defaults = personHere() ? {} : given;
// The page's code read and run, the first step of its start that it times itself (0966).
performance.mark('kuraa:start:scripts');
// Their manifests with them (0403), for the parts started before the host has said (the editor's: 0423 step 4); and the
// formats', whose own points the page gathers the contributions to (0906).
mountApp(document.getElementById('root')!, { types: standardTypes, formats: standardPages, features, manifests: [...standardManifests, ...standardFormatManifests], blocks: standardBlocks, shell, overrides, defaults });
