<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { AlertTriangle, Terminal, X } from 'lucide-vue-next';

const { confirmDialog, promptDialog } = usePanelState();
const promptValue = ref('');
const isBusy = ref(false);

watch(
  () => promptDialog.value.open,
  (isOpen) => {
    if (isOpen) {
      promptValue.value = promptDialog.value.initialValue ?? '';
    }
  }
);

function closeConfirm() {
  if (isBusy.value) return;
  confirmDialog.value.open = false;
}

async function submitConfirm() {
  if (isBusy.value) return;
  isBusy.value = true;
  try {
    await confirmDialog.value.onConfirm?.();
  } finally {
    isBusy.value = false;
    confirmDialog.value.open = false;
  }
}

function closePrompt() {
  if (isBusy.value) return;
  promptDialog.value.open = false;
}

async function submitPrompt() {
  if (isBusy.value) return;
  if (promptDialog.value.required && !promptValue.value.trim()) return;
  isBusy.value = true;
  try {
    await promptDialog.value.onSubmit?.(promptValue.value);
  } finally {
    isBusy.value = false;
    promptDialog.value.open = false;
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (promptDialog.value.open) closePrompt();
    else if (confirmDialog.value.open) closeConfirm();
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <!-- Confirm Modal (NO backdrop click dismissal) -->
  <div
    v-if="confirmDialog.open"
 class="fixed inset-0 z-[9000] bg-black/80 flex items-center justify-center p-4"
  >
 <div class="w-full max-w-md bg-[#131826] rounded-2xl overflow-hidden shadow-2xl">
 <div class="flex items-center justify-between px-5 py-4 bg-[#111625]">
 <div class="flex items-center gap-2.5">
          <AlertTriangle
 class="w-4 h-4"
 :class="confirmDialog.isDanger ? 'text-red-400':'text-[#2C9BFF]'"
          />
 <h3 class="text-sm font-semibold text-white">
            {{ confirmDialog.title }}
          </h3>
        </div>
        <button
          type="button"
 class="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          @click="closeConfirm"
        >
 <X class="w-4 h-4" />
        </button>
      </div>

 <div class="px-5 py-4 text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
        {{ confirmDialog.message }}
      </div>

 <div class="flex items-center justify-end gap-2 px-5 py-3.5 bg-[#111625]">
 <button type="button" class="bl-btn-secondary" :disabled="isBusy" @click="closeConfirm">
          Anuluj
        </button>
        <button
          type="button"
 :class="confirmDialog.isDanger ? 'bl-btn-danger':'bl-btn-primary'"
          :disabled="isBusy"
          @click="submitConfirm"
        >
          {{ confirmDialog.confirmLabel || 'Potwierdź' }}
        </button>
      </div>
    </div>
  </div>

  <!-- Prompt Modal (NO backdrop click dismissal) -->
  <div
    v-if="promptDialog.open"
 class="fixed inset-0 z-[9000] bg-black/80 flex items-center justify-center p-4"
  >
    <form
 class="w-full bg-[#131826] rounded-2xl overflow-hidden shadow-2xl"
 :class="promptDialog.isWide ? 'max-w-xl':'max-w-md'"
      @submit.prevent="submitPrompt"
    >
 <div class="flex items-center justify-between px-5 py-4 bg-[#111625]">
 <div class="flex items-center gap-2.5">
 <Terminal class="w-4 h-4 text-[#2C9BFF]" />
 <h3 class="text-sm font-semibold text-white">
            {{ promptDialog.title }}
          </h3>
        </div>
        <button
          type="button"
 class="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          @click="closePrompt"
        >
 <X class="w-4 h-4" />
        </button>
      </div>

 <div class="px-5 py-4 space-y-3">
 <p class="text-sm text-slate-300 whitespace-pre-wrap">{{ promptDialog.message }}</p>
        <input
          v-model="promptValue"
          type="text"
 class="bl-input"
          :placeholder="promptDialog.placeholder || ''"
          :required="promptDialog.required"
          autofocus
        />
      </div>

 <div class="flex items-center justify-end gap-2 px-5 py-3 bg-[#111625]">
 <button type="button" class="bl-btn-secondary" :disabled="isBusy" @click="closePrompt">
          Cancel
        </button>
 <button type="submit" class="bl-btn-primary" :disabled="isBusy">
          {{ promptDialog.submitLabel || 'Submit' }}
        </button>
      </div>
    </form>
  </div>
</template>
