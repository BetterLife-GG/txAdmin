<script setup lang="ts">
import { ref } from 'vue';
import { AlertTriangle, CheckCircle2, Info, Loader2, WifiOff, X, XCircle } from 'lucide-vue-next';

const state = usePanelState();
const { toasts, removeToast } = state;
const dismissedUpdate = ref(false);

const TYPE_LABELS: Record<string, string> = {
  info: 'Informacja',
  loading: 'Przetwarzanie',
  success: 'Sukces',
  warning: 'Ostrzeżenie',
  error: 'Błąd',
};
</script>

<template>
  <div class="fixed bottom-4 right-4 z-[9999] flex flex-col items-end gap-2 w-[90vw] max-w-sm pointer-events-none">
    <!-- Dynamic Action Toasts -->
    <div
      v-for="t in toasts"
      :key="t.id"
      class="w-full pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl bg-[#111625] text-white shadow-2xl border-l-[3px] transition-all"
      :class="{
        'border-l-[#2C9BFF]': t.type === 'info' || t.type === 'loading',
        'border-l-emerald-400': t.type === 'success',
        'border-l-amber-400': t.type === 'warning',
        'border-l-red-500': t.type === 'error',
      }"
    >
      <Loader2
        v-if="t.type === 'loading'"
        class="w-4 h-4 mt-0.5 shrink-0 animate-spin text-[#2C9BFF]"
      />
      <CheckCircle2
        v-else-if="t.type === 'success'"
        class="w-4 h-4 mt-0.5 shrink-0 text-emerald-400"
      />
      <AlertTriangle
        v-else-if="t.type === 'warning'"
        class="w-4 h-4 mt-0.5 shrink-0 text-amber-400"
      />
      <XCircle
        v-else-if="t.type === 'error'"
        class="w-4 h-4 mt-0.5 shrink-0 text-red-400"
      />
      <Info
        v-else
        class="w-4 h-4 mt-0.5 shrink-0 text-[#2C9BFF]"
      />

      <div class="flex-1 min-w-0">
        <div
          class="text-[11px] font-bold uppercase tracking-wider"
          :class="{
            'text-[#2C9BFF]': t.type === 'info' || t.type === 'loading',
            'text-emerald-400': t.type === 'success',
            'text-amber-400': t.type === 'warning',
            'text-red-400': t.type === 'error',
          }"
        >
          {{ t.title || TYPE_LABELS[t.type] || t.type }}
        </div>
        <div class="text-xs text-slate-200 break-words leading-snug mt-0.5">
          {{ t.message }}
        </div>
      </div>

      <button
        type="button"
        class="p-1 rounded-md text-slate-500 hover:text-white hover:bg-white/5 transition-colors shrink-0"
        @click="removeToast(t.id)"
      >
        <X class="w-3.5 h-3.5" />
      </button>
    </div>

    <!-- System Status Notifications (Bottom-Left) -->
    <div
      v-if="state.isAuthenticated.value && state.isSocketOffline.value"
      class="pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl bg-[#111625] text-white shadow-2xl border-l-[3px] border-l-red-500"
    >
      <WifiOff class="w-4 h-4 mt-0.5 shrink-0 text-red-400" />
      <div class="flex-1 min-w-0">
        <div class="text-[11px] font-bold uppercase tracking-wider text-red-400">Brak połączenia</div>
        <div class="text-xs text-slate-200 leading-snug mt-0.5">
          Utracono połączenie z panelem serwera — ponawiam łączenie...
        </div>
      </div>
    </div>

    <div
      v-else-if="state.isAuthenticated.value && state.fxsOutdated.value && !dismissedUpdate"
      class="pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl bg-[#111625] text-white shadow-2xl border-l-[3px] border-l-amber-400"
    >
      <AlertTriangle class="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
      <div class="flex-1 min-w-0">
        <div class="text-[11px] font-bold uppercase tracking-wider text-amber-400">Aktualizacja</div>
        <div class="text-xs text-slate-200 leading-snug mt-0.5">
          Dostępny nowy artefakt FXServer v{{ state.fxsOutdated.value.version }}
        </div>
      </div>
      <button
        type="button"
        class="p-1 rounded-md text-slate-500 hover:text-white hover:bg-white/5 transition-colors shrink-0"
        @click="dismissedUpdate = true"
      >
        <X class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>
