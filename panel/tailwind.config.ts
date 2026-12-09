import type { Config } from 'tailwindcss';

export default <Partial<Config>>{
  darkMode: 'class',
  content: [
    './app.vue',
    './components/**/*.{vue,js,ts}',
    './layouts/**/*.vue',
    './pages/**/*.vue',
    './composables/**/*.{js,ts}',
    './plugins/**/*.{js,ts}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        navy: {
          900: '#0c101b',
          800: '#161c2e',
          700: '#161c2e',
        },
        blue: {
          glow: 'rgb(44 155 255 / <alpha-value>)',
          accent: '#4F46E5',
          ice: '#E2E8F0',
        },
        bl: {
          void: '#0c101b',
          surface: '#161c2e',
          panel: '#1e263d',
          elevated: '#161c2e',
          border: 'rgba(255, 255, 255, 0.08)',
          cyan: '#2C9BFF',
          blue: '#2C9BFF',
          pink: '#F472B6',
        },
      },
      screens: {
        xs: '470px',
        '3xl': '1760px',
      },
    },
  },
  plugins: [],
};
