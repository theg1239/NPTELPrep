import { readGuides } from './scripts/guides';
import { iconsAddress } from './scripts/icons';
import { cloudflare } from '@cloudflare/vite-plugin';
import vinext from 'vinext';
import { defineConfig } from 'vite';

export default defineConfig({
  define: {
    __GUIDES__: JSON.stringify(readGuides()),
    __ICONS__: JSON.stringify(iconsAddress()),
    __WORKER_BUILD_ID__: JSON.stringify(crypto.randomUUID()),
    'process.env.NEXT_PUBLIC_REQUIRE_AUTH_FOR_REPORTING': JSON.stringify(
      process.env['REQUIRE_AUTH_FOR_REPORTING'] ?? 'false'
    ),
  },
  plugins: [vinext(), cloudflare({ viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] } })],
});
