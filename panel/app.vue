<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue';
import { TxConfigState } from '@shared/enums';
import { usePanelState } from './composables/usePanelState';
import { useMainSocketWatcher } from './composables/usePanelSocket';
import { useBlAdmin } from './composables/useBlAdmin';
import { extractServerSlugFromPath, getUrlSearchParam, setUrlSearchParam } from './utils/navigation';
import type { ServerSummaryType } from '@shared/multiServerTypes';

const state = usePanelState();
const socketWatcher = useMainSocketWatcher();

const isWeb = computed(() => (typeof window !== 'undefined' ? window.txConsts?.isWebInterface ?? true : true));
const isAuthPath = computed(
  () => state.currentPathname.value.startsWith('/login') || state.currentPathname.value.startsWith('/addMaster')
);

function syncUrlWithServer() {
  if (typeof window === 'undefined' || !isWeb.value || !state.isAuthenticated.value) return;
  const pathname = window.location.pathname;
  const slug = extractServerSlugFromPath(pathname);
  if (slug) {
    state.activeServerSlug.value = slug;
    const sub = pathname.slice(`/s/${slug}`.length) || '/';
    if (sub.startsWith('/login') || sub.startsWith('/addMaster')) {
      state.navigateTo(`/s/${slug}/`, true);
    }
  } else if (pathname === '/' || pathname === '/overview') {
    if (pathname !== '/') {
      window.history.replaceState(null, '', '/');
      state.currentPathname.value = '/';
    }
  } else if (pathname.startsWith('/login') || pathname.startsWith('/addMaster')) {
    state.goGlobalOverview(true);
  } else {
    const targetSlug = state.activeServerSlug.value || 'default';
    const nextUrl = `/s/${targetSlug}${pathname.startsWith('/') ? pathname : '/' + pathname}`;
    window.history.replaceState(null, '', nextUrl);
    state.currentPathname.value = window.location.pathname;
  }
}

watch(
  () => state.isAuthenticated.value,
  async (authed) => {
    if (authed) {
      syncUrlWithServer();
      if (!(isWeb.value && state.isGlobalOverview.value)) {
        socketWatcher.connect();
        useBlAdmin().fetchWatchlist().catch(() => {});
      }
      if (isWeb.value && state.csrfToken.value) {
        try {
          const resp = await fetch('/servers', {
            headers: {
              Accept: 'application/json',
              'X-TxAdmin-CsrfToken': state.csrfToken.value,
            },
          });
          const data: { servers?: ServerSummaryType[] } = await resp.json();
          if (data?.servers) state.serversList.value = data.servers;
        } catch {}
      }
      if (state.authData.value && state.authData.value.isTempPassword) {
        state.accountModalOpen.value = true;
      }
    } else {
      socketWatcher.disconnect();
    }
  },
  { immediate: true }
);

watch(
  [() => state.activeServerSlug.value, () => state.isGlobalOverview.value],
  ([, isGlobal]) => {
    if (!state.isAuthenticated.value) return;
    if (isWeb.value && isGlobal) {
      socketWatcher.disconnect();
    } else {
      socketWatcher.connect();
    }
  }
);

watch(
  () => state.globalStatus.value?.configState,
  (cfgState) => {
    if (!state.isAuthenticated.value || (isWeb.value && state.isGlobalOverview.value)) return;
    if (cfgState === TxConfigState.Setup && !state.subRoute.value.startsWith('/server/setup')) {
      state.navigateTo('/server/setup', true);
    } else if (cfgState === TxConfigState.Deployer && !state.subRoute.value.startsWith('/server/deployer')) {
      state.navigateTo('/server/deployer', true);
    }
  }
);

function onPopState() {
  state.currentPathname.value = window.location.pathname;
}

onMounted(() => {
  window.addEventListener('popstate', onPopState);
  if (state.isAuthenticated.value) {
    const pm = getUrlSearchParam('playerModal');
    const am = getUrlSearchParam('actionModal');
    if (pm) {
      if (pm.includes('#')) {
        const [mutex, netidStr] = pm.split('#');
        const netid = parseInt(netidStr, 10);
        if (mutex && !Number.isNaN(netid)) state.openPlayerModal({ mutex, netid });
      } else {
        state.openPlayerModal({ license: pm });
      }
      setUrlSearchParam('playerModal', undefined);
    } else if (am) {
      state.openActionModal(am);
      setUrlSearchParam('actionModal', undefined);
    }
  }
});

onUnmounted(() => {
  window.removeEventListener('popstate', onPopState);
  socketWatcher.disconnect();
});
</script>

<template>
  <div>
    <ToastContainer />
    <ConfirmPromptModals />

    <AuthView v-if="!state.isAuthenticated.value || isAuthPath" />

    <template v-else>
      <AccountDialog />
      <ModalsPlayerModal />
      <ModalsActionModal />
      <ModalsLiveMonitorModal />

      <AppShell :key="state.pageRefreshKey.value">
        <ViewsGlobalOverviewView v-if="isWeb && state.isGlobalOverview.value" />
        <ViewsDashboardView v-else-if="state.subRoute.value === '/'" />
        <ViewsPlayersView
          v-else-if="state.subRoute.value === '/players' || state.subRoute.value === '/surveillance' || state.subRoute.value === '/database'"
        />
        <ViewsWorldScriptsView v-else-if="state.subRoute.value === '/world-scripts'" />
        <ViewsHistoryView v-else-if="state.subRoute.value === '/history'" />
        <ViewsPlayerDropsView v-else-if="state.subRoute.value === '/insights/player-drops'" />
        <ViewsAdminsView v-else-if="state.subRoute.value === '/admins'" />
        <ViewsServersView v-else-if="state.subRoute.value === '/servers'" />
        <ViewsSettingsView v-else-if="state.subRoute.value === '/settings'" />
        <ViewsBanTemplatesView v-else-if="state.subRoute.value === '/settings/ban-templates'" />
        <ViewsAddLegacyBanView v-else-if="state.subRoute.value === '/ban-identifiers'" />
        <ViewsLiveConsoleView v-else-if="state.subRoute.value === '/server/console'" />
        <ViewsRuncodeView v-else-if="state.subRoute.value === '/server/runcode'" />
        <ViewsDiagnosticsView v-else-if="state.subRoute.value === '/system/diagnostics'" />
        <ViewsSystemLogView v-else-if="state.subRoute.value === '/system/console-log'" page-name="console" />
        <ViewsSystemLogView v-else-if="state.subRoute.value === '/system/action-log'" page-name="action" />
        <ViewsAdvancedView v-else-if="state.subRoute.value === '/advanced'" />

        <!-- Native R2 Views Replacing Legacy Iframes -->
        <ViewsAllowlistView v-else-if="state.subRoute.value === '/allowlist'" />
        <ViewsMasterActionsView v-else-if="state.subRoute.value === '/system/master-actions'" />
        <ViewsResourcesView v-else-if="state.subRoute.value === '/server/resources'" />
        <ViewsServerLogView v-else-if="state.subRoute.value === '/server/server-log'" />
        <ViewsCfgEditorView v-else-if="state.subRoute.value === '/server/cfg-editor'" />
        <!-- Native Setup & Deployer -->
        <ViewsSetupView v-else-if="state.subRoute.value === '/server/setup'" />
        <ViewsLegacyIframeView v-else-if="state.subRoute.value === '/server/deployer'" legacy-url="deployer" title="Instalator receptury" />

        <!-- Fallback 404 -->
 <div v-else class="bg-[#161c2e] rounded-xl p-10 text-center space-y-3">
 <div class="text-xl font-bold text-white">Nie znaleziono strony</div>
 <p class="text-xs text-slate-400">{{ state.subRoute.value }}</p>
 <button type="button" class="bl-btn-primary" @click="state.navigateTo('/')">Powrót do Przeglądu</button>
        </div>
      </AppShell>
    </template>
  </div>
</template>
