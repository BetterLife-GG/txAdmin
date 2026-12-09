<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Cpu, Loader2, RefreshCw } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import type { DiagnosticsDataType } from '@shared/diagnosticsTypes';

const { callApi } = useBackendApi();
const diag = ref<DiagnosticsDataType | null>(null);
const isLoading = ref(true);

async function loadDiagnostics() {
  isLoading.value = true;
  try {
    const resp = await callApi<DiagnosticsDataType>({
      method: 'GET',
      path: '/diagnostics/getDiagnostics',
    });
    if (resp && !('error' in resp)) diag.value = resp;
  } finally {
    isLoading.value = false;
  }
}

onMounted(loadDiagnostics);
</script>

<template>
 <div class="space-y-5">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Diagnostyka systemu</h1>
 <p class="text-sm text-slate-400 mt-0.5">Środowisko hosta, metryki CPU/RAM, Node.js oraz status procesu FXServer.</p>
      </div>
 <button type="button" class="bl-btn-secondary" @click="loadDiagnostics">
 <RefreshCw class="w-3.5 h-3.5" />
        <span>Odśwież</span>
      </button>
    </div>

 <div v-if="isLoading" class="py-16 flex justify-center">
 <Loader2 class="w-8 h-8 animate-spin text-[#2C9BFF]" />
    </div>

 <div v-else-if="diag" class="grid grid-cols-1 lg:grid-cols-2 gap-5">
 <div class="bg-[#161c2e] rounded-xl p-5 space-y-3">
 <h2 class="text-sm font-semibold text-[#2C9BFF]">Środowisko Hosta</h2>
 <pre class="font-mono text-xs text-slate-300 whitespace-pre-wrap break-words max-h-96 overflow-y-auto">{{ JSON.stringify(diag.host, null, 2) }}</pre>
      </div>
 <div class="bg-[#161c2e] rounded-xl p-5 space-y-3">
 <h2 class="text-sm font-semibold text-pink-400">Runtime i Procesy</h2>
 <pre class="font-mono text-xs text-slate-300 whitespace-pre-wrap break-words max-h-96 overflow-y-auto">{{ JSON.stringify({ txadmin: diag.txadmin, fxserver: diag.fxserver, proccesses: diag.proccesses }, null, 2) }}</pre>
      </div>
    </div>
  </div>
</template>
