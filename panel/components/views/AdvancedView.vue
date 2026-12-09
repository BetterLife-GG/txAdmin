<script setup lang="ts">
import { ref } from 'vue';
import { Loader2, Play, SlidersHorizontal } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import type { RunAdvancedCommandResp } from '@shared/advancedCommands';

const { callApi } = useBackendApi();
const action = ref('');
const parameter = ref('');
const output = ref('');
const isRunning = ref(false);

async function runCommand() {
  if (!action.value.trim()) return;
  isRunning.value = true;
  try {
    const resp = await callApi<RunAdvancedCommandResp>({
      method: 'POST',
      path: '/advanced/run',
      data: { action: action.value.trim(), parameter: parameter.value.trim() },
    });
    output.value = resp ? JSON.stringify(resp, null, 2) : 'No output.';
  } finally {
    isRunning.value = false;
  }
}
</script>

<template>
 <div class="space-y-5">
    <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Zaawansowane komendy</h1>
 <p class="text-sm text-slate-400 mt-0.5">Niskopoziomowe komendy diagnostyczne i serwisowe backendu.</p>
    </div>

 <form class="bl-card p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end" @submit.prevent="runCommand">
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Action Key</label>
 <input v-model="action" type="text" class="bl-input font-mono" placeholder="e.g. show_memory" required />
      </div>
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Parameter (Optional)</label>
 <input v-model="parameter" type="text" class="bl-input font-mono" placeholder="parameter" />
      </div>
 <button type="submit" class="bl-btn-primary h-10" :disabled="isRunning">
 <Loader2 v-if="isRunning" class="w-4 h-4 animate-spin" />
 <Play v-else class="w-4 h-4" />
        <span>Execute</span>
      </button>
    </form>

 <div v-if="output" class="bl-card p-4 bg-[#111625]">
 <pre class="font-mono text-xs text-[#C7D2E0] whitespace-pre-wrap break-words">{{ output }}</pre>
    </div>
  </div>
</template>
