// The web shell: the client with the standard formats (the same ones the host
// loads), their editor and view modules, the standard features' client halves,
// and Kuraa's own block renderer (Mermaid: 0242, passed in as the rest are).
// First: whose storage in this browser the app and its components use (0173), before any of them loads.
import { personHere } from './scope.js';
// Then the person's language (0269), before anything reads a word: the app's, and every component's.
import '@kuraa-writer/client/language-start';
import '@kuraa-writer/client/style.css';
import { mountApp, type Page } from '@kuraa-writer/client';
import { standardTypes } from '@kuraa-writer/formats';
import { standardEditors, standardViews } from '@kuraa-writer/formats/editor';
import { standardFeatureClients } from '@kuraa-writer/features/client';
import { mermaidRenderer } from '@kuraa-writer/blocks-mermaid';
import { resolveShell } from './shell.js';

const features: Record<string, Page> = { ...standardFeatureClients };
// The browser tests' build (vite build --mode e2e) has the example feature too, whose host half
// their host loads (tests/e2e/serve.ts); in any other build this is not there at all.
if (import.meta.env.MODE === 'e2e') Object.assign(features, (await import('@kuraa-writer/feature-example/client')).clients);

const { shell, overrides, defaults: given } = resolveShell();
// Someone added to a device several people use (0402), or the device signed out: no name taken from the computer (its
// git identity, a link's): the welcome asks who it is, and offers those kept here.
const defaults = personHere() ? {} : given;
mountApp(document.getElementById('root')!, { types: standardTypes, editors: standardEditors, views: standardViews, features, blocks: [mermaidRenderer], shell, overrides, defaults });
