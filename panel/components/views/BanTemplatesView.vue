<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Loader2, Plus, Save, Trash2 } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import type { BanTemplatesDataType } from '@shared/otherTypes';

const { callApi } = useBackendApi();
const state = usePanelState();

const templates = ref<BanTemplatesDataType[]>([]);
const isLoading = ref(true);
const isSaving = ref(false);

async function loadTemplates() {
  isLoading.value = true;
  try {
    const resp = await callApi<BanTemplatesDataType[]>({ method: 'GET', path: '/settings/banTemplates' });
    if (Array.isArray(resp)) templates.value = resp;
  } finally {
    isLoading.value = false;
  }
}

function addTemplate() {
  const id = Math.random().toString(36).slice(2, 10);
  templates.value.push({
    id,
    reason: 'New ban reason',
    duration: { value: 2, unit: 'days' },
  });
}

function removeTemplate(idx: number) {
  templates.value.splice(idx, 1);
}

async function saveTemplates() {
  isSaving.value = true;
  try {
    await callApi({
      method: 'POST',
      path: '/settings/banTemplates',
      data: templates.value,
      toastLoadingMessage: 'Saving ban templates...',
      toastSuccessMessage: 'Ban templates saved.',
    });
  } finally {
    isSaving.value = false;
  }
}

onMounted(loadTemplates);
</script>

<template>
 <div class="space-y-5">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Szablony banów</h1>
 <p class="text-sm text-slate-400 mt-0.5">Predefiniowane powody i czasy trwania banów.</p>
      </div>
 <div class="flex items-center gap-2">
 <button type="button" class="bl-btn-secondary" @click="state.navigateTo('/history')">Powrót</button>
 <button type="button" class="bl-btn-secondary" @click="addTemplate"><Plus class="w-3.5 h-3.5" /> Dodaj</button>
 <button type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveTemplates">
 <Save class="w-3.5 h-3.5" /> Zapisz
        </button>
      </div>
    </div>

 <div v-if="isLoading" class="py-12 flex justify-center">
 <Loader2 class="w-7 h-7 animate-spin text-[#2C9BFF]" />
    </div>
 <div v-else class="space-y-2.5">
 <div v-if="!templates.length" class="bl-card p-8 text-center text-xs text-[var(--bl-muted)]">
        No ban templates defined.
      </div>
      <div
        v-for="(tpl, idx) in templates"
        :key="tpl.id"
 class="bl-card p-3 grid grid-cols-1 md:grid-cols-[1fr_180px_140px_44px] gap-2.5 items-center"
      >
 <input v-model="tpl.reason" type="text" class="bl-input" placeholder="Ban reason" />
        <BlSelect
          :model-value="tpl.duration === 'permanent' ? 'permanent' : tpl.duration.unit"
          :options="[
            { value: 'hours', label: 'Godziny' },
            { value: 'days', label: 'Dni' },
            { value: 'weeks', label: 'Tygodnie' },
            { value: 'months', label: 'Miesiące' },
            { value: 'permanent', label: 'Permanentny' },
          ]"
          @update:model-value="(v: any) => {
            tpl.duration = v === 'permanent' ? 'permanent' : { value: typeof tpl.duration === 'object' ? tpl.duration.value : 2, unit: v };
          }"
        />
        <input
          v-if="tpl.duration !== 'permanent'"
          v-model.number="tpl.duration.value"
          type="number"
          min="1"
 class="bl-input font-mono"
        />
 <div v-else class="text-xs font-mono text-red-400 text-center">PERM</div>
 <button type="button" class="bl-btn-danger px-0 justify-center h-9" @click="removeTemplate(idx)">
 <Trash2 class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>
