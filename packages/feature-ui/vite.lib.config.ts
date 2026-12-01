// feature-ui built to be published (0196, step 11): its three modules in dist/, Vue and pdf.js left out (the page has
// them; a component never carries feature-ui, which the page shares too: its import map). Declarations:
// scripts/contract-types.mjs, after.
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    copyPublicDir: false,
    lib: {
      entry: { index: 'src/index.ts', FileIcon: 'src/FileIcon.vue', PdfView: 'src/PdfView.vue' },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
      cssFileName: 'style',
    },
    rollupOptions: {
      // pdf.js's worker, by address (`?url`), as the page's own build gives it.
      external: (id) => id === 'vue' || id.startsWith('pdfjs-dist') || id.startsWith('@kuraa/'),
    },
  },
});
