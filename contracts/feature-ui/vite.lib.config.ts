// feature-ui built to be published (0196, step 11): its modules in dist/, Vue left out (the page has it; a component never carries feature-ui, which the page shares too: its import map). Declarations:
// dev/scripts/contract-types.mjs, after.
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    copyPublicDir: false,
    lib: {
      entry: { index: 'src/index.ts', FileIcon: 'src/FileIcon.vue', FieldInput: 'src/FieldInput.vue', DocIcon: 'src/DocIcon.vue', ErrorBanner: 'src/ErrorBanner.vue', HelpTip: 'src/HelpTip.vue', FeatureMount: 'src/FeatureMount.vue', icons: 'src/icons.ts', 'header-form': 'src/header-form/index.ts' },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
      cssFileName: 'style',
    },
    rollupOptions: {
      // A document's icon read as the host reads it (0413): the kernel's module, carried, as the kernel is not published.
      external: (id) => id === 'vue' || (id.startsWith('@kuraa-writer/') && id !== '@kuraa-writer/kernel/icons'),
    },
  },
});
