<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { Loader2, RefreshCw } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';

const props = defineProps<{
  pageName: 'console' | 'action';
}>();

const state = usePanelState();
const { callApi } = useBackendApi();
const activeMode = ref<'console' | 'action'>(props.pageName);
const logData = ref('');
const isLoading = ref(true);

async function fetchLogs() {
  isLoading.value = true;
  try {
    const resp = await callApi<{ data: string }>({
      method: 'GET',
      path: `/systemLog/${activeMode.value}`,
    });
    logData.value = resp?.data ?? '';
  } finally {
    isLoading.value = false;
  }
}

watch(
  () => props.pageName,
  (next) => {
    activeMode.value = next;
    fetchLogs();
  }
);
onMounted(fetchLogs);
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-white">Logi Systemowe</h1>
        <p class="text-sm text-slate-400 mt-0.5">Historyczny dziennik konsoli oraz działań administracyjnych.</p>
      </div>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="filter-pill"
          :class="{ active: activeMode === 'console' }"
          @click="
            activeMode = 'console';
            state.navigateTo('/system/console-log');
            fetchLogs();
          "
        >
          Console Log
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ active: activeMode === 'action' }"
          @click="
            activeMode = 'action';
            state.navigateTo('/system/action-log');
            fetchLogs();
          "
        >
          Action Log
        </button>
        <button type="button" class="bl-btn-secondary" @click="fetchLogs">
          <RefreshCw class="w-3.5 h-3.5" />
          <span>Odśwież</span>
        </button>
      </div>
    </div>

    <div class="bg-[#161c2e] rounded-xl p-4">
      <div v-if="isLoading" class="py-16 flex justify-center">
        <Loader2 class="w-7 h-7 animate-spin text-[#2C9BFF]" />
      </div>
      <pre v-else class="font-mono text-xs text-slate-300 whitespace-pre-wrap break-words max-h-[72vh] overflow-y-auto leading-relaxed">{{ logData || 'Log jest pusty.' }}</pre>
    </div>
  </div>
</template>
