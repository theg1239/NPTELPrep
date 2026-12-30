import { readGuides } from './scripts/guides';
import { iconsAddress } from './scripts/icons';
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  define: { __GUIDES__: JSON.stringify(readGuides()), __ICONS__: JSON.stringify(iconsAddress()) },
  plugins: [
    {
      name: 'workerd-wasm',
      enforce: 'pre',
      load(id) {
        if (id.endsWith('.wasm?module')) {
          return `import { readFileSync } from 'node:fs'; export default new WebAssembly.Module(readFileSync(${JSON.stringify(id.split('?')[0])}));`;
        }
      },
    },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
});
