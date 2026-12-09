<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Gavel, Loader2, Plus, RefreshCw, Search, Settings2 } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import { tsToLocaleDateTimeString } from '../../utils/dateTime';
import type { HistoryStatsResp, HistoryTableActionType, HistoryTableSearchResp } from '@shared/historyApiTypes';

const state = usePanelState();
const { callApi } = useBackendApi();

const stats = ref<Exclude<HistoryStatsResp, { error: string }> | null>(null);
const actions = ref<HistoryTableActionType[]>([]);
const hasReachedEnd = ref(false);
const isLoading = ref(false);
const loadError = ref('');

const searchValue = ref('');
const searchType = ref('reason');
const filterType = ref('');
const filterAdmin = ref('');

async function fetchStats() {
  const res = await callApi<HistoryStatsResp>({ method: 'GET', path: '/history/stats' });
  if (res && !('error' in res)) stats.value = res;
}

async function fetchHistory(reset = false) {
  isLoading.value = true;
  loadError.value = '';
  try {
    const queryParams: Record<string, string | number | boolean> = {
      sortingKey: 'timestamp',
      sortingDesc: true,
    };
    if (searchValue.value.trim()) {
      queryParams.searchValue = searchValue.value.trim();
      queryParams.searchType = searchType.value;
    }
    if (filterType.value) queryParams.filterbyType = filterType.value;
    if (filterAdmin.value) queryParams.filterbyAdmin = filterAdmin.value;
    if (!reset && actions.value.length) {
      const last = actions.value[actions.value.length - 1];
      queryParams.offsetParam = last.timestamp;
      queryParams.offsetActionId = last.id;
    }

    const res = await callApi<HistoryTableSearchResp>({ method: 'GET', path: '/history/search', queryParams });
    if (!res) {
      loadError.value = 'Request failed.';
      return;
    }
    if ('error' in res) {
      loadError.value = res.error;
      return;
    }
    hasReachedEnd.value = res.hasReachedEnd;
    actions.value = reset ? res.history : [...actions.value, ...res.history];
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  fetchStats();
  fetchHistory(true);
});
</script>

<template>
 <div class="space-y-5">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Historia kar i moderacji</h1>
 <p class="text-sm text-slate-400 mt-0.5">Przegląd wszystkich banów, ostrzeżeń, odwołań oraz blokad identyfikatorów.</p>
      </div>
 <div class="flex items-center gap-2">
 <button type="button" class="bl-btn-secondary" @click="state.navigateTo('/settings/ban-templates')">
 <Settings2 class="w-3.5 h-3.5" />
          <span>Szablony banów</span>
        </button>
 <button type="button" class="bl-btn-primary" @click="state.navigateTo('/ban-identifiers')">
 <Plus class="w-3.5 h-3.5" />
          <span>Banuj po ID</span>
        </button>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-x-8 gap-y-2 py-2.5 px-4 rounded-xl bg-white/[0.03] text-xs">
      <div class="flex items-baseline gap-2">
        <span class="text-slate-400">Wszystkie bany</span>
        <span class="font-bold font-mono text-red-400 text-sm">{{ stats?.totalBans ?? '--' }}</span>
        <span class="text-slate-500">(7 dni: {{ stats?.bansLast7d ?? '--' }})</span>
      </div>
      <div class="flex items-baseline gap-2">
        <span class="text-slate-400">Wszystkie warny</span>
        <span class="font-bold font-mono text-amber-300 text-sm">{{ stats?.totalWarns ?? '--' }}</span>
        <span class="text-slate-500">(7 dni: {{ stats?.warnsLast7d ?? '--' }})</span>
      </div>
    </div>

 <form class="flex flex-wrap items-center gap-2.5" @submit.prevent="fetchHistory(true)">
 <div class="relative flex-1 min-w-[220px]">
 <Search class="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
 <input v-model="searchValue" type="text" class="bl-input pl-9" placeholder="Szukaj po powodzie, ID akcji, nicku lub identifier..." />
      </div>
      <BlSelect
        v-model="searchType"
        button-class="w-40"
        :options="[
          { value: 'reason', label: 'Powód' },
          { value: 'actionId', label: 'ID akcji' },
          { value: 'identifiers', label: 'Identyfikatory' },
        ]"
      />
      <BlSelect
        v-model="filterType"
        button-class="w-40"
        :options="[
          { value: '', label: 'Wszystkie typy' },
          { value: 'ban', label: 'Tylko Bany' },
          { value: 'warn', label: 'Tylko Warny' },
        ]"
        @change="fetchHistory(true)"
      />
      <BlSelect
        v-model="filterAdmin"
        button-class="w-44"
        :options="[
          { value: '', label: 'Wszyscy admini' },
          ...(stats?.groupedByAdmins ?? []).map((adm) => ({
            value: adm.name,
            label: `${adm.name} (${adm.actions})`,
          })),
        ]"
        @change="fetchHistory(true)"
      />
 <button type="submit" class="bl-btn-primary px-5">Szukaj</button>
    </form>

 <div class="bg-[#161c2e] rounded-xl overflow-hidden">
 <div class="overflow-x-auto">
 <table class="w-full text-left border-collapse text-sm">
          <thead>
            <tr class="border-b border-white/[0.06] text-xs font-semibold text-slate-400">
 <th class="px-4 py-3">Akcja</th>
 <th class="px-4 py-3">Gracz</th>
 <th class="px-4 py-3">Powód</th>
 <th class="px-4 py-3">Nadane przez</th>
 <th class="px-4 py-3 text-right">Data</th>
            </tr>
          </thead>
 <tbody class="divide-y divide-white/5 text-xs">
            <tr
              v-for="act in actions"
              :key="act.id"
 class="hover:bg-white/[0.03] cursor-pointer transition-colors"
              @click="state.openActionModal(act.id)"
            >
 <td class="px-4 py-3">
 <div class="flex items-center gap-2">
                  <span
 class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase"
 :class="act.type === 'ban'? 'bg-red-500/15 text-red-400':'bg-amber-500/15 text-amber-300'"
                  >
                    {{ act.type }}
                  </span>
 <span class="font-mono text-[#2C9BFF]">#{{ act.id }}</span>
 <span v-if="act.isRevoked" class="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/15 text-emerald-300">Zdjęta</span>
                </div>
              </td>
 <td class="px-4 py-3 font-semibold text-white">{{ act.playerName || 'Ban identyfikatorów'}}</td>
 <td class="px-4 py-3 text-slate-300 max-w-md truncate">{{ act.reason }}</td>
 <td class="px-4 py-3 font-mono text-slate-300">{{ act.author }}</td>
 <td class="px-4 py-3 text-right font-mono text-slate-400">{{ tsToLocaleDateTimeString(act.timestamp) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

 <div v-if="loadError" class="p-4 text-center text-xs text-red-400">{{ loadError }}</div>
 <div v-else-if="isLoading" class="p-6 flex justify-center">
 <Loader2 class="w-6 h-6 animate-spin text-[#00AAFF]" />
      </div>
 <div v-else-if="!hasReachedEnd" class="p-3 flex justify-center">
 <button type="button" class="bl-btn-secondary" @click="fetchHistory(false)">Load More Actions</button>
      </div>
    </div>
  </div>
</template>
