<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  Film,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-vue-next';
import { ApiTimeout, useBackendApi } from '../../composables/useApi';
import { useBlAdmin } from '../../composables/useBlAdmin';
import { msToDuration, tsToLocaleDateTimeString } from '../../utils/dateTime';
import type { BlAdminEvidenceItem } from '@shared/blAdminTypes';
import type { PlayersStatsResp, PlayersTablePlayerType, PlayersTableSearchResp } from '@shared/playerApiTypes';

const state = usePanelState();
const bl = useBlAdmin();
const { callApi } = useBackendApi();

type PlayersTab = 'registry' | 'db' | 'online' | 'watchlist' | 'reports' | 'evidence';
const activeTab = ref<PlayersTab>('registry');

const onlineSearch = ref('');
const anomalyFilter = ref<'all' | 'watched' | 'bucket' | 'cash' | 'speed' | 'state' | 'ping'>('all');

const newWatchMode = ref<'online' | 'discord'>('online');
const newWatchServerId = ref<number | ''>('');
const newWatchDiscord = ref('');
const newWatchReason = ref('');

const dbQuery = ref('');
const dbResults = ref<any[]>([]);
const isDbSearching = ref(false);

const stats = ref<Exclude<PlayersStatsResp, { error: string }> | null>(null);
const regPlayers = ref<PlayersTablePlayerType[]>([]);
const hasReachedEnd = ref(false);
const isRegLoading = ref(false);
const regSearchValue = ref('');
const regSearchType = ref('playerName');
const sortKey = ref<'tsJoined' | 'tsLastConnection' | 'playTime'>('tsJoined');

const lightboxItem = ref<BlAdminEvidenceItem | null>(null);

const unresolvedReports = computed(() => bl.reports.value.filter((r) => !r.resolved));
const onlineSuspectsCount = computed(() => bl.watchlist.value.filter((w) => w.online).length);

const filteredOnline = computed(() => {
  const q = onlineSearch.value.trim().toLowerCase();
  const base = bl.onlineTelemetry.value.length
    ? bl.onlineTelemetry.value
    : state.playersList.value.map((p) => ({
        serverId: p.netid,
        name: p.displayName,
        discordId: null as string | null,
        cid: null as number | null,
        charName: p.pureName,
        health: 200,
        maxHealth: 200,
        armor: 0,
        maxArmor: 100,
        ping: 0,
        bucket: 0,
        coords: { x: 0, y: 0, z: 0 },
        heading: 0,
        speed: 0,
        statusLabel: 'Online',
        handcuffed: false,
        dead: false,
        bagOnHead: false,
        adminInvisible: false,
        weaponHash: 0,
        activeDuty: null,
        cash: 0,
        bankBalance: null as number | null,
        vehicle: null,
        watchData: bl.watchedServerIds.value.get(p.netid) || null,
      }));

  return base
    .filter((p) => {
      if (anomalyFilter.value === 'watched' && !p.watchData) return false;
      if (anomalyFilter.value === 'bucket' && p.bucket === 0) return false;
      if (anomalyFilter.value === 'cash' && p.cash < 100000) return false;
      if (anomalyFilter.value === 'speed' && p.speed < 250) return false;
      if (anomalyFilter.value === 'state' && !p.dead && !p.handcuffed && !p.bagOnHead) return false;
      if (anomalyFilter.value === 'ping' && p.ping < 160) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.charName || '').toLowerCase().includes(q) ||
        String(p.serverId).includes(q) ||
        (p.discordId || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aScore = (a.watchData ? 10 : 0) + (a.bucket !== 0 ? 4 : 0) + (a.speed >= 250 ? 3 : 0);
      const bScore = (b.watchData ? 10 : 0) + (b.bucket !== 0 ? 4 : 0) + (b.speed >= 250 ? 3 : 0);
      return bScore - aScore || a.serverId - b.serverId;
    });
});

function getRiskFlags(p: any) {
  const flags: { label: string; cls: string }[] = [];
  if (p.watchData) flags.push({ label:'Obserwowany', cls:'bg-pink-500/15 text-pink-300 -pink-500/30'});
  if (p.bucket !== 0) flags.push({ label: `Bucket ${p.bucket}`, cls:'bg-purple-500/15 text-purple-300 -purple-500/30'});
  if (p.speed >= 250) flags.push({ label: `${p.speed} km/h`, cls:'bg-red-500/15 text-red-300 -red-500/30'});
  if (p.cash >= 100000) flags.push({ label: `$${Math.round(p.cash / 1000)}k`, cls:'bg-amber-500/15 text-amber-300 -amber-500/30'});
  if (p.ping >= 160) flags.push({ label: `${p.ping} ms`, cls:'bg-orange-500/15 text-orange-300 -orange-500/30'});
  if (p.handcuffed) flags.push({ label:'Zakuty', cls:'bg-cyan-500/15 text-cyan-300 -cyan-500/30'});
  if (p.bagOnHead) flags.push({ label:'Worek', cls:'bg-pink-500/15 text-pink-300 -pink-500/30'});
  if (p.dead) flags.push({ label:'BW', cls:'bg-red-500/15 text-red-300 -red-500/30'});
  return flags;
}

function openOnlineCard(serverId: number, initialTab?: 'live' | 'characters' | 'inventory' | 'blactions' | 'info' | 'ban') {
  state.openPlayerModal({
    mutex: state.serverMutex.value || 'current',
    netid: serverId,
    initialTab,
  });
}

function openDbCard(row: any) {
  if (row.onlineServerId) {
    openOnlineCard(row.onlineServerId, 'characters');
  } else {
    state.openPlayerModal({
      discordId: row.discordId,
      cid: row.cid,
      displayName: row.fullName || row.discordId,
      initialTab: 'characters',
    });
  }
}

async function addWatchSuspect() {
  if (newWatchMode.value === 'online') {
    if (!newWatchServerId.value) return;
    await bl.setWatchlist({ serverId: Number(newWatchServerId.value), enabled: true, reason: newWatchReason.value.trim() });
    newWatchServerId.value = '';
  } else {
    if (!newWatchDiscord.value.trim()) return;
    await bl.setWatchlist({ discordId: newWatchDiscord.value.trim(), enabled: true, reason: newWatchReason.value.trim() });
    newWatchDiscord.value = '';
  }
  newWatchReason.value = '';
}

function removeWatchSuspect(discordId: string) {
  state.openConfirm({
    title: 'Usuń z listy podejrzanych',
    message: `Zdjąć obserwację dla konta ${discordId}?`,
    confirmLabel: 'Usuń',
    onConfirm: () => bl.setWatchlist({ discordId, enabled: false }),
  });
}

async function searchDb() {
  isDbSearching.value = true;
  const resp = await callApi<any>({
    method: 'GET',
    path: '/blAdmin/db/search',
    queryParams: { q: dbQuery.value.trim() },
    timeout: ApiTimeout.MEDIUM,
  });
  isDbSearching.value = false;
  if (resp?.ok && Array.isArray(resp.results)) {
    dbResults.value = resp.results;
  } else if (resp?.error) {
    state.addToast({ type: 'error', message: resp.error });
  }
}

async function fetchStats() {
  const res = await callApi<PlayersStatsResp>({ method: 'GET', path: '/player/stats' });
  if (res && !('error' in res)) stats.value = res;
}

async function fetchRegPlayers(reset = false) {
  isRegLoading.value = true;
  try {
    const queryParams: Record<string, string | number | boolean> = {
      sortingKey: sortKey.value,
      sortingDesc: true,
    };
    if (regSearchValue.value.trim()) {
      queryParams.searchValue = regSearchValue.value.trim();
      queryParams.searchType = regSearchType.value;
    }
    if (!reset && regPlayers.value.length) {
      const last = regPlayers.value[regPlayers.value.length - 1];
      queryParams.offsetParam = last[sortKey.value];
      queryParams.offsetLicense = last.license;
    }
    const res = await callApi<PlayersTableSearchResp>({ method: 'GET', path: '/player/search', queryParams });
    if (res && !('error' in res)) {
      hasReachedEnd.value = res.hasReachedEnd;
      regPlayers.value = reset ? res.players : [...regPlayers.value, ...res.players];
    }
  } finally {
    isRegLoading.value = false;
  }
}

function refreshAll() {
  if (!state.globalStatus.value || state.globalStatus.value.runner?.isChildAlive) {
    bl.fetchOverview();
  }
  fetchStats();
  fetchRegPlayers(true);
  if (activeTab.value === 'db') searchDb();
}

function switchTab(tab: PlayersTab) {
  activeTab.value = tab;
  if (tab === 'db' && !dbResults.value.length) searchDb();
  if (tab === 'registry' && !regPlayers.value.length) fetchRegPlayers(true);
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && lightboxItem.value) lightboxItem.value = null;
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
  if (!state.globalStatus.value || state.globalStatus.value.runner?.isChildAlive) {
    bl.fetchOverview();
  }
  fetchStats();
  fetchRegPlayers(true);
});
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
 <div class="space-y-6">
    <!-- Clean R2 Header + Stats Strip -->
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Gracze i Moderacja</h1>
 <p class="text-sm text-slate-400 mt-0.5">
          Kliknij dowolnego gracza, aby otworzyć pełną kartę &middot; Kont w bazie:
          <span class="font-mono font-medium text-slate-200">{{ stats?.total?.toLocaleString() || '—' }}</span>
        </p>
      </div>
      <button
        type="button"
 class="bl-btn-secondary"
        :disabled="bl.isOverviewLoading.value"
        @click="refreshAll"
      >
 <RefreshCw class="w-4 h-4" :class="bl.isOverviewLoading.value ? 'animate-spin':''" />
        <span>Odśwież dane</span>
      </button>
    </div>

    <div
      v-if="bl.bridgeError.value"
 class="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-500/10 text-xs text-amber-200"
    >
 <div class="flex items-center gap-2.5">
 <AlertTriangle class="w-4 h-4 text-amber-400 shrink-0" />
        <span>{{ bl.bridgeError.value }}</span>
      </div>
 <button type="button" class="filter-pill" @click="refreshAll">Ponów</button>
    </div>

    <!-- R2 Sub-Tabs -->
 <div class="flex flex-wrap items-center gap-2 pb-3">
      <button
        v-for="tab in ([
          { id: 'registry', label: `Wszyscy w bazie${stats?.total ? ` (${stats.total})` : ''}` },
          { id: 'db', label: 'Baza Postaci (FiveM)' },
          { id: 'online', label: `Online (${filteredOnline.length})` },
          { id: 'watchlist', label: `Podejrzani (${bl.watchlist.value.length})` },
          { id: 'reports', label: `Zgłoszenia (${unresolvedReports.length})` },
          { id: 'evidence', label: `Dowody (${bl.evidence.value.length})` },
        ] as const)"
        :key="tab.id"
        type="button"
 class="filter-pill"
 :class="{ active: activeTab === tab.id }"
        @click="switchTab(tab.id)"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- ==================== TAB 1: ONLINE PLAYERS ==================== -->
 <div v-if="activeTab === 'online'" class="space-y-4">
 <div class="flex flex-wrap items-center justify-between gap-3">
 <div class="relative w-full md:w-80">
 <Search class="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="onlineSearch"
            type="text"
            placeholder="Szukaj po nicku, postaci, ID lub Discord..."
 class="bl-input pl-9"
          />
        </div>
 <div class="flex flex-wrap gap-1.5">
          <button
            v-for="f in ([
              { id: 'all', label: 'Wszyscy' },
              { id: 'watched', label: 'Obserwowani' },
              { id: 'bucket', label: 'Inny Bucket' },
              { id: 'speed', label: '> 250 km/h' },
              { id: 'cash', label: 'Gotówka > 100k' },
              { id: 'state', label: 'BW / Zakuty / Worek' },
              { id: 'ping', label: 'Wysoki ping' },
            ] as const)"
            :key="f.id"
            type="button"
 class="filter-pill text-xs"
 :class="{ active: anomalyFilter === f.id }"
            @click="anomalyFilter = f.id"
          >
            {{ f.label }}
          </button>
        </div>
      </div>

 <div class="bg-[#161c2e] rounded-xl overflow-hidden">
 <div class="overflow-x-auto">
 <table class="w-full text-sm text-left">
 <thead class="border-b border-white/[0.06] text-xs font-semibold text-slate-400">
              <tr>
 <th class="px-4 py-3">Gracz / Postać</th>
 <th class="px-4 py-3">Status & Flagi</th>
 <th class="px-4 py-3">Praca / Gotówka</th>
 <th class="px-4 py-3">HP / Ping / Bucket</th>
 <th class="px-4 py-3 text-right">Akcje</th>
              </tr>
            </thead>
 <tbody class="divide-y divide-white/5">
              <tr v-if="!filteredOnline.length">
 <td colspan="5" class="px-4 py-12 text-center text-slate-500">
                  Brak graczy spełniających wybrane kryteria.
                </td>
              </tr>
              <tr
                v-for="p in filteredOnline"
                :key="p.serverId"
 class="hover:bg-white/[0.03] transition-colors cursor-pointer"
                @click="openOnlineCard(p.serverId)"
              >
 <td class="px-4 py-3">
 <div class="flex items-center gap-3">
                    <div
 class="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0"
 :class="
                        p.watchData
                          ? 'bg-pink-500/15 -pink-500/40 text-pink-300'
                          :'bg-[#1e263d] text-[#2C9BFF]'
                      "
                    >
                      #{{ p.serverId }}
                    </div>
 <div class="min-w-0">
 <div class="font-semibold text-white truncate">
                        {{ p.name }}
 <span v-if="p.charName" class="text-slate-400 font-normal">&middot; {{ p.charName }}</span>
                      </div>
 <div class="text-xs font-mono text-slate-500 truncate">
                        {{ p.discordId || 'brak Discord ID' }}
                        <span v-if="p.cid"> &middot; CID #{{ p.cid }}</span>
                      </div>
                    </div>
                  </div>
                </td>

 <td class="px-4 py-3">
 <div class="flex flex-wrap gap-1.5">
                    <span
                      v-for="(fl, i) in getRiskFlags(p)"
                      :key="i"
 class="px-2 py-0.5 rounded-full text-[11px] font-medium"
 :class="fl.cls"
                    >
                      {{ fl.label }}
                    </span>
 <span v-if="!getRiskFlags(p).length" class="text-xs text-slate-500">Czysty</span>
                  </div>
                </td>

 <td class="px-4 py-3 text-xs">
 <div class="text-slate-200 font-medium">
                    {{ (typeof p.activeDuty === 'object' ? p.activeDuty?.label || p.activeDuty?.index : p.activeDuty) || 'Cywil / Brak służby' }}
                  </div>
 <div class="text-slate-400 font-mono mt-0.5">
                    Gotówka: ${{ p.cash.toLocaleString() }}
                    <span v-if="p.vehicle"> &middot; {{ p.vehicle.plate || p.vehicle.model }}</span>
                  </div>
                </td>

 <td class="px-4 py-3 text-xs font-mono text-slate-300">
                  <div>HP {{ p.health }}/{{ p.maxHealth }} &middot; AP {{ p.armor }}</div>
 <div class="text-slate-500 mt-0.5">{{ p.ping }} ms &middot; Bucket {{ p.bucket }}</div>
                </td>

 <td class="px-4 py-3 text-right" @click.stop>
 <div class="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      title="Podgląd Live WebRTC"
 class="p-2 rounded-lg bg-pink-500/10 hover:bg-pink-500/20 text-pink-300 transition-colors"
                      @click="bl.startLiveStream(p.serverId, p.name, true)"
                    >
 <Radio class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Zrób Screenshot"
 class="p-2 rounded-lg bg-white/5 hover:bg-[#2C9BFF]/15 text-slate-300 hover:text-[#2C9BFF] transition-colors"
                      @click="bl.captureScreenshot(p.serverId, 0.85)"
                    >
 <Camera class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Nagraj klip 10s"
 class="p-2 rounded-lg bg-white/5 hover:bg-indigo-500/20 text-slate-300 hover:text-indigo-300 transition-colors"
                      @click="bl.captureVideo(p.serverId, 10)"
                    >
 <Film class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
 class="bl-btn-primary ml-1"
                      @click="openOnlineCard(p.serverId)"
                    >
                      Karta
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ==================== TAB 2: WATCHLIST ==================== -->
 <div v-else-if="activeTab === 'watchlist'" class="space-y-4">
 <div class="bg-[#161c2e] rounded-xl p-5 space-y-4">
 <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
 <h2 class="text-sm font-semibold text-white">Dodaj osobę do listy obserwowanych</h2>
 <p class="text-xs text-slate-400">Synchronizacja dwukierunkowa z bazą MySQL (`bl_admin_watchlist`)</p>
          </div>
 <div class="flex gap-1.5">
            <button
              type="button"
 class="filter-pill text-xs"
 :class="{ active: newWatchMode === 'online'}"
              @click="newWatchMode = 'online'"
            >
              Po ID Online
            </button>
            <button
              type="button"
 class="filter-pill text-xs"
 :class="{ active: newWatchMode === 'discord'}"
              @click="newWatchMode = 'discord'"
            >
              Po Discord ID
            </button>
          </div>
        </div>

 <form class="flex flex-wrap gap-3" @submit.prevent="addWatchSuspect">
          <input
            v-if="newWatchMode === 'online'"
            v-model.number="newWatchServerId"
            type="number"
            min="1"
            placeholder="ID serwera (np. 12)"
 class="bl-input w-44"
          />
          <input
            v-else
            v-model="newWatchDiscord"
            type="text"
            placeholder="discord:1234567890..."
 class="bl-input w-64 font-mono"
          />
          <input
            v-model="newWatchReason"
            type="text"
            placeholder="Powód obserwacji..."
 class="bl-input flex-1 min-w-[240px]"
          />
 <button type="submit" class="bl-btn-primary">Dodaj do obserwacji</button>
        </form>
      </div>

 <div class="bg-[#161c2e] rounded-xl overflow-hidden">
 <div class="overflow-x-auto">
 <table class="w-full text-sm text-left">
 <thead class="border-b border-white/[0.06] text-xs font-semibold text-slate-400">
              <tr>
 <th class="px-4 py-3">Podejrzany</th>
 <th class="px-4 py-3">Powód</th>
 <th class="px-4 py-3">Dodał</th>
 <th class="px-4 py-3">Status</th>
 <th class="px-4 py-3 text-right">Akcje</th>
              </tr>
            </thead>
 <tbody class="divide-y divide-white/5">
              <tr v-if="!bl.watchlist.value.length">
 <td colspan="5" class="px-4 py-10 text-center text-slate-500">Lista obserwowanych jest pusta.</td>
              </tr>
              <tr
                v-for="w in bl.watchlist.value"
                :key="w.discordId"
 class="hover:bg-white/[0.03] transition-colors cursor-pointer"
                @click="
                  w.online && w.serverId
                    ? openOnlineCard(w.serverId, 'live')
                    : state.openPlayerModal({ discordId: w.discordId, displayName: w.telemetry?.name || w.sampleCharName || w.discordId, initialTab: 'characters' })
                "
              >
 <td class="px-4 py-3">
 <div class="font-semibold text-white">{{ w.telemetry?.name || w.sampleCharName || w.discordId }}</div>
 <div class="text-xs font-mono text-slate-500">{{ w.discordId }} &middot; {{ w.charactersCount }} postaci</div>
                </td>
 <td class="px-4 py-3 text-slate-300">{{ w.reason || '—'}}</td>
 <td class="px-4 py-3 text-xs text-slate-400">{{ w.markedByName || w.markedBy || '—'}}</td>
 <td class="px-4 py-3">
                  <span
                    v-if="w.online && w.serverId"
 class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300"
                  >
                    Online #{{ w.serverId }}
                  </span>
                  <span
                    v-else
 class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/5 text-slate-400"
                  >
                    Offline
                  </span>
                </td>
 <td class="px-4 py-3 text-right" @click.stop>
 <div class="inline-flex items-center gap-1.5">
                    <button
                      v-if="w.online && w.serverId"
                      type="button"
 class="bl-btn-secondary"
                      @click="bl.startLiveStream(w.serverId, w.telemetry?.name || w.sampleCharName || w.discordId, true)"
                    >
                      Live
                    </button>
                    <button
                      type="button"
 class="bl-btn-danger"
                      @click="removeWatchSuspect(w.discordId)"
                    >
 <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ==================== TAB 3: DATABASE CHARACTERS ==================== -->
 <div v-else-if="activeTab === 'db'" class="space-y-4">
 <form class="flex flex-wrap gap-3" @submit.prevent="searchDb">
 <div class="relative flex-1 min-w-[260px]">
 <Search class="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="dbQuery"
            type="text"
            placeholder="Imię, nazwisko, CID, Discord ID, nr tablicy lub numer konta bankowego..."
 class="bl-input pl-9"
          />
        </div>
 <button type="submit" class="bl-btn-primary" :disabled="isDbSearching">
 <Loader2 v-if="isDbSearching" class="w-4 h-4 animate-spin" />
          <span>Szukaj w bazie</span>
        </button>
      </form>

 <div class="bg-[#161c2e] rounded-xl overflow-hidden">
 <div class="overflow-x-auto">
 <table class="w-full text-sm text-left">
 <thead class="border-b border-white/[0.06] text-xs font-semibold text-slate-400">
              <tr>
 <th class="px-4 py-3">Postać / CID</th>
 <th class="px-4 py-3">Discord ID</th>
 <th class="px-4 py-3">Gotówka / Czas gry</th>
 <th class="px-4 py-3">Status</th>
 <th class="px-4 py-3 text-right">Akcje</th>
              </tr>
            </thead>
 <tbody class="divide-y divide-white/5">
              <tr v-if="!dbResults.length">
 <td colspan="5" class="px-4 py-10 text-center text-slate-500">
                  Wpisz frazę lub naciśnij "Szukaj w bazie", aby zobaczyć postaci.
                </td>
              </tr>
              <tr
                v-for="row in dbResults"
                :key="row.cid"
 class="hover:bg-white/[0.03] transition-colors cursor-pointer"
                @click="openDbCard(row)"
              >
 <td class="px-4 py-3">
 <div class="font-semibold text-white">{{ row.fullName }}</div>
 <div class="text-xs font-mono text-slate-500">CID #{{ row.cid }}</div>
                </td>
 <td class="px-4 py-3 text-xs font-mono text-slate-300">{{ row.discordId }}</td>
 <td class="px-4 py-3 text-xs font-mono text-slate-300">
                  {{ Math.round((row.playtime || 0) / 60) }}h
 <span v-if="row.isWatched" class="ml-1.5 text-pink-300">OBS</span>
                </td>
 <td class="px-4 py-3">
                  <span
                    v-if="row.onlineServerId"
 class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300"
                  >
                    Online #{{ row.onlineServerId }}
                  </span>
                  <span
                    v-else
 class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/5 text-slate-400"
                  >
                    Offline
                  </span>
                </td>
 <td class="px-4 py-3 text-right" @click.stop>
 <button type="button" class="bl-btn-primary" @click="openDbCard(row)">
                    Otwórz kartę
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ==================== TAB 4: TXADMIN REGISTRY ==================== -->
 <div v-else-if="activeTab === 'registry'" class="space-y-4">
 <form class="flex flex-wrap items-center gap-3" @submit.prevent="fetchRegPlayers(true)">
        <BlSelect
          v-model="regSearchType"
          button-class="w-44"
          :options="[
            { value: 'playerName', label: 'Nazwa gracza' },
            { value: 'playerIds', label: 'Identifier (license/discord)' },
            { value: 'playerNotes', label: 'Notatka' },
          ]"
        />
 <input v-model="regSearchValue" type="text" placeholder="Wpisz szukany ciąg..." class="bl-input flex-1 min-w-[240px]" />
        <BlSelect
          v-model="sortKey"
          button-class="w-48"
          :options="[
            { value: 'tsJoined', label: 'Ostatnie dołączenie' },
            { value: 'tsLastConnection', label: 'Data ostatniej sesji' },
            { value: 'playTime', label: 'Łączny czas gry' },
          ]"
          @change="fetchRegPlayers(true)"
        />
 <button type="submit" class="bl-btn-primary" :disabled="isRegLoading">Szukaj</button>
      </form>

 <div class="bg-[#161c2e] rounded-xl overflow-hidden">
 <div class="overflow-x-auto">
 <table class="w-full text-sm text-left">
 <thead class="border-b border-white/[0.06] text-xs font-semibold text-slate-400">
              <tr>
 <th class="px-4 py-3">Gracz</th>
 <th class="px-4 py-3">Status</th>
 <th class="px-4 py-3">Czas gry</th>
 <th class="px-4 py-3">Pierwsze dołączenie</th>
 <th class="px-4 py-3">Ostatnia aktywność</th>
 <th class="px-4 py-3">Whitelist</th>
              </tr>
            </thead>
 <tbody class="divide-y divide-white/5">
              <tr v-if="!regPlayers.length">
 <td colspan="6" class="px-4 py-10 text-center text-slate-500">
                  {{ isRegLoading ? 'Ładowanie listy wszystkich graczy...' : 'Brak wpisów w bazie graczy.' }}
                </td>
              </tr>
              <tr
                v-for="p in regPlayers"
                :key="p.license"
 class="hover:bg-white/[0.03] transition-colors cursor-pointer"
                @click="state.openPlayerModal({ license: p.license })"
              >
 <td class="px-4 py-3">
 <div class="font-semibold text-white">{{ p.displayName }}</div>
 <div class="text-xs font-mono text-slate-500">{{ p.license }}</div>
                </td>
 <td class="px-4 py-3">
                  <span
                    class="px-2.5 py-0.5 rounded-full text-xs font-medium"
                    :class="p.isOnline ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-slate-400'"
                  >
                    {{ p.isOnline ? 'Online' : 'Offline' }}
                  </span>
                </td>
 <td class="px-4 py-3 text-xs font-mono text-slate-300">{{ msToDuration(p.playTime * 60_000) }}</td>
 <td class="px-4 py-3 text-xs text-slate-400">{{ tsToLocaleDateTimeString(p.tsJoined) }}</td>
 <td class="px-4 py-3 text-xs text-slate-400">{{ tsToLocaleDateTimeString(p.tsLastConnection) }}</td>
 <td class="px-4 py-3">
                  <span
 class="px-2.5 py-0.5 rounded-full text-xs font-medium"
 :class="p.tsWhitelisted ? 'bg-emerald-500/15 text-emerald-300':'bg-white/5 text-slate-400'"
                  >
                    {{ p.tsWhitelisted ? 'Aktywna' : 'Brak' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
 <div v-if="!hasReachedEnd && regPlayers.length" class="p-3 text-center">
 <button type="button" class="bl-btn-secondary" :disabled="isRegLoading" @click="fetchRegPlayers(false)">
            Załaduj więcej kont
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== TAB 5: REPORTS ==================== -->
 <div v-else-if="activeTab === 'reports'" class="space-y-3">
 <div v-if="!bl.reports.value.length" class="bg-[#161c2e] rounded-xl p-10 text-center text-sm text-slate-500">
        Brak aktywnych zgłoszeń graczy.
      </div>
      <div
        v-for="r in bl.reports.value"
        :key="r.reportId"
 class="bg-[#161c2e] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
      >
 <div class="min-w-0 space-y-1">
 <div class="flex flex-wrap items-center gap-2">
 <span class="font-mono text-xs text-[#2C9BFF]">#{{ r.reportId }}</span>
 <span class="font-semibold text-white">{{ r.author?.userInfo?.username || 'Zgłoszenie gracza'}}</span>
            <span
 class="px-2 py-0.5 rounded-full text-xs font-medium"
 :class="r.resolved ? 'bg-emerald-500/15 text-emerald-300': r.claimedBy ? 'bg-amber-500/15 text-amber-300':'bg-red-500/15 text-red-300'"
            >
              {{ r.resolved ? 'Zamknięte' : r.claimedBy ? `Przejęte (${r.claimedBy})` : 'Oczekuje' }}
            </span>
          </div>
 <p class="text-sm text-slate-300">{{ r.message }}</p>
 <div class="text-xs text-slate-500">
            Zgłaszający: {{ r.author?.userInfo?.username || '—' }} (ID #{{ r.author?.serverId || '?' }})
            &middot; {{ r.created }}
          </div>
        </div>
 <div class="flex flex-wrap items-center gap-2">
          <button
            v-if="r.author?.serverId"
            type="button"
 class="bl-btn-secondary"
            @click="openOnlineCard(r.author.serverId, 'live')"
          >
            Karta zgłaszającego
          </button>
          <button
            v-if="!r.claimedBy && !r.resolved"
            type="button"
 class="bl-btn-primary"
            @click="bl.claimReport(r.reportId)"
          >
 <UserCheck class="w-3.5 h-3.5" />
            <span>Przejmij</span>
          </button>
          <button
            v-if="!r.resolved"
            type="button"
 class="bl-btn-secondary !text-emerald-300"
            @click="bl.resolveReport(r.reportId)"
          >
 <CheckCircle2 class="w-3.5 h-3.5" />
            <span>Zamknij</span>
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== TAB 6: EVIDENCE ==================== -->
 <div v-else-if="activeTab === 'evidence'" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <div
        v-if="!bl.evidence.value.length"
 class="col-span-full bg-[#161c2e] rounded-xl p-10 text-center text-sm text-slate-500"
      >
        Brak zapisanych screenshotów ani nagrań dowodowych.
      </div>
      <div
        v-for="ev in bl.evidence.value"
        :key="ev.id"
 class="bg-[#161c2e] rounded-xl overflow-hidden flex flex-col cursor-pointer transition-colors"
        @click="lightboxItem = ev"
      >
 <div class="aspect-video bg-black flex items-center justify-center overflow-hidden">
 <video v-if="ev.kind === 'video'" :src="ev.url" class="w-full h-full object-cover" muted />
 <img v-else :src="ev.url" class="w-full h-full object-cover" loading="lazy" />
        </div>
 <div class="p-3.5 flex items-center justify-between gap-2 text-xs">
 <div class="min-w-0">
 <div class="font-semibold text-white truncate">{{ ev.targetName }}</div>
 <div class="text-slate-400 truncate">{{ ev.capturedBy }} &middot; {{ new Date(ev.capturedAt).toLocaleString('pl-PL') }}</div>
          </div>
          <a
            :href="ev.url"
            target="_blank"
 class="p-1.5 rounded-lg bg-white/5 text-slate-300 hover:text-white"
            @click.stop
          >
 <ExternalLink class="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>

    <!-- Evidence Lightbox Modal (NO backdrop dismissal) -->
 <div v-if="lightboxItem" class="fixed inset-0 z-[8000] bg-black/85 flex items-center justify-center p-4">
 <div class="w-full max-w-5xl bg-[#131826] rounded-2xl overflow-hidden shadow-2xl">
 <div class="flex items-center justify-between px-5 py-3.5 bg-[#111625]">
 <div class="text-sm font-semibold text-white">
            {{ lightboxItem.targetName }} — {{ lightboxItem.capturedBy }}
          </div>
          <button
            type="button"
 class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
            @click="lightboxItem = null"
          >
 <X class="w-5 h-5" />
          </button>
        </div>
 <div class="p-4 bg-black flex items-center justify-center max-h-[75vh]">
 <video v-if="lightboxItem.kind === 'video'" :src="lightboxItem.url" controls autoplay class="max-h-[70vh] w-full rounded-lg" />
 <img v-else :src="lightboxItem.url" class="max-h-[70vh] w-auto object-contain rounded-lg" />
        </div>
      </div>
    </div>
  </div>
</template>
