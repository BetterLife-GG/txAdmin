export enum LogoutReasonHash {
  NONE = '',
  LOGOUT = '#logout',
  EXPIRED = '#expired',
  UPDATED = '#updated',
  MASTER_ALREADY_SET = '#master_already_set',
  SHUTDOWN = '#shutdown',
}

export function isValidRedirectPath(location: unknown): location is string {
  if (typeof location !== 'string' || !location) return false;
  const url = new URL(location, window.location.href);
  return location.startsWith('/') && !location.startsWith('//') && url.hostname === window.location.hostname;
}

export function redirectToLogin(reasonHash: LogoutReasonHash = LogoutReasonHash.NONE) {
  const currLocation = window.location.pathname + window.location.search + window.location.hash;
  const newLocation = currLocation === '/' || currLocation.startsWith('/login')
    ? `/login${reasonHash}`
    : `/login?r=${encodeURIComponent(currLocation)}${reasonHash}`;
  window.history.replaceState(null, '', newLocation);
}

export function openExternalLink(url: string) {
  if (!url) return;
  if (window.invokeNative) {
    window.invokeNative('openUrl', url);
  } else {
    window.open(url, '_blank');
  }
}

export function setUrlSearchParam(paramName: string, value: string | undefined) {
  const pageUrl = new URL(window.location.toString());
  if (value) {
    pageUrl.searchParams.set(paramName, value);
  } else {
    pageUrl.searchParams.delete(paramName);
  }
  window.history.replaceState({}, '', pageUrl);
}

export function getUrlSearchParam(paramName: string) {
  const pageUrl = new URL(window.location.toString());
  return pageUrl.searchParams.get(paramName);
}

export function extractServerSlugFromPath(pathname: string): string | null {
  const match = /^\/s\/([a-z0-9][a-z0-9_-]{0,31})(?:\/|$)/i.exec(pathname);
  return match ? match[1].toLowerCase() : null;
}

export const GLOBAL_PANEL_ROUTES = ['/servers', '/admins', '/global-settings'] as const;

export function isGlobalPanelRoute(pathname: string): boolean {
  return GLOBAL_PANEL_ROUTES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
}

export function getServerSubRoute(pathname: string): string {
  const match = /^\/s\/[a-z0-9][a-z0-9_-]{0,31}(\/.*)?$/i.exec(pathname);
  if (match) {
    return match[1] || '/';
  }
  if (isGlobalPanelRoute(pathname)) {
    return '/';
  }
  return pathname || '/';
}
