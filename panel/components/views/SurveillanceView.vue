<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  Camera,
  Database,
  Eye,
  Film,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-vue-next';
import { useBlAdmin } from '../../composables/useBlAdmin';
import { usePanelState } from '../../composables/usePanelState';
import type { BlAdminEvidenceItem } from '@shared/blAdminTypes';

const state = usePanelState();
const bl = useBlAdmin();

const activeTab = ref<'watchlist' | 'radar' | 'reports' | 'evidence'>('watchlist');
const newWatchMode = ref<'online' | 'discord'>('online');
const newWatchServerId = ref<number | ''>('');
const newWatchDiscord = ref('');
const newWatchReason = ref('');
const radarFilter = ref<'all' | 'watched' | 'bucket' | 'cash' | 'speed' | 'state' | 'ping'>('all');
const radarSearch = ref('');
const lightboxItem = ref<BlAdminEvidenceItem | null>(null);

const onlineSuspects = computed(() => bl.watchlist.value.filter((w) => w.online));
const unresolvedReports = computed(() => bl.reports.value.filter((r) => !r.resolved));

const filteredTelemetry = computed(() => {
  const q = radarSearch.value.trim().toLowerCase();
  return bl.onlineTelemetry.value
    .filter((p) => {
      if (radarFilter.value === 'watched' && !p.watchData) return false;
      if (radarFilter.value === 'bucket' && p.bucket === 0) return false;
      if (radarFilter.value === 'cash' && p.cash < 100000) return false;
      if (radarFilter.value === 'speed' && p.speed < 250) return false;
      if (radarFilter.value === 'state' && !p.dead && !p.handcuffed && !p.bagOnHead) return false;
      if (radarFilter.value === 'ping' && p.ping < 160) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.charName || '').toLowerCase().includes(q) ||
        String(p.serverId).includes(q) ||
        (p.discordId || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aScore = (a.watchData ? 10 : 0) + (a.bucket !== 0 ? 4 : 0) + (a.speed > 250 ? 3 : 0) + (a.dead || a.handcuffed ? 2 : 0);
      const bScore = (b.watchData ? 10 : 0) + (b.bucket !== 0 ? 4 : 0) + (b.speed > 250 ? 3 : 0) + (b.dead || b.handcuffed ? 2 : 0);
      return bScore - aScore || a.serverId - b.serverId;
    });
});

function getRiskFlags(p: (typeof bl.onlineTelemetry.value)[number]) {
  const flags: { label: string; cls: string }[] = [];
  if (p.watchData) flags.push({ label: 'OBSERWACJA', cls: 'bg-[#F53CA5]/15 text-[#F53CA5]' });
  if (p.bucket !== 0) flags.push({ label: `BUCKET ${p.bucket}`, cls: 'bg-purple-500/15 text-purple-300' });
  if (p.speed >= 250) flags.push({ label: `${p.speed} KM/H`, cls: 'bg-red-500/15 text-red-400' });
  if (p.cash >= 100000) flags.push({ label: `$${Math.round(p.cash / 1000)}k GOTÓWKI`, cls: 'bg-amber-500/15 text-amber-300' });
  if (p.ping >= 160) flags.push({ label: `${p.ping}ms`, cls: 'bg-orange-500/15 text-orange-300' });
  if (p.handcuffed) flags.push({ label: 'ZAKUTY', cls: 'bg-cyan-500/15 text-cyan-300' });
  if (p.bagOnHead) flags.push({ label: 'WOREK', cls: 'bg-pink-500/15 text-pink-300' });
  return flags;
}

async function addWatchSuspect() {
  if (newWatchMode.value === 'online') {
    if (!newWatchServerId.value) return;
    await bl.setWatchlist({
      serverId: Number(newWatchServerId.value),
      enabled: true,
      reason: newWatchReason.value.trim(),
    });
    newWatchServerId.value = '';
  } else {
    if (!newWatchDiscord.value.trim()) return;
    await bl.setWatchlist({
      discordId: newWatchDiscord.value.trim(),
      enabled: true,
      reason: newWatchReason.value.trim(),
    });
    newWatchDiscord.value = '';
  }
  newWatchReason.value = '';
}

function removeWatchSuspect(discordId: string) {
  state.openConfirm({
    title: 'Usuń z listy podejrzanych',
    message: `Czy na pewno chcesz zdjąć oznaczenie szczególnej obserwacji dla konta ${discordId}?`,
    confirmLabel: 'Usuń oznaczenie',
    onConfirm: () => bl.setWatchlist({ discordId, enabled: false }),
  });
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && lightboxItem.value) {
    lightboxItem.value = null;
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
  bl.fetchOverview();
});
onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown);
});
</script>

<template>
 <div class="space-y-6">
    <!-- Top Header -->
 <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
 <div class="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#00AAFF]">
          OBSERWACJA &amp; NADZÓR
        </div>
 <h1 class="text-2xl font-extrabold uppercase tracking-tight text-white mt-0.5">
          Podejrzani i Podgląd Live
        </h1>
      </div>
      <button
        type="button"
        title="Odśwież telemetrię"
 class="p-2.5 bg-white/[0.04] hover:bg-white/[0.09] text-white/70 hover:text-[#00AAFF] transition-colors"
        :disabled="bl.isOverviewLoading.value"
        @click="bl.fetchOverview()"
      >
 <RefreshCw class="w-4 h-4" :class="bl.isOverviewLoading.value ? 'animate-spin':''" />
      </button>
    </div>

    <div
      v-if="bl.bridgeError.value"
 class="bg-amber-500/10 -2 px-4 py-3 text-xs text-amber-300"
    >
      {{ bl.bridgeError.value }}
    </div>

    <!-- Clean Metrics Strip (borderless tonal blocks) -->
 <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
 <div class="bl-card p-4 -2 -[#F53CA5]">
 <div class="text-[10px] font-extrabold uppercase tracking-wider text-white/45">Podejrzani Online</div>
 <div class="text-2xl font-extrabold font-mono text-[#F53CA5] mt-1">
          {{ onlineSuspects.length }}
 <span class="text-xs font-normal text-white/40">/ {{ bl.watchlist.value.length }}</span>
        </div>
      </div>
 <div class="bl-card p-4 -2 -[#00AAFF]">
 <div class="text-[10px] font-extrabold uppercase tracking-wider text-white/45">Gracze Online</div>
 <div class="text-2xl font-extrabold font-mono text-[#00AAFF] mt-1">
          {{ bl.onlineTelemetry.value.length }}
        </div>
      </div>
 <div class="bl-card p-4 -2">
 <div class="text-[10px] font-extrabold uppercase tracking-wider text-white/45">Otwarte Zgłoszenia</div>
 <div class="text-2xl font-extrabold font-mono text-amber-400 mt-1">
          {{ unresolvedReports.length }}
        </div>
      </div>
 <div class="bl-card p-4 -2">
 <div class="text-[10px] font-extrabold uppercase tracking-wider text-white/45">Zapisane Dowody</div>
 <div class="text-2xl font-extrabold font-mono text-emerald-400 mt-1">
          {{ bl.evidence.value.length }}
        </div>
      </div>
    </div>

    <!-- Pausemenu Underline Tabs -->
 <div class="flex flex-wrap xl:flex-nowrap gap-6 overflow-x-auto pb-1">
      <button
        type="button"
 class="pb-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap"
 :class="activeTab === 'watchlist'? '-[#F53CA5] text-white':'-transparent text-white/45 hover:text-white'"
        @click="activeTab = 'watchlist'"
      >
        Podejrzani ({{ bl.watchlist.value.length }})
      </button>
      <button
        type="button"
 class="pb-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap"
 :class="activeTab === 'radar'? '-[#00AAFF] text-white':'-transparent text-white/45 hover:text-white'"
        @click="activeTab = 'radar'"
      >
        Radar Anomalii ({{ bl.onlineTelemetry.value.length }})
      </button>
      <button
        type="button"
 class="pb-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap"
 :class="activeTab === 'reports'? '-amber-400 text-white':'-transparent text-white/45 hover:text-white'"
        @click="activeTab = 'reports'"
      >
        Zgłoszenia ({{ unresolvedReports.length }})
      </button>
      <button
        type="button"
 class="pb-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap"
 :class="activeTab === 'evidence'? '-emerald-400 text-white':'-transparent text-white/45 hover:text-white'"
        @click="activeTab = 'evidence'"
      >
        Dowody ({{ bl.evidence.value.length }})
      </button>
    </div>

    <!-- TAB 1: WATCHLIST -->
 <div v-if="activeTab === 'watchlist'" class="space-y-4">
 <div class="bl-card p-4 space-y-3">
 <div class="text-[11px] font-extrabold uppercase tracking-wider text-white/60">
          Oznacz gracza do szczególnej obserwacji
        </div>
 <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5">
 <div class="md:col-span-2">
          <BlSelect
            v-model="newWatchMode"
            button-class="text-xs py-2"
            :options="[
              { value: 'online', label: 'Gracz Online' },
              { value: 'discord', label: 'Discord ID' },
            ]"
          />
        </div>
 <div class="md:col-span-4">
          <BlSelect
            v-if="newWatchMode === 'online'"
            v-model="newWatchServerId"
            button-class="text-xs py-2"
            placeholder="-- Wybierz gracza online --"
            :options="[
              { value: '', label: '-- Wybierz gracza online --' },
              ...bl.onlineTelemetry.value.map((p) => ({
                value: p.serverId,
                label: `#${p.serverId} ${p.charName || p.name} (${p.name})`,
              })),
            ]"
          />
            <input
              v-else
              v-model="newWatchDiscord"
              type="text"
              placeholder="discord:1234567890..."
 class="bl-input text-xs py-2"
            />
          </div>
 <div class="md:col-span-4">
            <input
              v-model="newWatchReason"
              type="text"
              placeholder="Powód obserwacji..."
 class="bl-input text-xs py-2"
            />
          </div>
 <div class="md:col-span-2">
 <button type="button" class="bl-btn-primary w-full py-2 text-xs" @click="addWatchSuspect">
              Oznacz
            </button>
          </div>
        </div>
      </div>

 <div class="space-y-2">
 <div v-if="!bl.watchlist.value.length" class="bl-card p-10 text-center text-xs text-white/40">
          Brak graczy oznaczonych na liście szczególnej obserwacji.
        </div>
        <div
          v-for="entry in bl.watchlist.value"
          :key="entry.discordId"
 class="bl-card p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/[0.04] transition-colors"
 :class="entry.online ? '-2 -[#F53CA5]':'opacity-70'"
        >
 <div class="space-y-1 min-w-0 flex-1">
 <div class="flex items-center gap-2.5 flex-wrap">
              <span
 class="text-[10px] font-extrabold uppercase font-mono"
 :class="entry.online ? 'text-emerald-400':'text-white/40'"
              >
                {{ entry.online ? `ONLINE #${entry.serverId}` : 'OFFLINE' }}
              </span>
 <span class="text-sm font-extrabold text-white">
                {{ entry.telemetry?.charName || entry.sampleCharName || 'Nieznana postać' }}
              </span>
 <span v-if="entry.telemetry?.name" class="text-xs font-mono text-[#00AAFF]">
                {{ entry.telemetry.name }}
              </span>
 <span class="text-[11px] font-mono text-white/40">
                {{ entry.discordId }} • {{ entry.charactersCount }} post.
              </span>
            </div>
 <div class="text-xs text-[#F53CA5] font-semibold">
              {{ entry.reason || 'Brak podanego powodu' }}
 <span class="text-white/40 font-normal">
                — {{ entry.markedByName || entry.markedBy || 'Admin' }} ({{ entry.createdAt || '--' }})
              </span>
            </div>
 <div v-if="entry.telemetry" class="flex flex-wrap items-center gap-4 text-[11px] font-mono text-white/50">
 <span>HP <strong class="text-white">{{ Math.max(0, entry.telemetry.health - 100) }}%</strong></span>
 <span>ARM <strong class="text-white">{{ entry.telemetry.armor }}%</strong></span>
 <span>PING <strong class="text-white">{{ entry.telemetry.ping }}ms</strong></span>
              <span>{{ entry.telemetry.statusLabel }}</span>
              <span>B{{ entry.telemetry.bucket }}</span>
            </div>
          </div>

 <div class="flex flex-wrap items-center gap-1">
            <button
              v-if="entry.online && entry.serverId"
              type="button"
              title="Podgląd Live (WebRTC)"
 class="p-2 bg-[#F53CA5]/15 text-[#F53CA5] hover:bg-[#F53CA5]/25 transition-colors"
              @click="bl.startLiveStream(entry.serverId, entry.telemetry?.charName || entry.telemetry?.name || entry.discordId)"
            >
 <Radio class="w-4 h-4" />
            </button>
            <button
              v-if="entry.online && entry.serverId"
              type="button"
              title="Zrzut ekranu HQ"
 class="p-2 bg-white/[0.04] text-[#00AAFF] hover:bg-white/[0.09] transition-colors"
              @click="bl.captureScreenshot(entry.serverId, 0.85)"
            >
 <Camera class="w-4 h-4" />
            </button>
            <button
              v-if="entry.online && entry.serverId"
              type="button"
              title="Nagraj klip 10s (R2)"
 class="p-2 bg-white/[0.04] text-amber-400 hover:bg-white/[0.09] transition-colors"
              @click="bl.captureVideo(entry.serverId, 10)"
            >
 <Film class="w-4 h-4" />
            </button>
            <button
              v-if="entry.online && entry.serverId"
              type="button"
              title="Akcje gracza"
 class="p-2 bg-white/[0.04] text-white/75 hover:bg-white/[0.09] hover:text-white transition-colors"
              @click="state.openPlayerModal({ mutex: state.serverMutex.value || 'current', netid: entry.serverId })"
            >
 <Eye class="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Baza danych & Ekwipunek"
 class="p-2 bg-white/[0.04] text-[#00AAFF] hover:bg-white/[0.09] transition-colors"
              @click="state.openDbExplorer({ discordId: entry.discordId, serverId: entry.serverId || undefined })"
            >
 <Database class="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Usuń z obserwacji"
 class="p-2 bg-red-500/12 text-red-400 hover:bg-red-500 hover:text-white transition-colors"
              @click="removeWatchSuspect(entry.discordId)"
            >
 <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 2: ANOMALY RADAR -->
 <div v-else-if="activeTab === 'radar'" class="space-y-3">
 <div class="bl-card p-3 flex flex-wrap items-center justify-between gap-2">
 <div class="flex flex-wrap gap-1.5">
          <button
            v-for="f in [
              { id: 'all', label: 'Wszyscy' },
              { id: 'watched', label: 'Podejrzani' },
              { id: 'bucket', label: 'Bucket != 0' },
              { id: 'cash', label: 'Gotówka >= $100k' },
              { id: 'speed', label: 'Prędkość >= 250' },
              { id: 'state', label: 'BW / Zakuty / Worek' },
              { id: 'ping', label: 'Ping >= 160ms' },
            ]"
            :key="f.id"
            type="button"
 class="px-3 py-1.5 text-[11px] font-bold uppercase transition-colors"
 :class="radarFilter === f.id ? 'bg-[#00AAFF]/18 text-[#00AAFF]':'bg-white/[0.04] text-white/55 hover:text-white'"
            @click="radarFilter = f.id as any"
          >
            {{ f.label }}
          </button>
        </div>
 <div class="relative w-64">
 <Search class="w-3.5 h-3.5 text-white/35 absolute left-2.5 top-2.5 pointer-events-none" />
 <input v-model="radarSearch" type="text" placeholder="Szukaj gracza..." class="bl-input pl-8 py-1.5 text-xs" />
        </div>
      </div>

 <div class="bl-card overflow-x-auto">
 <table class="w-full text-left text-xs">
 <thead class="text-[10px] font-extrabold uppercase tracking-wider text-white/40 bg-white/[0.02]">
            <tr>
 <th class="px-4 py-3">Gracz</th>
 <th class="px-4 py-3">Alerty</th>
 <th class="px-4 py-3">Stan / Pojazd</th>
 <th class="px-4 py-3">HP / ARM</th>
 <th class="px-4 py-3">Gotówka / Bank</th>
 <th class="px-4 py-3 text-right">Nadzór</th>
            </tr>
          </thead>
 <tbody class="divide-y divide-white/[0.05]">
 <tr v-for="p in filteredTelemetry" :key="p.serverId" class="hover:bg-white/[0.03]">
 <td class="px-4 py-3">
 <div class="flex items-center gap-2">
 <span class="font-mono font-bold text-[#00AAFF]">#{{ p.serverId }}</span>
                  <div>
 <div class="font-bold text-white">{{ p.charName || p.name }}</div>
 <div class="text-[10px] font-mono text-white/40">{{ p.name }} • CID {{ p.cid ?? '--'}}</div>
                  </div>
                </div>
              </td>
 <td class="px-4 py-3">
 <div class="flex flex-wrap gap-1">
                  <span
                    v-for="flag in getRiskFlags(p)"
                    :key="flag.label"
 class="px-2 py-0.5 text-[10px] font-extrabold"
 :class="flag.cls"
                  >
                    {{ flag.label }}
                  </span>
 <span v-if="!getRiskFlags(p).length" class="text-[10px] font-mono text-white/35">NORMA ({{ p.ping }}ms)</span>
                </div>
              </td>
 <td class="px-4 py-3 text-[11px]">
 <div class="text-white font-semibold">{{ p.statusLabel }} ({{ p.speed }} km/h)</div>
 <div v-if="p.vehicle" class="text-[10px] font-mono text-white/40">{{ p.vehicle.plate }}</div>
              </td>
 <td class="px-4 py-3 font-mono text-[11px]">
 <span class="text-emerald-400">{{ Math.max(0, p.health - 100) }}%</span> /
 <span class="text-[#00AAFF]">{{ p.armor }}%</span>
              </td>
 <td class="px-4 py-3 font-mono text-[11px]">
 <div class="text-emerald-400">${{ p.cash.toLocaleString() }}</div>
 <div class="text-[10px] text-white/40">{{ p.bankBalance != null ? '$'+ p.bankBalance.toLocaleString() :'--'}}</div>
              </td>
 <td class="px-4 py-3 text-right">
 <div class="inline-flex items-center gap-1">
 <button type="button" class="p-1.5 bg-[#F53CA5]/12 text-[#F53CA5] hover:bg-[#F53CA5]/25" title="Live WebRTC" @click="bl.startLiveStream(p.serverId, p.charName || p.name)">
 <Radio class="w-3.5 h-3.5" />
                  </button>
 <button type="button" class="p-1.5 bg-white/[0.04] text-[#00AAFF] hover:bg-white/[0.09]" title="Screenshot" @click="bl.captureScreenshot(p.serverId, 0.85)">
 <Camera class="w-3.5 h-3.5" />
                  </button>
 <button type="button" class="p-1.5 bg-white/[0.04] text-amber-400 hover:bg-white/[0.09]" title="Nagraj 10s R2" @click="bl.captureVideo(p.serverId, 10)">
 <Film class="w-3.5 h-3.5" />
                  </button>
 <button type="button" class="p-1.5 bg-white/[0.04] text-white hover:bg-white/[0.09]" title="Baza Danych" @click="state.openDbExplorer({ serverId: p.serverId, discordId: p.discordId || undefined, cid: p.cid || undefined })">
 <Database class="w-3.5 h-3.5" />
                  </button>
 <button type="button" class="p-1.5 bg-white/[0.04] text-white hover:bg-white/[0.09]" title="Akcje bl-admin" @click="state.openPlayerModal({ mutex: state.serverMutex.value || 'current', netid: p.serverId })">
 <Eye class="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB 3: REPORTS -->
 <div v-else-if="activeTab === 'reports'" class="space-y-2">
 <div v-if="!bl.reports.value.length" class="bl-card p-10 text-center text-xs text-white/40">
        Brak aktywnych zgłoszeń graczy w kolejce bl-admin.
      </div>
      <div
        v-for="rep in bl.reports.value"
        :key="rep.reportId"
 class="bl-card p-4 flex flex-wrap items-center justify-between gap-4 -2"
      >
 <div class="space-y-1 flex-1 min-w-0">
 <div class="flex items-center gap-2.5 flex-wrap">
 <span class="text-[11px] font-mono font-extrabold text-amber-300">
              REPORT #{{ rep.reportId }}
            </span>
 <span class="font-mono text-xs text-[#00AAFF]">#{{ rep.author?.serverId }}</span>
 <span class="text-sm font-bold text-white">{{ rep.author?.userInfo?.username || 'Gracz'}}</span>
 <span class="text-[11px] font-mono text-white/40">{{ rep.created }}</span>
 <span v-if="rep.claimedBy" class="px-2 py-0.5 text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-400">
              PRZEJĘTE: {{ rep.claimedBy }}
            </span>
          </div>
 <p class="text-xs text-white/85 bg-white/[0.03] px-3 py-2">
            {{ rep.message }}
          </p>
        </div>

 <div class="flex flex-wrap items-center gap-1.5">
 <button v-if="rep.author?.serverId" type="button" class="bl-btn-secondary text-xs py-1.5 px-2.5" @click="bl.startLiveStream(rep.author.serverId, rep.author?.userInfo?.username || '')">Live</button>
 <button v-if="rep.author?.serverId" type="button" class="bl-btn-secondary text-xs py-1.5 px-2.5" @click="state.openPlayerModal({ mutex: state.serverMutex.value || 'current', netid: rep.author.serverId })">Menu</button>
 <button type="button" class="bl-btn-primary text-xs py-1.5 px-3" @click="bl.claimReport(rep.reportId)">Przejmij</button>
 <button type="button" class="px-3 py-1.5 text-xs font-extrabold uppercase bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25" @click="bl.resolveReport(rep.reportId)">Zamknij</button>
        </div>
      </div>
    </div>

    <!-- TAB 4: EVIDENCE -->
 <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
 <div v-if="!bl.evidence.value.length" class="col-span-full bl-card p-10 text-center text-xs text-white/40">
        Brak przechwyconych zrzutów ekranu ani nagrań wideo w tej sesji.
      </div>
      <div
        v-for="item in bl.evidence.value"
        :key="item.id"
 class="bl-card overflow-hidden flex flex-col"
      >
 <div class="relative aspect-video bg-black cursor-pointer" @click="lightboxItem = item">
 <img v-if="item.kind === 'screenshot'" :src="item.url" class="w-full h-full object-cover" />
 <video v-else :src="item.url" class="w-full h-full object-cover" muted />
          <span
 class="absolute top-2 left-2 px-2 py-0.5 text-[10px] font-extrabold uppercase"
 :class="item.kind === 'screenshot'? 'bg-[#00AAFF] text-black':'bg-amber-400 text-black'"
          >
            {{ item.kind === 'screenshot' ? 'SCREEN' : `${item.duration || 10}s VIDEO` }}
          </span>
        </div>
 <div class="p-3.5 flex items-center justify-between gap-2 text-xs">
 <div class="min-w-0">
 <div class="font-bold text-white truncate">#{{ item.targetId }} {{ item.targetName }}</div>
 <div class="text-[10px] font-mono text-white/40">{{ item.capturedBy }} • {{ new Date(item.capturedAt).toLocaleTimeString() }}</div>
          </div>
 <a :href="item.url" target="_blank" class="bl-btn-secondary text-[11px] py-1 px-2.5 shrink-0">Otwórz</a>
        </div>
      </div>
    </div>

    <!-- Lightbox Modal -->
 <div v-if="lightboxItem" class="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
 <div class="w-full max-w-5xl bg-[#0a0c11] overflow-hidden">
 <div class="px-5 py-3.5 bg-[#07090e] flex items-center justify-between">
 <div class="text-xs font-extrabold uppercase text-white">
            {{ lightboxItem.kind === 'screenshot' ? 'Zrzut ekranu' : 'Nagranie wideo R2' }} — #{{ lightboxItem.targetId }} {{ lightboxItem.targetName }}
          </div>
 <button type="button" class="bl-btn-secondary text-xs py-1 px-3" @click="lightboxItem = null">
 <X class="w-4 h-4" /> Zamknij
          </button>
        </div>
 <div class="p-4 bg-black flex justify-center">
 <img v-if="lightboxItem.kind === 'screenshot'" :src="lightboxItem.url" class="max-h-[75vh] object-contain" />
 <video v-else :src="lightboxItem.url" controls autoplay class="max-h-[75vh] w-full" />
        </div>
      </div>
    </div>
  </div>
</template>
