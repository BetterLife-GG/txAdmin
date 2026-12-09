<script setup lang="ts">
import { ref } from 'vue';
import { Ban } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';

const state = usePanelState();
const { callApi } = useBackendApi();

const identifiers = ref('');
const reason = ref('');
const duration = ref('permanent');
const isSaving = ref(false);

async function submitLegacyBan() {
  const ids = identifiers.value
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!ids.length || reason.value.trim().length < 3) {
    state.addToast({ type: 'error', message: 'Enter at least one identifier and a valid reason.' });
    return;
  }
  isSaving.value = true;
  try {
    const resp = await callApi<any>({
      method: 'POST',
      path: '/history/addLegacyBan',
      data: { identifiers: ids, reason: reason.value.trim(), duration: duration.value },
      toastLoadingMessage: 'Adding identifier ban...',
      toastSuccessMessage: 'Identifier ban added.',
    });
    if (resp && !resp.error) {
      state.navigateTo('/history');
    }
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
 <div class="space-y-5 max-w-2xl">
 <div class="flex items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Zbanuj identyfikatory offline</h1>
 <p class="text-sm text-slate-400 mt-0.5">Nałóż ban na konkretne license, Discord, FiveM lub Steam ID.</p>
      </div>
 <button type="button" class="bl-btn-secondary" @click="state.navigateTo('/history')">Anuluj</button>
    </div>

 <form class="bl-card p-5 space-y-4" @submit.prevent="submitLegacyBan">
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Identifiers (one per line or comma separated)</label>
        <textarea
          v-model="identifiers"
          rows="4"
 class="bl-input font-mono"
          placeholder="license:abcdef123456...&#10;discord:123456789012345678"
          required
        />
      </div>

 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Czas trwania</label>
        <BlSelect
          v-model="duration"
          :options="[
            { value: '2h', label: '2 godziny' },
            { value: '1d', label: '1 dzień' },
            { value: '2d', label: '2 dni' },
            { value: '1w', label: '1 tydzień' },
            { value: 'permanent', label: 'Permanentny' },
          ]"
        />
      </div>

 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Reason</label>
 <textarea v-model="reason" rows="3" class="bl-input" required placeholder="Reason for ban..." />
      </div>

 <div class="flex justify-end">
 <button type="submit" class="bl-btn-danger" :disabled="isSaving">
 <Ban class="w-4 h-4" />
          <span>Issue Identifier Ban</span>
        </button>
      </div>
    </form>
  </div>
</template>
