// feature-ui built to be published (0196, step 11): its modules in dist/, Vue left out (the page has it; a component never carries feature-ui, which the page shares too: its import map). Declarations:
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
      entry: { index: 'src/index.ts', FileIcon: 'src/FileIcon.vue', FieldInput: 'src/FieldInput.vue' },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
      cssFileName: 'style',
    },
    rollupOptions: {
      external: (id) => id === 'vue' || id.startsWith('@kuraa/'),
    },
  },
});
