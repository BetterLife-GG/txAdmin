import { computed } from 'vue';
import consts from '@shared/consts';
import type { ReactAuthDataType } from '@shared/authApiTypes';
import type { ServerSummaryType } from '@shared/multiServerTypes';
import type {
  DashboardPleyerDropDataType,
  DashboardSvRuntimeDataType,
  GlobalStatusType,
  PlayerlistPlayerType,
} from '@shared/socketioTypes';
import type { PerfSnapType } from '../utils/chartingUtils';
import type { PlayerModalRefType } from '../types/global';
import {
  extractServerSlugFromPath,
  getServerSubRoute,
  LogoutReasonHash,
  redirectToLogin,
} from '../utils/navigation';

const STORAGE_KEY_SERVER = 'txa:activeServerSlug';

export type ToastItem = {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'loading';
  title?: string;
  message: string;
};

export type ConfirmDialogState = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  isDanger?: boolean;
  onConfirm?: () => void | Promise<void>;
};

export type PromptDialogState = {
  open: boolean;
  title: string;
  message: string;
  placeholder?: string;
  submitLabel?: string;
  required?: boolean;
  initialValue?: string;
  isWide?: boolean;
  onSubmit?: (val: string) => void | Promise<void>;
};

export type PerfCursorType = {
  threadName: string;
  snap: PerfSnapType;
};

export type ServerStatsDataType = {
  uptimePct: number;
  medianPlayerCount: number;
};

function resolveInitialSlug(servers: ServerSummaryType[]): string {
  if (typeof window === 'undefined') return 'default';
  const valid = new Set(servers.map((s) => s.slug));
  const fromPath = extractServerSlugFromPath(window.location.pathname);
  if (fromPath && (valid.size === 0 || valid.has(fromPath))) return fromPath;
  try {
    const stored = localStorage.getItem(STORAGE_KEY_SERVER);
    if (stored && (valid.size === 0 || valid.has(stored))) return stored;
  } catch {}
  if (window.txConsts?.activeServerSlug && (valid.size === 0 || valid.has(window.txConsts.activeServerSlug))) {
    return window.txConsts.activeServerSlug;
  }
  return servers[0]?.slug ?? 'default';
}

export function getActiveServerSlugSync(): string {
  if (typeof window === 'undefined') return 'default';
  const fromPath = extractServerSlugFromPath(window.location.pathname);
  if (fromPath) {
    try {
      localStorage.setItem(STORAGE_KEY_SERVER, fromPath);
    } catch {}
    return fromPath;
  }
  try {
    const stored = localStorage.getItem(STORAGE_KEY_SERVER);
    if (stored) return stored;
  } catch {}
  return window.txConsts?.activeServerSlug ?? 'default';
}

export function usePanelState() {
  const initialConsts = typeof window !== 'undefined' ? window.txConsts : undefined;

  const authData = useState<ReactAuthDataType | false>('bl-auth', () => initialConsts?.preAuth ?? false);
  const serversList = useState<ServerSummaryType[]>('bl-servers', () => initialConsts?.servers ?? []);
  const activeServerSlug = useState<string>('bl-active-slug', () => resolveInitialSlug(initialConsts?.servers ?? []));
  const currentPathname = useState<string>('bl-pathname', () =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  const globalStatus = useState<GlobalStatusType | null>('bl-status', () => null);
  const playersList = useState<PlayerlistPlayerType[]>('bl-players', () => []);
  const serverMutex = useState<string | null>('bl-mutex', () => null);

  // Dashboard telemetry
  const dashSvRuntime = useState<DashboardSvRuntimeDataType | undefined>('bl-dash-svrt', () => undefined);
  const dashPlayerDrop = useState<DashboardPleyerDropDataType | undefined>('bl-dash-pdrop', () => undefined);
  const dashPerfCursor = useState<PerfCursorType | undefined>('bl-dash-cursor', () => undefined);
  const dashServerStats = useState<ServerStatsDataType | undefined>('bl-dash-stats', () => undefined);
  const dashDataTs = useState<number>('bl-dash-ts', () => 0);

  // Warnings & UI
  const isSocketOffline = useState<boolean>('bl-sock-offline', () => false);
  const fxsOutdated = useState<{ version: string; isImportant: boolean } | undefined>(
    'bl-fxs-outdated',
    () => initialConsts?.fxsOutdated
  );
  const theme = useState<'dark' | 'light'>('bl-theme', () => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('light')) {
      return 'light';
    }
    return 'dark';
  });
  const toasts = useState<ToastItem[]>('bl-toasts', () => []);
  const pageRefreshKey = useState<number>('bl-refresh-key', () => 0);

  // Modals / Drawers
  const accountModalOpen = useState<boolean>('bl-account-modal', () => false);
  const playerModalOpen = useState<boolean>('bl-player-modal-open', () => false);
  const playerModalRef = useState<PlayerModalRefType | undefined>('bl-player-modal-ref', () => undefined);
  const actionModalOpen = useState<boolean>('bl-action-modal-open', () => false);
  const actionModalId = useState<string | undefined>('bl-action-modal-id', () => undefined);
  const dbExplorerTarget = useState<{ discordId?: string; cid?: number; serverId?: number } | null>('bl-db-target', () => null);
  const confirmDialog = useState<ConfirmDialogState>('bl-confirm-dialog', () => ({
    open: false,
    title: '',
    message: '',
  }));
  const promptDialog = useState<PromptDialogState>('bl-prompt-dialog', () => ({
    open: false,
    title: '',
    message: '',
  }));

  const isAuthenticated = computed(() => Boolean(authData.value));
  const csrfToken = computed(() => (authData.value ? authData.value.csrfToken : undefined));
  const activeServerSummary = computed(
    () => serversList.value.find((s) => s.slug === activeServerSlug.value) ?? serversList.value[0]
  );
  const serverName = computed(
    () => globalStatus.value?.server.name ?? activeServerSummary.value?.name ?? initialConsts?.server?.name ?? 'BetterLife'
  );
  const playerCount = computed(() => playersList.value.length);

  const subRoute = computed(() => getServerSubRoute(currentPathname.value));
  const isGlobalOverview = computed(() => currentPathname.value === '/' || currentPathname.value === '/overview');

  function hasPerm(perm: string): boolean {
    const data = authData.value;
    if (!data) return false;
    if (perm === 'master') return data.isMaster;
    return data.isMaster || data.permissions.includes('all_permissions') || data.permissions.includes(perm);
  }

  function addToast(toast: Omit<ToastItem, 'id'>, durationMs = 4500): string {
    const existing = toasts.value.find((t) => t.type === toast.type && t.message === toast.message);
    if (existing) return existing.id;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    toasts.value = [...toasts.value.slice(-4), { ...toast, id }];
    if (toast.type !== 'loading' && durationMs > 0) {
      setTimeout(() => removeToast(id), durationMs);
    }
    return id;
  }

  function updateToast(id: string, patch: Partial<Omit<ToastItem, 'id'>>, durationMs = 4500) {
    toasts.value = toasts.value.map((t) => (t.id === id ? { ...t, ...patch } : t));
    if (patch.type && patch.type !== 'loading' && durationMs > 0) {
      setTimeout(() => removeToast(id), durationMs);
    }
  }

  function removeToast(id: string) {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  function navigateTo(targetPath: string, replace = false) {
    if (typeof window === 'undefined') return;
    let finalPath = targetPath;
    if (window.txConsts?.isWebInterface && !targetPath.startsWith('/login') && !targetPath.startsWith('/addMaster')) {
      if (!extractServerSlugFromPath(targetPath)) {
        const cleanSub = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
        finalPath = `/s/${activeServerSlug.value}${cleanSub}`;
      }
    }
    if (replace) {
      window.history.replaceState(null, '', finalPath);
    } else {
      window.history.pushState(null, '', finalPath);
    }
    currentPathname.value = window.location.pathname;
  }

  function goGlobalOverview(replace = false) {
    if (typeof window === 'undefined') return;
    if (replace) {
      window.history.replaceState(null, '', '/');
    } else {
      window.history.pushState(null, '', '/');
    }
    currentPathname.value = '/';
  }

  function expireSession(source: string, reason: string, hash: LogoutReasonHash = LogoutReasonHash.EXPIRED) {
    console.log(`[Auth] Session expired (${source}: ${reason})`);
    authData.value = false;
    globalStatus.value = null;
    playersList.value = [];
    dashSvRuntime.value = undefined;
    dashPlayerDrop.value = undefined;
    dashPerfCursor.value = undefined;
    dashServerStats.value = undefined;
    playerModalOpen.value = false;
    actionModalOpen.value = false;
    accountModalOpen.value = false;
    redirectToLogin(hash);
    currentPathname.value = window.location.pathname;
  }

  async function logout() {
    const token = csrfToken.value;
    if (token) {
      try {
        await fetch('/auth/logout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-TxAdmin-CsrfToken': token,
          },
        });
      } catch {}
    }
    expireSession('logout', 'user action', LogoutReasonHash.LOGOUT);
  }

  async function switchServer(targetSlug: string, opts?: { subRoute?: string }) {
    if (!targetSlug) return;
    const normalized = targetSlug.toLowerCase();
    const nextSub = opts?.subRoute ?? getServerSubRoute(window.location.pathname);
    const nextUrl = `/s/${normalized}${nextSub.startsWith('/') ? nextSub : '/' + nextSub}`;

    try {
      localStorage.setItem(STORAGE_KEY_SERVER, normalized);
    } catch {}
    activeServerSlug.value = normalized;
    globalStatus.value = null;
    playersList.value = [];
    dashSvRuntime.value = undefined;
    dashPlayerDrop.value = undefined;
    dashPerfCursor.value = undefined;
    dashServerStats.value = undefined;

    if (window.txConsts?.isWebInterface && csrfToken.value) {
      try {
        const resp = await fetch('/auth/self', {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'X-TxAdmin-CsrfToken': csrfToken.value,
            'X-TxAdmin-Server': normalized,
          },
        });
        const data = await resp.json();
        if (data && !('error' in data) && !('logout' in data) && 'name' in data) {
          authData.value = data as ReactAuthDataType;
        }
      } catch {}
    }

    window.history.pushState(null, '', nextUrl);
    currentPathname.value = window.location.pathname;
    pageRefreshKey.value++;
  }

  function setThemeMode(nextTheme: 'dark' | 'light') {
    theme.value = nextTheme;
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('dark', 'light');
      document.documentElement.classList.add(nextTheme);
      document.cookie = `${consts.cookies.theme}=${nextTheme};path=/;SameSite=Lax;max-age=31536000;`;
      const iframeBody = (document.getElementById('legacyPageIframe') as HTMLIFrameElement)?.contentDocument?.body;
      if (iframeBody) {
        iframeBody.classList.toggle('theme--dark', nextTheme === 'dark');
      }
    }
  }

  function openConfirm(opts: Omit<ConfirmDialogState, 'open'>) {
    confirmDialog.value = { ...opts, open: true };
  }

  function openPrompt(opts: Omit<PromptDialogState, 'open'>) {
    promptDialog.value = { ...opts, open: true };
  }

  function openPlayerModal(ref: PlayerModalRefType) {
    playerModalRef.value = ref;
    playerModalOpen.value = true;
  }

  function openActionModal(actionId: string) {
    actionModalId.value = actionId;
    actionModalOpen.value = true;
  }

  function openDbExplorer(target: { discordId?: string; cid?: number; serverId?: number }) {
    dbExplorerTarget.value = target;
    navigateTo('/database');
  }

  return {
    authData,
    isAuthenticated,
    csrfToken,
    serversList,
    activeServerSlug,
    activeServerSummary,
    currentPathname,
    subRoute,
    isGlobalOverview,
    globalStatus,
    serverName,
    playersList,
    playerCount,
    serverMutex,
    dashSvRuntime,
    dashPlayerDrop,
    dashPerfCursor,
    dashServerStats,
    dashDataTs,
    isSocketOffline,
    fxsOutdated,
    theme,
    toasts,
    pageRefreshKey,
    accountModalOpen,
    playerModalOpen,
    playerModalRef,
    actionModalOpen,
    actionModalId,
    dbExplorerTarget,
    confirmDialog,
    promptDialog,
    hasPerm,
    addToast,
    updateToast,
    removeToast,
    navigateTo,
    goGlobalOverview,
    expireSession,
    logout,
    switchServer,
    setThemeMode,
    openConfirm,
    openPrompt,
    openPlayerModal,
    openActionModal,
    openDbExplorer,
  };
}
