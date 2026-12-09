<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Loader2, Play, RefreshCw, RotateCcw, Search, Square } from 'lucide-vue-next';
import { ApiTimeout, useBackendApi } from '../../composables/useApi';

type ResourceEntry = {
  name: string;
  divName: string;
  status: string;
  version: string;
  author: string;
  description: string;
};

type ResourceGroup = {
  subPath: string;
  divName: string;
  resources: ResourceEntry[];
};

const state = usePanelState();
const { callApi } = useBackendApi();

const isLoading = ref(false);
const errorText = ref('');
const resGroups = ref<ResourceGroup[]>([]);
const disableActions = ref(false);
const searchQuery = ref('');
const onlyStopped = ref(false);

const filteredGroups = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return resGroups.value
    .map((g) => ({
      ...g,
      resources: g.resources.filter((r) => {
        if (onlyStopped.value && r.status === 'started') return false;
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          g.subPath.toLowerCase().includes(q) ||
          r.author.toLowerCase().includes(q)
        );
      }),
    }))
    .filter((g) => g.resources.length > 0);
});

const totalCount = computed(() => resGroups.value.reduce((acc, g) => acc + g.resources.length, 0));
const startedCount = computed(() =>
  resGroups.value.reduce((acc, g) => acc + g.resources.filter((r) => r.status === 'started').length, 0)
);

async function loadResources() {
  isLoading.value = true;
  errorText.value = '';
  const resp = await callApi<any>({
    method: 'GET',
    path: '/fxserver/resources',
    timeout: ApiTimeout.MEDIUM,
  });
  isLoading.value = false;
  if (resp?.ok) {
    resGroups.value = resp.resGroups || [];
    disableActions.value = Boolean(resp.disableActions);
  } else {
    errorText.value = resp?.error || 'Nie udało się pobrać listy zasobów.';
  }
}

async function runResourceCmd(action: 'start_res' | 'stop_res' | 'restart_res' | 'refresh_res', resourceName = '') {
  await callApi({
    method: 'POST',
    path: '/fxserver/commands',
    data: { action, parameter: resourceName },
    toastLoadingMessage: action === 'refresh_res' ? 'Odświeżanie listy zasobów...' : `Wykonywanie ${action} (${resourceName})...`,
  });
  setTimeout(loadResources, 600);
}

onMounted(loadResources);
</script>

<template>
 <div class="space-y-5">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Zasoby serwera (Resources)</h1>
 <p class="text-sm text-slate-400 mt-0.5">
 Uruchomionych: <strong class="text-emerald-400">{{ startedCount }}</strong> / {{ totalCount }}
        </p>
      </div>
 <div class="flex items-center gap-2">
        <button
          type="button"
 class="bl-btn-secondary"
          :disabled="disableActions || isLoading"
          @click="runResourceCmd('refresh_res')"
        >
 <RefreshCw class="w-4 h-4" />
          <span>Refresh</span>
        </button>
 <button type="button" class="bl-btn-primary" :disabled="isLoading" @click="loadResources">
 <Loader2 v-if="isLoading" class="w-4 h-4 animate-spin" />
          <span>Odśwież listę</span>
        </button>
      </div>
    </div>

 <div class="flex flex-wrap items-center gap-3">
 <div class="relative flex-1 min-w-[240px] max-w-md">
 <Search class="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
 <input v-model="searchQuery" type="text" placeholder="Szukaj zasobu, folderu lub autora..." class="bl-input pl-9" />
      </div>
 <button type="button" class="filter-pill" :class="{ active: !onlyStopped }" @click="onlyStopped = false">
        Wszystkie ({{ totalCount }})
      </button>
 <button type="button" class="filter-pill" :class="{ active: onlyStopped }" @click="onlyStopped = true">
        Zatrzymane ({{ totalCount - startedCount }})
      </button>
    </div>

 <div v-if="errorText" class="bg-amber-500/10 rounded-xl p-4 text-sm text-amber-200">
      {{ errorText }}
    </div>

 <div v-else-if="isLoading && !resGroups.length" class="py-14 flex items-center justify-center gap-2 text-sm text-slate-400">
 <Loader2 class="w-5 h-5 animate-spin text-[#2C9BFF]" />
      <span>Skanowanie zasobów FXServer...</span>
    </div>

 <div v-else class="space-y-4">
      <div
        v-for="group in filteredGroups"
        :key="group.divName"
 class="bg-[#161c2e] rounded-xl overflow-hidden"
      >
 <div class="px-4 py-2.5 bg-[#1e263d] flex items-center justify-between text-xs font-semibold text-slate-300">
 <span class="font-mono text-[#2C9BFF]">/{{ group.subPath }}</span>
 <span class="text-slate-400">{{ group.resources.length }} zasobów</span>
        </div>
 <div class="divide-y divide-white/5">
          <div
            v-for="res in group.resources"
            :key="res.name"
 class="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
          >
 <div class="min-w-0">
 <div class="flex items-center gap-2.5">
                <span
 class="px-2 py-0.5 rounded-full text-[11px] font-medium"
 :class="res.status === 'started'? 'bg-emerald-500/15 text-emerald-300':'bg-red-500/15 text-red-300'"
                >
                  {{ res.status }}
                </span>
 <span class="font-mono text-sm font-semibold text-white">{{ res.name }}</span>
 <span v-if="res.version" class="text-xs text-slate-500">{{ res.version }}</span>
              </div>
 <div v-if="res.description || res.author" class="text-xs text-slate-400 mt-0.5 truncate max-w-2xl">
 {{ res.description }} <span v-if="res.author" class="text-slate-500">&mdash; {{ res.author }}</span>
              </div>
            </div>

 <div class="flex items-center gap-1.5">
              <button
                type="button"
 class="bl-btn-secondary px-2.5 py-1.5"
                :disabled="disableActions"
                @click="runResourceCmd('restart_res', res.name)"
              >
 <RotateCcw class="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
              <button
                v-if="res.status === 'started'"
                type="button"
 class="bl-btn-danger px-2.5 py-1.5"
                :disabled="disableActions"
                @click="runResourceCmd('stop_res', res.name)"
              >
 <Square class="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
              <button
                v-else
                type="button"
 class="bl-btn-primary px-2.5 py-1.5"
                :disabled="disableActions"
                @click="runResourceCmd('start_res', res.name)"
              >
 <Play class="w-3.5 h-3.5" />
                <span>Start</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
