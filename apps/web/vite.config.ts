import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { sharedModules } from './shared-modules.js';

// Set by `pnpm dev`: the dev host, put behind this server so page and host share an origin.
const devHost = process.env.KURAA_DEV_HOST;

export default defineConfig({
  // What the page shares with components' client halves, in a build (0196, step 6): shared-modules.ts.
  plugins: [vue(), sharedModules()],
  // Whether the page carries Mermaid (0491): only the iPhone app's (apps/ios/build.mjs), which may download no code;
  // every other page leaves it out, the host downloading it when the person asks (blocks-mermaid).
  define: { __KURAA_CARRY_MERMAID__: JSON.stringify(process.env.KURAA_CARRY_MERMAID === '1') },
  // Relative asset paths, so the same build loads from a host, a static server or a file:// URL (desktop).
  base: './',
  // Three pages: the app, signing in to a server (auth.html, 0170), which the server serves before anyone is signed in,
  // and the render page (render.html, 0300), which an iPhone's app opens hidden to run renders' programs.
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 2000, rollupOptions: { input: { main: 'index.html', auth: 'auth.html', render: 'render.html' } } },
  // The render page's worker, a module, named render-worker-… (the hub serves it with the page's policy: RENDER_PAGE_CSP).
  worker: { format: 'es' },
  server: {
    port: 5173,
    // The server is a hub: its list of workspaces, and each workspace (HTTP and its rooms' WebSockets).
    proxy: devHost
      ? {
          '/hub': { target: devHost, ws: true },
          '/w': { target: devHost, ws: true },
        }
      : undefined,
  },
});
