<script setup lang="ts">
import { ref } from 'vue';
import { CheckCircle2, FolderOpen, Loader2, Play, ShieldAlert } from 'lucide-vue-next';
import { ApiTimeout, useBackendApi } from '../../composables/useApi';

const state = usePanelState();
const { callApi } = useBackendApi();

const serverName = ref('BetterLife');
const dataFolder = ref('G:/projekty/BetterLife - Route 69');
const cfgFile = ref('server.cfg');
const errorMessage = ref('');
const statusNote = ref('');
const isBusy = ref(false);

async function detectFolder() {
  errorMessage.value = '';
  statusNote.value = '';
  isBusy.value = true;
  const resp = await callApi<any>({
    method: 'POST',
    path: '/setup/validateLocalDataFolder',
    data: { dataFolder: dataFolder.value.trim() },
  });
  isBusy.value = false;
  if (resp?.success) {
    if (resp.detectedConfig) cfgFile.value = resp.detectedConfig;
    statusNote.value = `Wykryto folder zasobów i plik konfiguracyjny: ${cfgFile.value}`;
  } else if (resp?.suggestion) {
    dataFolder.value = resp.suggestion;
    statusNote.value = `Zasugerowano folder: ${resp.suggestion}`;
  } else {
    errorMessage.value = resp?.message || 'Nie odnaleziono folderu zasobów w podanej ścieżce.';
  }
}

async function saveLocalSetup() {
  errorMessage.value = '';
  isBusy.value = true;
  try {
    const valCfg = await callApi<any>({
      method: 'POST',
      path: '/setup/validateCFGFile',
      data: { dataFolder: dataFolder.value.trim(), cfgFile: cfgFile.value.trim() },
    });
    if (!valCfg?.success) {
      errorMessage.value = String(valCfg?.message || 'Plik server.cfg jest niepoprawny.').replace(/\*\*/g, '');
      return;
    }

    const resp = await callApi<any>({
      method: 'POST',
      path: '/setup/save',
      data: {
        type: 'local',
        name: serverName.value.trim() || 'BetterLife',
        dataFolder: dataFolder.value.trim(),
        cfgFile: cfgFile.value.trim(),
      },
      timeout: ApiTimeout.LONG,
      toastLoadingMessage: 'Zapisywanie konfiguracji i uruchamianie serwera...',
    });
    if (resp?.success) {
      state.addToast({ type: 'success', message: 'Konfiguracja zapisana — uruchamiam serwer!' });
      state.navigateTo('/server/console', true);
    } else {
      errorMessage.value = String(resp?.message || 'Nie udało się zapisać konfiguracji.').replace(/<[^>]+>/g, '');
    }
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <div class="w-full max-w-3xl space-y-6">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-white">Konfiguracja lokalnego serwera</h1>
      <p class="text-sm text-slate-400 mt-1">
        Wskaż nazwę, katalog zasobów FXServer oraz plik startowy `server.cfg`, aby uruchomić instancję.
      </p>
    </div>

    <div
      v-if="errorMessage"
      class="flex items-start gap-2.5 p-4 rounded-xl bg-red-500/10 text-xs text-red-300 whitespace-pre-wrap"
    >
      <ShieldAlert class="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
      <span>{{ errorMessage }}</span>
    </div>

    <div
      v-if="statusNote"
      class="flex items-center gap-2.5 p-4 rounded-xl bg-emerald-500/10 text-xs text-emerald-300"
    >
      <CheckCircle2 class="w-4 h-4 text-emerald-400 shrink-0" />
      <span>{{ statusNote }}</span>
    </div>

    <form class="bg-[#161c2e] rounded-xl p-6 space-y-5" @submit.prevent="saveLocalSetup">
      <div class="space-y-1.5">
        <label class="text-xs font-medium text-slate-300">Nazwa serwera</label>
        <input v-model="serverName" type="text" class="bl-input" placeholder="BetterLife" required />
      </div>

      <div class="space-y-1.5">
        <label class="text-xs font-medium text-slate-300">Folder danych serwera (katalog zawierający `resources`)</label>
        <div class="flex gap-2">
          <input v-model="dataFolder" type="text" class="bl-input font-mono flex-1" required />
          <button type="button" class="bl-btn-secondary shrink-0" :disabled="isBusy" @click="detectFolder">
            <FolderOpen class="w-4 h-4" />
            <span>Sprawdź folder</span>
          </button>
        </div>
      </div>

      <div class="space-y-1.5">
        <label class="text-xs font-medium text-slate-300">Ścieżka do pliku CFG</label>
        <input v-model="cfgFile" type="text" class="bl-input font-mono" placeholder="server.cfg" required />
      </div>

      <div class="pt-2 flex items-center justify-end">
        <button type="submit" class="bl-btn-primary px-6 py-2.5 text-sm" :disabled="isBusy">
          <Loader2 v-if="isBusy" class="w-4 h-4 animate-spin" />
          <Play v-else class="w-4 h-4" />
          <span>Zapisz i uruchom serwer</span>
        </button>
      </div>
    </form>
  </div>
</template>
