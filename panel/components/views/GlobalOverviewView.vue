<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  ArrowRight,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Settings,
  TerminalSquare,
  Users,
} from 'lucide-vue-next';
import { FxMonitorHealth, TxConfigState } from '@shared/enums';
import type { ServerSummaryType } from '@shared/multiServerTypes';
import { useBackendApi } from '../../composables/useApi';
import { msToShortDuration } from '../../utils/dateTime';

const state = usePanelState();
const { authedFetch } = useBackendApi();

const servers = ref<ServerSummaryType[]>(state.serversList.value || []);
const isLoading = ref(false);
const searchQuery = ref('');
const statusFilter = ref<'all' | 'online' | 'offline' | 'setup'>('all');
const lastUpdated = ref<Date | null>(null);
const busySlugs = ref<Record<string, boolean>>({});
let pollTimer: ReturnType<typeof setInterval> | null = null;

async function fetchServers(silent = false) {
  if (!silent) isLoading.value = true;
  try {
    const resp = await authedFetch<{ servers?: ServerSummaryType[] }>('/servers');
    if (resp?.servers) {
      servers.value = resp.servers;
      state.serversList.value = resp.servers;
      lastUpdated.value = new Date();
    }
  } catch {
    // Fallback cleanly to serversList already hydrated in state
  } finally {
    if (!silent) isLoading.value = false;
  }
}

const fleetStats = computed(() => {
  const list = servers.value;
  let online = 0;
  let offline = 0;
  let alive = 0;
  let players = 0;
  let slots = 0;
  let maxUptime = 0;

  for (const s of list) {
    if (s.status === FxMonitorHealth.ONLINE || s.status === FxMonitorHealth.PARTIAL) {
      online++;
    } else {
      offline++;
    }
    if (s.isChildAlive) {
      alive++;
      if ((s.uptime || 0) > maxUptime) maxUptime = s.uptime || 0;
    }
    players += s.playerCount || 0;
    if (typeof s.playerSlots === 'number' && s.playerSlots > 0) {
      slots += s.playerSlots;
    }
  }

  return {
    total: list.length,
    online,
    offline,
    alive,
    players,
    slots,
    maxUptime,
  };
});

const filteredServers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return servers.value.filter((s) => {
    if (statusFilter.value === 'online' && s.status !== FxMonitorHealth.ONLINE && s.status !== FxMonitorHealth.PARTIAL) {
      return false;
    }
    if (statusFilter.value === 'offline' && (s.status === FxMonitorHealth.ONLINE || s.status === FxMonitorHealth.PARTIAL)) {
      return false;
    }
    if (statusFilter.value === 'setup' && s.configState !== TxConfigState.Setup && s.configState !== TxConfigState.Deployer) {
      return false;
    }
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.slug.toLowerCase().includes(q) ||
      (s.serverName || '').toLowerCase().includes(q) ||
      (s.profileName || '').toLowerCase().includes(q)
    );
  });
});

function getStatusBadge(srv: ServerSummaryType) {
  if (srv.configState === TxConfigState.Setup || srv.configState === TxConfigState.Deployer) {
    return { label: 'Konfiguracja', cls: 'bg-[#2C9BFF]/15 text-[#2C9BFF]', dot: 'bg-[#2C9BFF]' };
  }
  if (srv.status === FxMonitorHealth.ONLINE) {
    return { label: 'Online', cls: 'bg-emerald-500/15 text-emerald-300', dot: 'bg-emerald-400' };
  }
  if (srv.status === FxMonitorHealth.PARTIAL) {
    return { label: 'Częściowy', cls: 'bg-amber-500/15 text-amber-300', dot: 'bg-amber-400' };
  }
  return { label: 'Wyłączony', cls: 'bg-white/5 text-slate-400', dot: 'bg-slate-500' };
}

function getSlotPercent(srv: ServerSummaryType) {
  if (!srv.playerSlots || srv.playerSlots <= 0) return srv.playerCount > 0 ? 15 : 0;
  return Math.min(100, Math.round(((srv.playerCount || 0) / srv.playerSlots) * 100));
}

function openServerRoute(srv: ServerSummaryType, subRoute: string) {
  state.switchServer(srv.slug, { subRoute });
}

function openManageInstances() {
  const slug = state.activeServerSlug.value || servers.value[0]?.slug || 'default';
  state.switchServer(slug, { subRoute: '/servers' });
}

function controlServer(srv: ServerSummaryType, action: 'start' | 'restart' | 'stop') {
  const execute = async () => {
    busySlugs.value[srv.slug] = true;
    try {
      const resp = await authedFetch<any>('/fxserver/controls', {
        method: 'POST',
        body: { action },
        serverSlug: srv.slug,
      });
      if (resp?.error) {
        state.addToast({ type: 'error', message: resp.error });
      } else {
        state.addToast({ type: 'success', message: resp?.msg || `Komenda ${action} wysłana do ${srv.name}.` });
        await fetchServers(true);
      }
    } catch {
      state.addToast({ type: 'error', message: `Nie udało się wysłać komendy ${action} do ${srv.name}.` });
    } finally {
      busySlugs.value[srv.slug] = false;
    }
  };

  if (action === 'start') {
    execute();
    return;
  }

  state.openConfirm({
    title: action === 'restart' ? `Restart serwera ${srv.name}` : `Zatrzymaj serwer ${srv.name}`,
    message:
      action === 'restart'
        ? `Czy na pewno zrestartować serwer „${srv.name}”?`
        : `Czy na pewno zatrzymać serwer „${srv.name}”? Rozłączy to wszystkich obecnych graczy.`,
    confirmLabel: action === 'restart' ? 'Restartuj' : 'Zatrzymaj',
    isDanger: action === 'stop',
    onConfirm: execute,
  });
}

onMounted(() => {
  fetchServers();
  pollTimer = setInterval(() => {
    if (!document.hidden) fetchServers(true);
  }, 5000);
});

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer);
});
</script>

<template>
  <div class="max-w-[1440px] mx-auto space-y-6">
    <!-- Top Fleet Header -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-white">Przegląd ogólny serwerów</h1>
        <p class="text-sm text-slate-400 mt-0.5">
          Zbiorczy status i statystyki wszystkich skonfigurowanych instancji BetterLife. Wybierz serwer, aby przejść do jego panelu.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="bl-btn-secondary" :disabled="isLoading" @click="fetchServers(false)">
          <RefreshCw class="w-3.5 h-3.5" :class="isLoading ? 'animate-spin' : ''" />
          <span>Odśwież</span>
        </button>
        <button
          v-if="state.hasPerm('manage.servers')"
          type="button"
          class="bl-btn-primary"
          @click="openManageInstances"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>Zarządzaj instancjami</span>
        </button>
      </div>
    </div>

    <!-- Single-Surface Fleet Stats Strip -->
    <div class="bg-[#161c2e] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-6 text-xs">
      <div class="flex flex-wrap items-center gap-x-8 gap-y-2.5">
        <div class="flex items-baseline gap-2">
          <span class="text-slate-400">Dodane serwery</span>
          <span class="font-mono text-base font-bold text-white">{{ fleetStats.total }}</span>
          <span class="text-slate-500">
            ({{ fleetStats.online }} online &middot; {{ fleetStats.offline }} wył.)
          </span>
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-slate-400">Gracze online łącznie</span>
          <span class="font-mono text-base font-bold text-[#2C9BFF]">{{ fleetStats.players }}</span>
          <span v-if="fleetStats.slots > 0" class="font-mono text-slate-500">/ {{ fleetStats.slots }}</span>
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-slate-400">Aktywne procesy</span>
          <span class="font-mono text-base font-bold text-emerald-400">{{ fleetStats.alive }}/{{ fleetStats.total }}</span>
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-slate-400">Najdłuższy uptime</span>
          <span class="font-mono text-sm font-semibold text-slate-200">
            {{ fleetStats.maxUptime > 0 ? msToShortDuration(fleetStats.maxUptime, { units: ['d', 'h', 'm'], delimiter: ' ' }) : '--' }}
          </span>
        </div>
      </div>

      <span class="text-[11px] font-mono text-emerald-400">
        LIVE &middot; {{ lastUpdated ? lastUpdated.toLocaleTimeString('pl-PL') : 'synchronizacja' }}
      </span>
    </div>

    <!-- Filter & Search -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="relative w-full md:w-80">
        <Search class="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Szukaj serwera po nazwie, slugu lub profilu..."
          class="bl-input pl-9"
        />
      </div>

      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="f in ([
            { id: 'all', label: `Wszystkie (${servers.length})` },
            { id: 'online', label: `Online (${fleetStats.online})` },
            { id: 'offline', label: `Wyłączone (${fleetStats.offline})` },
            { id: 'setup', label: 'Wymaga konfiguracji' },
          ] as const)"
          :key="f.id"
          type="button"
          class="filter-pill"
          :class="{ active: statusFilter === f.id }"
          @click="statusFilter = f.id"
        >
          {{ f.label }}
        </button>
      </div>
    </div>

    <!-- Empty State -->
    <div v-if="!filteredServers.length" class="bg-[#161c2e] rounded-xl p-12 text-center space-y-2">
      <Server class="w-8 h-8 mx-auto text-slate-600" />
      <div class="text-sm font-semibold text-white">Brak serwerów spełniających kryteria</div>
      <p class="text-xs text-slate-400">Zmień filtr wyszukiwania lub dodaj nową instancję serwera.</p>
    </div>

    <!-- Server Fleet Cards -->
    <div v-else class="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-5">
      <div
        v-for="srv in filteredServers"
        :key="srv.slug"
        class="bg-[#161c2e] rounded-xl p-5 flex flex-col justify-between gap-4 hover:bg-[#192036] transition-colors cursor-pointer"
        @click="openServerRoute(srv, srv.configState === TxConfigState.Setup ? '/server/setup' : '/')"
      >
        <!-- Card Top -->
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2.5">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" :class="getStatusBadge(srv).dot" />
              <h2 class="text-base font-bold text-white truncate">{{ srv.name }}</h2>
            </div>
            <div class="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono text-slate-400">
              <span>/s/{{ srv.slug }}</span>
              <span>&middot;</span>
              <span>{{ srv.dbMode === 'isolated' ? 'Isolated DB' : 'Shared DB' }}</span>
              <span v-if="srv.autoStart" class="text-[#2C9BFF]">&middot; Autostart</span>
            </div>
          </div>

          <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0" :class="getStatusBadge(srv).cls">
            {{ getStatusBadge(srv).label }}
          </span>
        </div>

        <!-- Inline Telemetry Strip -->
        <div class="py-3 border-y border-white/[0.05] space-y-2.5">
          <div class="grid grid-cols-3 gap-3 text-xs">
            <div>
              <div class="text-[11px] text-slate-500">Gracze</div>
              <div class="font-mono font-bold text-white mt-0.5">
                {{ srv.playerCount ?? 0 }}
                <span class="text-slate-500 font-normal">/ {{ srv.playerSlots ?? '∞' }}</span>
              </div>
            </div>
            <div>
              <div class="text-[11px] text-slate-500">Uptime</div>
              <div class="font-mono font-semibold text-slate-200 mt-0.5">
                {{ srv.isChildAlive && srv.uptime > 0 ? msToShortDuration(srv.uptime, { units: ['d', 'h', 'm'], delimiter: ' ' }) : '--' }}
              </div>
            </div>
            <div>
              <div class="text-[11px] text-slate-500">Proces</div>
              <div
                class="font-semibold mt-0.5"
                :class="srv.isChildAlive ? (srv.isIdle ? 'text-amber-300' : 'text-emerald-400') : 'text-slate-400'"
              >
                {{ srv.isChildAlive ? (srv.isIdle ? 'Bezczynny' : 'Aktywny') : 'Zatrzymany' }}
              </div>
            </div>
          </div>

          <div class="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-300"
              :class="srv.status === FxMonitorHealth.PARTIAL ? 'bg-amber-400' : 'bg-[#2C9BFF]'"
              :style="{ width: `${getSlotPercent(srv)}%` }"
            />
          </div>
        </div>

        <!-- Quick Actions Row -->
        <div class="flex flex-wrap items-center justify-between gap-2" @click.stop>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="bl-btn-primary px-3.5 py-1.5"
              @click="openServerRoute(srv, srv.configState === TxConfigState.Setup ? '/server/setup' : '/')"
            >
              <span>{{ srv.configState === TxConfigState.Setup ? 'Konfiguruj' : 'Otwórz' }}</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Gracze"
              class="bl-btn-secondary p-1.5"
              @click="openServerRoute(srv, '/players')"
            >
              <Users class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Konsola Live"
              class="bl-btn-secondary p-1.5"
              @click="openServerRoute(srv, '/server/console')"
            >
              <TerminalSquare class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Ustawienia"
              class="bl-btn-secondary p-1.5"
              @click="openServerRoute(srv, '/settings')"
            >
              <Settings class="w-3.5 h-3.5" />
            </button>
          </div>

          <div v-if="state.hasPerm('control.server') && srv.configState === TxConfigState.Ready" class="flex items-center gap-1">
            <button
              v-if="!srv.isChildAlive"
              type="button"
              title="Uruchom serwer"
              :disabled="busySlugs[srv.slug]"
              class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 transition-colors inline-flex items-center gap-1"
              @click="controlServer(srv, 'start')"
            >
              <Play class="w-3.5 h-3.5" />
              <span>Start</span>
            </button>
            <template v-else>
              <button
                type="button"
                title="Restartuj serwer"
                :disabled="busySlugs[srv.slug]"
                class="p-1.5 rounded-lg text-amber-300 hover:bg-white/5 transition-colors"
                @click="controlServer(srv, 'restart')"
              >
                <RotateCcw class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Zatrzymaj serwer"
                :disabled="busySlugs[srv.slug]"
                class="p-1.5 rounded-lg text-red-400 hover:bg-white/5 transition-colors"
                @click="controlServer(srv, 'stop')"
              >
                <Power class="w-3.5 h-3.5" />
              </button>
            </template>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
