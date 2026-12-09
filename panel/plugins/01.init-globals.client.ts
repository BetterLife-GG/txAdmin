import consts from '@shared/consts';

export default defineNuxtPlugin(() => {
  if (typeof window === 'undefined') return;

  if (!window.txConsts) {
    window.txConsts = {
      fxsVersion: '0',
      fxsOutdated: undefined,
      txaVersion: '0.0.0',
      txaOutdated: undefined,
      serverTimezone: 'UTC',
      isWindows: true,
      isWebInterface: true,
      showAdvanced: false,
      hasMasterAccount: true,
      defaultTheme: 'dark',
      customThemes: [],
      providerLogo: undefined,
      providerName: undefined,
      hostConfigSource: 'unknown',
      isDiscordAuthEnabled: false,
      activeServerSlug: 'default',
      servers: [],
      server: { name: 'BetterLife', game: 'fivem', icon: undefined },
      preAuth: false,
    };
  }

  window.txIsMobile = window.innerWidth < 768;
  window.txBrowserLocale = navigator.languages?.length ? [...navigator.languages] : navigator.language || 'en-US';
  window.txBrowserHour12 = new Intl.DateTimeFormat(window.txBrowserLocale, { hour: 'numeric' }).resolvedOptions().hour12 ?? false;

  // Apply initial theme class
  const root = document.documentElement;
  const cookieMatch = new RegExp(`(?:^|;\\s*)${consts.cookies.theme}=([^;]+)`).exec(document.cookie);
  const initialTheme = cookieMatch?.[1] === 'light' ? 'light' : (root.classList.contains('light') ? 'light' : 'dark');
  root.classList.remove('dark', 'light');
  root.classList.add(initialTheme);
});
