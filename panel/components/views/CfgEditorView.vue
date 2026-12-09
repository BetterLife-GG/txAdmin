<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Loader2, RefreshCw, RotateCcw, Save } from 'lucide-vue-next';
import { ApiTimeout, useBackendApi } from '../../composables/useApi';

const state = usePanelState();
const { callApi } = useBackendApi();

const isLoading = ref(false);
const isSaving = ref(false);
const errorText = ref('');
const cfgFileName = ref('server.cfg');
const cfgData = ref('');
const disableRestart = ref(false);

async function loadCfg() {
  isLoading.value = true;
  errorText.value = '';
  const resp = await callApi<any>({ method: 'GET', path: '/cfgEditor/data' });
  isLoading.value = false;
  if (resp?.ok) {
    cfgData.value = resp.rawFile ?? '';
    cfgFileName.value = resp.cfgFileName || 'server.cfg';
    disableRestart.value = Boolean(resp.disableRestart);
  } else {
    errorText.value = resp?.error || 'Nie udało się odczytać pliku konfiguracyjnego.';
  }
}

async function saveCfg() {
  isSaving.value = true;
  const resp = await callApi<any>({
    method: 'POST',
    path: '/cfgEditor/save',
    data: { cfgData: cfgData.value },
    toastLoadingMessage: 'Zapisywanie pliku server.cfg...',
  });
  isSaving.value = false;
  if (resp?.type) {
    state.addToast({
      type: resp.type === 'danger' ? 'error' : resp.type,
      message: String(resp.message || '').replace(/<[^>]+>/g, '').replace(/\*\*/g, ''),
    });
  }
}

function restartServer() {
  state.openConfirm({
    title: 'Restart serwera',
    message: 'Czy na pewno chcesz zrestartować serwer, aby zastosować zmiany w konfiguracji?',
    confirmLabel: 'Restartuj',
    onConfirm: () =>
      callApi({
        method: 'POST',
        path: '/fxserver/controls',
        data: { action: 'restart' },
        toastLoadingMessage: 'Restartowanie serwera...',
        timeout: ApiTimeout.LONG,
      }),
  });
}

onMounted(loadCfg);
</script>

<template>
 <div class="space-y-5">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Edytor konfiguracji ({{ cfgFileName }})</h1>
 <p class="text-sm text-slate-400 mt-0.5">Walidacja składni przed zapisem oraz bezpieczny backup poprzedniej wersji.</p>
      </div>
 <div class="flex items-center gap-2">
 <button type="button" class="bl-btn-secondary" :disabled="isLoading" @click="loadCfg">
 <RefreshCw class="w-4 h-4" />
          <span>Przeładuj</span>
        </button>
 <button type="button" class="bl-btn-secondary" :disabled="disableRestart" @click="restartServer">
 <RotateCcw class="w-4 h-4" />
          <span>Restartuj serwer</span>
        </button>
 <button type="button" class="bl-btn-primary" :disabled="isSaving || isLoading" @click="saveCfg">
 <Loader2 v-if="isSaving" class="w-4 h-4 animate-spin" />
 <Save v-else class="w-4 h-4" />
          <span>Zapisz {{ cfgFileName }}</span>
        </button>
      </div>
    </div>

 <div v-if="errorText" class="bg-red-500/10 rounded-xl p-4 text-sm text-red-200">
      {{ errorText }}
    </div>

 <div v-else class="bg-[#161c2e] rounded-xl p-3">
      <textarea
        v-model="cfgData"
        rows="26"
        spellcheck="false"
 class="w-full bg-[#131826] rounded-lg p-4 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:-[#2C9BFF] resize-y"
      />
    </div>
  </div>
</template>
