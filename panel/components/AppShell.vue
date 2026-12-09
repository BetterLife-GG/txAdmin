<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  Activity,
  Box,
  ChevronDown,
  CloudSun,
  Code2,
  Cpu,
  FileCode2,
  Globe,
  History,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Power,
  RotateCcw,
  ScrollText,
  Search,
  Server,
  Settings,
  Shield,
  SlidersHorizontal,
  TerminalSquare,
  TrendingDown,
  UserX,
  Users,
  X,
  Zap,
} from 'lucide-vue-next';
import { FxMonitorHealth, TxConfigState } from '@shared/enums';
import { msToDuration, msToShortDuration } from '../utils/dateTime';
import { ApiTimeout, useBackendApi } from '../composables/useApi';
import { useBlAdmin } from '../composables/useBlAdmin';

const state = usePanelState();
const bl = useBlAdmin();
const { callApi } = useBackendApi();

const SIDEBAR_STORAGE_KEY = 'bl:sidebarCollapsed';
const sidebarCollapsed = ref(false);
const mobileMenuOpen = ref(false);
const mobilePlayersOpen = ref(false);
const playerSearch = ref('');
const playerInputRef = ref<HTMLInputElement | null>(null);
const serverDropdownOpen = ref(false);

const isWeb = computed(() => (typeof window !== 'undefined' ? window.txConsts?.isWebInterface ?? true : true));
const showGlobalShell = computed(() => isWeb.value && state.isGlobalOverview.value);
const showAdvanced = computed(() => (typeof window !== 'undefined' ? window.txConsts?.showAdvanced ?? false : false));

const status = computed(() => state.globalStatus.value);
const serverHealth = computed(() => status.value?.server.health ?? FxMonitorHealth.OFFLINE);
const isServerAlive = computed(() => Boolean(status.value?.runner.isChildAlive));
const isConfigReady = computed(() => !status.value || status.value.configState === TxConfigState.Ready);
const isSetupOrDeployer = computed(() => {
  const c = status.value?.configState;
  return c === TxConfigState.Setup || c === TxConfigState.Deployer;
});

const uptimeFormatted = computed(() => {
  const up = status.value?.server.uptime ?? 0;
  return up > 0 ? msToShortDuration(up, { units: ['d', 'h', 'm'], delimiter: ' ' }) : '--';
});

const nextRestartText = computed(() => {
  const sched = status.value?.scheduler;
  if (!sched || typeof sched.nextRelativeMs !== 'number') return null;
  if (sched.nextRelativeMs < 60_000) return 'Restart teraz';
  return `Restart za ${msToDuration(sched.nextRelativeMs, { units: ['h', 'm'] })}`;
});

const openReportsCount = computed(() => bl.reports.value.filter((r) => !r.resolved).length);

const filteredRightPlayers = computed(() => {
  const q = playerSearch.value.trim().toLowerCase();
  const list = [...state.playersList.value].sort((a, b) => {
    const aObs = bl.watchedServerIds.value.has(a.netid) ? 1 : 0;
    const bObs = bl.watchedServerIds.value.has(b.netid) ? 1 : 0;
    return bObs - aObs || a.netid - b.netid;
  });
  if (!q) return list;
  return list.filter((p) => p.pureName.toLowerCase().includes(q) || String(p.netid).includes(q));
});

const navSections = computed(() => [
  {
    title: 'Zarządzanie',
    items: [
      { path: '/', label: 'Przegląd', icon: LayoutDashboard, perm: undefined },
      {
        path: '/players',
        label: 'Gracze',
        icon: Users,
        perm: undefined,
        badge: openReportsCount.value > 0 ? `${openReportsCount.value}` : undefined,
      },
      { path: '/world-scripts', label: 'Świat & Skrypty', icon: CloudSun, perm: undefined },
      { path: '/server/console', label: 'Konsola Live', icon: TerminalSquare, perm: 'console.view' },
      { path: '/server/runcode', label: 'Runcode (Lua)', icon: Code2, perm: 'all_permissions' },
      { path: '/server/resources', label: 'Zasoby', icon: Box, perm: undefined },
      { path: '/server/cfg-editor', label: 'Edytor CFG', icon: FileCode2, perm: 'server.cfg.editor' },
    ],
  },
  {
    title: 'Moderacja',
    items: [
      { path: '/history', label: 'Historia Kar', icon: History, perm: undefined },
      { path: '/insights/player-drops', label: 'Rozłączenia', icon: TrendingDown, perm: undefined },
      { path: '/allowlist', label: 'Allowlist', icon: ListChecks, perm: undefined },
      { path: '/server/server-log', label: 'Logi Serwera', icon: Activity, perm: 'server.log.view' },
    ],
  },
  {
    title: 'System',
    items: [
      { path: '/admins', label: 'Administratorzy', icon: Shield, perm: 'manage.admins' },
      { path: '/servers', label: 'Instancje', icon: Server, perm: 'manage.servers' },
      { path: '/settings', label: 'Ustawienia', icon: Settings, perm: 'settings.view' },
      { path: '/system/console-log', label: 'Logi Systemowe', icon: ScrollText, perm: 'txadmin.log.view' },
      { path: '/system/diagnostics', label: 'Diagnostyka', icon: Cpu, perm: undefined },
      { path: '/system/master-actions', label: 'Master Actions', icon: Zap, perm: undefined },
      ...(showAdvanced.value
        ? [{ path: '/advanced', label: 'Zaawansowane', icon: SlidersHorizontal, perm: 'all_permissions' }]
        : []),
    ],
  },
]);

function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, sidebarCollapsed.value ? '1' : '0');
  } catch {}
}

function isNavActive(path: string) {
  const cur = state.subRoute.value;
  if (path === '/') return cur === '/';
  if (path === '/players') return cur === '/players' || cur === '/surveillance' || cur === '/database';
  if (path === '/system/console-log') return cur === '/system/console-log' || cur === '/system/action-log';
  return cur === path || cur.startsWith(path + '/');
}

function go(path: string, disabled = false) {
  if (disabled) return;
  mobileMenuOpen.value = false;
  serverDropdownOpen.value = false;
  state.navigateTo(path);
}

function openPlayer(netid: number) {
  mobilePlayersOpen.value = false;
  state.openPlayerModal({ mutex: state.serverMutex.value || 'current', netid });
}

function handleServerControl(action: 'start' | 'stop' | 'restart') {
  const map = { start: 'Uruchamianie serwera', stop: 'Zatrzymywanie serwera', restart: 'Restartowanie serwera' };
  const run = () =>
    callApi({
      method: 'POST',
      path: '/fxserver/controls',
      data: { action },
      toastLoadingMessage: `${map[action]}...`,
      timeout: ApiTimeout.LONG,
    });

  if (action === 'start') {
    run();
  } else {
    state.openConfirm({
      title: map[action],
      message: `Czy na pewno chcesz wykonać akcję (${action}) dla ${state.serverName.value}?`,
      isDanger: action === 'stop',
      confirmLabel: action === 'stop' ? 'Zatrzymaj' : 'Restartuj',
      onConfirm: run,
    });
  }
}

function handleAnnounce() {
  if (!isServerAlive.value) return;
  state.openPrompt({
    title: 'Wyślij ogłoszenie',
    message: 'Wyślij globalne ogłoszenie do wszystkich graczy online.',
    placeholder: 'Treść ogłoszenia...',
    submitLabel: 'Wyślij',
    required: true,
    onSubmit: (input) =>
      callApi({
        method: 'POST',
        path: '/fxserver/commands',
        data: { action: 'admin_broadcast', parameter: input },
        toastLoadingMessage: 'Wysyłanie ogłoszenia...',
      }),
  });
}

function handleKickAll() {
  if (!isServerAlive.value) return;
  state.openPrompt({
    title: 'Wyrzuć wszystkich graczy',
    message: 'Podaj opcjonalny powód wyrzucenia wszystkich graczy.',
    placeholder: 'Powód...',
    submitLabel: 'Kick All',
    onSubmit: (input) =>
      callApi({
        method: 'POST',
        path: '/fxserver/commands',
        data: { action: 'kick_all', parameter: input },
        toastLoadingMessage: 'Wyrzucanie graczy...',
      }),
  });
}

function onGlobalHotkeys(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    playerInputRef.value?.focus();
  }
  if (e.key === 'Escape') {
    serverDropdownOpen.value = false;
    mobileMenuOpen.value = false;
    mobilePlayersOpen.value = false;
  }
}

onMounted(() => {
  try {
    if (localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1') sidebarCollapsed.value = true;
  } catch {}
  window.addEventListener('keydown', onGlobalHotkeys);
});
onUnmounted(() => window.removeEventListener('keydown', onGlobalHotkeys));
</script>

<template>
  <div class="h-screen w-full flex flex-col bg-[#0c101b] text-white overflow-hidden">
    <!-- Full-Width Edge-to-Edge Top Bar -->
    <header class="h-14 px-4 sm:px-5 bg-[#111625] flex items-center justify-between gap-4 shrink-0 z-30">
      <div class="flex items-center gap-4 min-w-0">
        <button
          v-if="!showGlobalShell"
          type="button"
          class="lg:hidden p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/5"
          @click="mobileMenuOpen = !mobileMenuOpen"
        >
          <Menu class="w-5 h-5" />
        </button>

        <button
          type="button"
          class="text-left shrink-0"
          @click="isWeb ? state.goGlobalOverview() : go('/')"
        >
          <BetterLifeBrand compact />
        </button>

        <!-- Global Dashboard Link + Server Selector -->
        <div class="relative flex items-center gap-2 text-xs">
          <button
            v-if="isWeb"
            type="button"
            class="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg font-medium transition-colors"
            :class="
              showGlobalShell
                ? 'bg-[#2C9BFF]/15 text-[#2C9BFF] font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            "
            @click="
              state.goGlobalOverview();
              serverDropdownOpen = false;
            "
          >
            <Globe class="w-3.5 h-3.5" />
            <span class="hidden md:inline">Wszystkie serwery</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-2 py-1 px-2.5 rounded-lg hover:bg-white/5 transition-colors"
            @click="serverDropdownOpen = !serverDropdownOpen"
          >
            <template v-if="showGlobalShell">
              <span class="font-semibold text-slate-200">Wybierz serwer...</span>
            </template>
            <template v-else>
              <span
                class="w-2 h-2 rounded-full shrink-0"
                :class="
                  serverHealth === FxMonitorHealth.ONLINE
                    ? 'bg-emerald-400'
                    : serverHealth === FxMonitorHealth.PARTIAL
                      ? 'bg-amber-400'
                      : 'bg-red-400'
                "
              />
              <span class="font-semibold text-white">{{ state.serverName.value }}</span>
              <span class="text-slate-500">&middot;</span>
              <span class="font-mono text-[#2C9BFF]">{{ state.playerCount.value }} graczy</span>
              <span v-if="isServerAlive" class="hidden md:inline text-slate-400 font-mono">
                ({{ uptimeFormatted }})
              </span>
            </template>
            <ChevronDown v-if="state.serversList.value.length >= 1" class="w-3.5 h-3.5 text-slate-400" />
          </button>

          <span v-if="!showGlobalShell && nextRestartText" class="hidden xl:inline text-xs text-slate-400">
            &middot; {{ nextRestartText }}
          </span>

          <div
            v-if="serverDropdownOpen && state.serversList.value.length >= 1"
            class="absolute left-0 top-full mt-2 w-72 bg-[#161c2e] rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5"
          >
            <button
              v-if="isWeb"
              type="button"
              class="w-full px-3 py-2 rounded-lg text-left text-xs flex items-center gap-2 transition-colors"
              :class="showGlobalShell ? 'bg-[#2C9BFF]/15 text-[#2C9BFF] font-semibold' : 'text-slate-300 hover:bg-white/5'"
              @click="
                state.goGlobalOverview();
                serverDropdownOpen = false;
              "
            >
              <Globe class="w-3.5 h-3.5 shrink-0" />
              <span>Przegląd wszystkich serwerów</span>
            </button>
            <div class="my-1 border-t border-white/[0.06]" />
            <button
              v-for="srv in state.serversList.value"
              :key="srv.slug"
              type="button"
              class="w-full px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors"
              :class="
                !showGlobalShell && srv.slug === state.activeServerSlug.value
                  ? 'bg-[#2C9BFF]/15 text-[#2C9BFF] font-semibold'
                  : 'text-slate-300 hover:bg-white/5'
              "
              @click="
                state.switchServer(srv.slug, { subRoute: '/' });
                serverDropdownOpen = false;
              "
            >
              <span class="flex items-center gap-2 min-w-0">
                <span
                  class="w-2 h-2 rounded-full shrink-0"
                  :class="
                    srv.status === FxMonitorHealth.ONLINE
                      ? 'bg-emerald-400'
                      : srv.status === FxMonitorHealth.PARTIAL
                        ? 'bg-amber-400'
                        : 'bg-slate-500'
                  "
                />
                <span class="truncate">{{ srv.name }}</span>
              </span>
              <span class="text-[11px] font-mono text-slate-400 shrink-0">
                {{ srv.playerCount ?? 0 }}{{ srv.playerSlots ? `/${srv.playerSlots}` : '' }}
              </span>
            </button>
          </div>
        </div>
      </div>

      <!-- Right Controls + Admin User -->
      <div class="flex items-center gap-2.5">
        <div
          v-if="!showGlobalShell && (state.hasPerm('control.server') || state.hasPerm('announcement'))"
          class="flex items-center gap-1"
        >
          <button
            v-if="!isServerAlive && state.hasPerm('control.server')"
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 transition-colors disabled:opacity-40"
            :disabled="!isConfigReady"
            @click="handleServerControl('start')"
          >
            <Play class="w-3.5 h-3.5" />
            <span>Start</span>
          </button>
          <button
            v-if="isServerAlive && state.hasPerm('control.server')"
            type="button"
            title="Restart serwera"
            class="p-2 rounded-lg text-amber-300 hover:bg-white/5 transition-colors"
            @click="handleServerControl('restart')"
          >
            <RotateCcw class="w-4 h-4" />
          </button>
          <button
            v-if="isServerAlive && state.hasPerm('control.server')"
            type="button"
            title="Zatrzymaj serwer"
            class="p-2 rounded-lg text-red-400 hover:bg-white/5 transition-colors"
            @click="handleServerControl('stop')"
          >
            <Power class="w-4 h-4" />
          </button>
          <button
            v-if="isServerAlive && state.hasPerm('announcement')"
            type="button"
            title="Wyślij ogłoszenie"
            class="p-2 rounded-lg text-[#2C9BFF] hover:bg-white/5 transition-colors"
            @click="handleAnnounce"
          >
            <Megaphone class="w-4 h-4" />
          </button>
          <button
            v-if="isServerAlive && state.hasPerm('control.server')"
            type="button"
            title="Wyrzuć wszystkich"
            class="p-2 rounded-lg text-slate-400 hover:text-red-300 hover:bg-white/5 transition-colors"
            @click="handleKickAll"
          >
            <UserX class="w-4 h-4" />
          </button>
        </div>

        <div class="h-5 w-px bg-white/10" />

        <div class="flex items-center gap-1.5">
          <div class="hidden sm:block text-right leading-tight mr-1">
            <div class="text-xs font-semibold text-white">
              {{ state.authData.value ? state.authData.value.name : 'Admin' }}
            </div>
            <div class="text-[11px] text-[#2C9BFF]">
              {{ state.authData.value && state.authData.value.isMaster ? 'Master' : 'Administrator' }}
            </div>
          </div>

          <button
            type="button"
            title="Ustawienia konta"
            class="p-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
            @click="state.accountModalOpen.value = true"
          >
            <KeyRound class="w-4 h-4" />
          </button>
          <button
            v-if="isWeb"
            type="button"
            title="Wyloguj się"
            class="p-2 text-slate-400 hover:text-red-400 hover:bg-white/5 rounded-lg transition-colors"
            @click="state.logout('user_logout')"
          >
            <LogOut class="w-4 h-4" />
          </button>
          <button
            v-if="!showGlobalShell"
            type="button"
            title="Lista graczy"
            class="lg:hidden p-2 text-[#2C9BFF] hover:bg-white/5 rounded-lg transition-colors"
            @click="mobilePlayersOpen = !mobilePlayersOpen"
          >
            <Users class="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>

    <!-- Full-Screen 3-Column Body -->
    <div class="flex-1 flex min-h-0 relative">
      <!-- LEFT SIDEBAR: Navigation Options -->
      <aside
        v-if="!showGlobalShell && !isSetupOrDeployer"
        class="shrink-0 bg-[#111625] flex flex-col justify-between z-40 transition-all duration-150 select-none overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        :class="[
          sidebarCollapsed ? 'w-16' : 'w-56',
          mobileMenuOpen ? 'fixed inset-y-14 left-0 bottom-0 shadow-2xl !flex !w-56' : 'hidden lg:flex',
        ]"
      >
        <div class="p-2.5 space-y-5">
          <div v-for="section in navSections" :key="section.title" class="space-y-1">
            <div
              v-if="!sidebarCollapsed || mobileMenuOpen"
              class="px-3 py-1 text-[11px] font-semibold text-slate-500"
            >
              {{ section.title }}
            </div>
            <button
              v-for="item in section.items"
              :key="item.path"
              type="button"
              :title="sidebarCollapsed ? item.label : undefined"
              class="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors"
              :class="[
                isNavActive(item.path)
                  ? 'bg-[#2C9BFF]/15 text-[#2C9BFF] font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.04]',
                sidebarCollapsed && !mobileMenuOpen ? 'justify-center px-0' : '',
                item.perm && !state.hasPerm(item.perm) ? 'opacity-35 cursor-not-allowed' : '',
              ]"
              :disabled="Boolean(item.perm && !state.hasPerm(item.perm))"
              @click="go(item.path, Boolean(item.perm && !state.hasPerm(item.perm)))"
            >
              <component :is="item.icon" class="w-4 h-4 shrink-0" />
              <span v-if="!sidebarCollapsed || mobileMenuOpen" class="truncate flex-1 text-left">
                {{ item.label }}
              </span>
              <span
                v-if="item.badge && (!sidebarCollapsed || mobileMenuOpen)"
                class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F53CA5]/20 text-[#F53CA5]"
              >
                {{ item.badge }}
              </span>
            </button>
          </div>
        </div>

        <div class="p-2.5 hidden lg:flex justify-end">
          <button
            type="button"
            :title="sidebarCollapsed ? 'Rozwiń menu' : 'Zwiń menu'"
            class="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors"
            @click="toggleSidebar"
          >
            <PanelLeftOpen v-if="sidebarCollapsed" class="w-4 h-4" />
            <PanelLeftClose v-else class="w-4 h-4" />
          </button>
        </div>
      </aside>

      <!-- CENTER CONTENT: Full Remaining Width -->
      <main class="flex-1 min-w-0 overflow-y-auto p-5 sm:p-6 lg:p-7">
        <slot />
      </main>

      <!-- RIGHT SIDEBAR: Live Server Players -->
      <aside
        v-if="!showGlobalShell && !isSetupOrDeployer"
        class="w-72 shrink-0 bg-[#111625] flex flex-col min-h-0 z-30 select-none"
        :class="mobilePlayersOpen ? 'fixed inset-y-14 right-0 bottom-0 shadow-2xl !flex' : 'hidden lg:flex'"
      >
        <div class="p-3.5 space-y-2.5 shrink-0">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-white">
              Gracze online
            </span>
            <span class="text-xs font-mono font-semibold text-[#2C9BFF]">
              {{ state.playerCount.value }}
            </span>
          </div>

          <div class="relative">
            <Search class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref="playerInputRef"
              v-model="playerSearch"
              type="text"
              placeholder="Szukaj gracza (Ctrl+K)..."
              class="w-full bg-[#161c2e] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-400 outline-none focus:bg-[#1e263d] transition-colors"
            />
          </div>
        </div>

        <div class="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
          <div v-if="!filteredRightPlayers.length" class="py-10 text-center text-xs text-slate-500">
            {{ isServerAlive ? 'Brak graczy na serwerze' : 'Serwer jest wyłączony' }}
          </div>

          <button
            v-for="p in filteredRightPlayers"
            :key="p.netid"
            type="button"
            class="w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 hover:bg-white/[0.04] transition-colors"
            @click="openPlayer(p.netid)"
          >
            <div class="min-w-0 flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-[#2C9BFF] shrink-0">
                #{{ p.netid }}
              </span>
              <span class="text-xs font-medium text-slate-200 truncate">
                {{ p.pureName }}
              </span>
            </div>
            <span
              v-if="bl.watchedServerIds.value.has(p.netid)"
              class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#F53CA5]/20 text-[#F53CA5] shrink-0"
            >
              OBS
            </span>
          </button>
        </div>
      </aside>
    </div>
  </div>
</template>
