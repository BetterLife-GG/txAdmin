import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  ssr: false,
  devtools: { enabled: false },
  pages: false,
  compatibilityDate: '2024-11-01',

  app: {
    baseURL: '/',
    buildAssetsDir: '/assets/',
    head: {
      title: 'BetterLife',
      htmlAttrs: {
        lang: 'en',
        translate: 'no',
      },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#0c101b' },
        { name: 'robots', content: 'noindex, nofollow' },
      ],
      link: [
        { id: 'favicon', rel: 'icon', type: 'image/svg+xml', href: './favicon_default.svg' },
        { rel: 'manifest', href: './manifest.json' },
      ],
    },
  },

  modules: ['@nuxtjs/tailwindcss'],

  tailwindcss: {
    cssPath: '~/assets/css/main.scss',
    configPath: '~/tailwind.config.ts',
  },

  alias: {
    '@shared': fileURLToPath(new URL('../shared', import.meta.url)),
    '@core': fileURLToPath(new URL('../core', import.meta.url)),
    '@locale': fileURLToPath(new URL('../locale', import.meta.url)),
  },

  vite: {
    resolve: {
      alias: {
        '@shared': fileURLToPath(new URL('../shared', import.meta.url)),
        '@core': fileURLToPath(new URL('../core', import.meta.url)),
        '@locale': fileURLToPath(new URL('../locale', import.meta.url)),
      },
    },
    build: {
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          hashCharacters: 'base36',
          entryFileNames: 'assets/[name]-[hash].v800.js',
          chunkFileNames: 'assets/[name]-[hash].v800.js',
          assetFileNames: 'assets/[name]-[hash].v800.[ext]',
          manualChunks(id) {
            if (id.includes('node_modules/lucide-vue-next')) return 'vendor-icons';
            if (id.includes('node_modules/d3-')) return 'vendor-charts';
            if (id.includes('node_modules/socket.io-client') || id.includes('node_modules/engine.io-client')) return 'vendor-socket';
          },
        },
      },
    },
  },

  nitro: {
    output: {
      publicDir: fileURLToPath(new URL('../dist/panel', import.meta.url)),
    },
    prerender: {
      crawlLinks: false,
      routes: ['/'],
    },
  },
});
