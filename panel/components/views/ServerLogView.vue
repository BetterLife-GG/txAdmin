<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RefreshCw, Search } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import { tsToLocaleTimeString } from '../../utils/dateTime';

const { callApi } = useBackendApi();

type LogEntry = {
  ts: number;
  src: { id: string | number | false; name: string };
  type: string;
  msg: string;
};

const logs = ref<LogEntry[]>([]);
const searchQuery = ref('');
const isLoading = ref(false);
const errorText = ref('');

const filtered = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return logs.value;
  return logs.value.filter(
    (l) =>
      l.msg?.toLowerCase().includes(q) ||
      l.src?.name?.toLowerCase().includes(q) ||
      l.type?.toLowerCase().includes(q)
  );
});

async function loadLogs() {
  isLoading.value = true;
  errorText.value = '';
  const resp = await callApi<{ log?: LogEntry[]; error?: string }>({ method: 'GET', path: '/serverLog/partial' });
  isLoading.value = false;
  if (resp?.error) {
    errorText.value = resp.error;
  } else if (Array.isArray(resp?.log)) {
    logs.value = [...resp.log].reverse();
  }
}

onMounted(loadLogs);
</script>

<template>
 <div class="space-y-5">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Logi serwera (Server Log)</h1>
 <p class="text-sm text-slate-400 mt-0.5">Zdarzenia gry: połączenia, śmierć, eksplozje, komendy i komunikaty.</p>
      </div>
 <div class="flex items-center gap-2">
 <div class="relative w-72">
 <Search class="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
 <input v-model="searchQuery" type="text" placeholder="Szukaj w logach..." class="bl-input pl-9" />
        </div>
 <button type="button" class="bl-btn-secondary" @click="loadLogs">
 <RefreshCw class="w-4 h-4" :class="isLoading ? 'animate-spin':''" />
        </button>
      </div>
    </div>

 <div v-if="errorText" class="bg-red-500/10 rounded-xl p-4 text-sm text-red-200">{{ errorText }}</div>

 <div v-else class="bg-[#161c2e] rounded-xl overflow-hidden">
 <div class="max-h-[68vh] overflow-y-auto divide-y divide-white/5 font-mono text-xs">
 <div v-if="!filtered.length" class="p-10 text-center text-slate-500 font-sans">Brak wpisów w logu serwera.</div>
        <div
          v-for="(entry, idx) in filtered"
          :key="idx"
 class="px-4 py-2.5 flex flex-wrap items-baseline gap-3 hover:bg-white/[0.02]"
        >
 <span class="text-slate-500 shrink-0">{{ tsToLocaleTimeString(Math.floor(entry.ts / 1000)) }}</span>
 <span class="px-2 py-0.5 rounded bg-white/5 text-[#2C9BFF] shrink-0">{{ entry.type }}</span>
 <span class="text-white font-semibold shrink-0">{{ entry.src?.name || 'System'}}</span>
 <span class="text-slate-300 break-all">{{ entry.msg }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
