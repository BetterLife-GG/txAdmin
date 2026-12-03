import { atom, useAtom, useAtomValue, useSetAtom } from 'jotai';
import type { ServerSummaryType } from '@shared/multiServerTypes';
import type { ReactAuthDataType } from '@shared/authApiTypes';
import { useCsrfToken, useSetAuthData } from './auth';

const STORAGE_KEY = 'txa:activeServerSlug';

export const extractServerSlugFromPath = (pathname: string): string | null => {
    const match = /^\/s\/([a-z0-9][a-z0-9_-]{0,31})(?:\/|$)/i.exec(pathname);
    return match ? match[1].toLowerCase() : null;
};

export const resolveInitialServerSlug = (serversList: ServerSummaryType[] = window.txConsts.servers ?? []): string => {
    const validSlugs = new Set(serversList.map((s) => s.slug));
    const fromPath = extractServerSlugFromPath(window.location.pathname);
    if (fromPath && (validSlugs.size === 0 || validSlugs.has(fromPath))) {
        return fromPath;
    }
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored && (validSlugs.size === 0 || validSlugs.has(stored))) {
            return stored;
        }
    } catch {}
    if (window.txConsts.activeServerSlug && (validSlugs.size === 0 || validSlugs.has(window.txConsts.activeServerSlug))) {
        return window.txConsts.activeServerSlug;
    }
    return serversList[0]?.slug ?? 'default';
};

// Module-level pointer so fetch/socket helpers can synchronously read the current server slug
let currentServerSlugRef: string = resolveInitialServerSlug();

export const getActiveServerSlug = (): string => {
    const fromPath = extractServerSlugFromPath(window.location.pathname);
    if (fromPath) {
        currentServerSlugRef = fromPath;
    }
    return currentServerSlugRef;
};

export const persistActiveServerSlug = (slug: string) => {
    currentServerSlugRef = slug;
    try {
        localStorage.setItem(STORAGE_KEY, slug);
    } catch {}
};

export const GLOBAL_PANEL_ROUTES = ['/servers', '/admins', '/global-settings'] as const;

export const isGlobalPanelRoute = (pathname: string): boolean => {
    return GLOBAL_PANEL_ROUTES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
};

export const getServerSubRoute = (pathname: string): string => {
    const match = /^\/s\/[a-z0-9][a-z0-9_-]{0,31}(\/.*)?$/i.exec(pathname);
    if (match) {
        return match[1] || '/';
    }
    if (isGlobalPanelRoute(pathname)) {
        return '/';
    }
    return pathname || '/';
};

// Atoms
export const serversListAtom = atom<ServerSummaryType[]>(window.txConsts.servers ?? []);
export const activeServerSlugAtom = atom<string>(currentServerSlugRef);
export const activeServerSummaryAtom = atom((get) => {
    const list = get(serversListAtom);
    const slug = get(activeServerSlugAtom);
    return list.find((s) => s.slug === slug) ?? list[0];
});

export const useServersList = () => useAtomValue(serversListAtom);
export const useSetServersList = () => useSetAtom(serversListAtom);
export const useActiveServerSlug = () => useAtom(activeServerSlugAtom);
export const useActiveServerSummary = () => useAtomValue(activeServerSummaryAtom);

/**
 * Switches active server, updates permissions from /auth/self for that server, and updates URL slug
 */
export const useSwitchServer = () => {
    const [activeSlug, setActiveSlug] = useAtom(activeServerSlugAtom);
    const setAuthData = useSetAuthData();
    const csrfToken = useCsrfToken();

    return async (targetSlug: string, opts?: { subRoute?: string }) => {
        if (!targetSlug) return;
        const normalized = targetSlug.toLowerCase();
        const nextSubRoute = opts?.subRoute ?? getServerSubRoute(window.location.pathname);
        const nextUrl = `/s/${normalized}${nextSubRoute.startsWith('/') ? nextSubRoute : '/' + nextSubRoute}`;

        persistActiveServerSlug(normalized);
        setActiveSlug(normalized);

        if (window.txConsts.isWebInterface && csrfToken) {
            try {
                const resp = await fetch('/auth/self', {
                    method: 'GET',
                    headers: {
                        'Accept': 'application/json',
                        'X-TxAdmin-CsrfToken': csrfToken,
                        'X-TxAdmin-Server': normalized,
                    },
                });
                const data = await resp.json() as ReactAuthDataType & { logout?: boolean };
                if (data && !data.logout && data.name) {
                    setAuthData(data);
                }
            } catch {}
        }

        if (normalized !== activeSlug || window.location.pathname !== nextUrl) {
            window.history.pushState(null, '', nextUrl);
            window.dispatchEvent(new PopStateEvent('popstate'));
        }
    };
};
