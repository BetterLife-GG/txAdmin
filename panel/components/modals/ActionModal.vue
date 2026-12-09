<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { Fingerprint, Gavel, Loader2, Undo2, X } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import { tsToLocaleDateTimeString } from '../../utils/dateTime';
import type { HistoryActionModalResp, HistoryActionModalSuccess } from '@shared/historyApiTypes';

const state = usePanelState();
const { callApi } = useBackendApi();

const isLoading = ref(false);
const errorText = ref('');
const actionData = ref<HistoryActionModalSuccess | null>(null);
const isRevoking = ref(false);

async function loadAction() {
  const actionId = state.actionModalId.value;
  if (!actionId) return;
  isLoading.value = true;
  errorText.value = '';
  actionData.value = null;

  const resp = await callApi<HistoryActionModalResp>({
    method: 'GET',
    path: '/history/action',
    queryParams: { id: actionId },
  });

  isLoading.value = false;
  if (!resp) {
    errorText.value = 'Failed to load action details.';
    return;
  }
  if ('error' in resp) {
    errorText.value = resp.error;
    return;
  }
  actionData.value = resp;
}

watch(
  () => [state.actionModalOpen.value, state.actionModalId.value] as const,
  ([open]) => {
    if (open) loadAction();
  }
);

function closeModal() {
  state.actionModalOpen.value = false;
}

async function revokeAction() {
  if (!actionData.value) return;
  isRevoking.value = true;
  try {
    await callApi({
      method: 'POST',
      path: '/history/revokeAction',
      data: { actionId: actionData.value.action.id },
      toastLoadingMessage: 'Revoking action...',
      toastSuccessMessage: 'Action revoked.',
    });
    await loadAction();
  } finally {
    isRevoking.value = false;
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && state.actionModalOpen.value) closeModal();
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
 <div v-if="state.actionModalOpen.value" class="fixed inset-0 z-[7500] bg-black/80 flex items-center justify-center p-4">
 <div class="w-full max-w-xl max-h-[85vh] flex flex-col bg-[#131826] rounded-2xl overflow-hidden shadow-2xl">
 <div class="flex items-center justify-between px-6 py-4 bg-[#111625]">
 <div class="flex items-center gap-2.5">
 <Gavel class="w-4 h-4 text-pink-400" />
 <h3 class="text-sm font-semibold text-white">
            Akcja #{{ state.actionModalId.value }}
          </h3>
        </div>
 <button type="button" class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5" @click="closeModal">
 <X class="w-4 h-4" />
        </button>
      </div>

 <div class="flex-1 overflow-y-auto p-6 space-y-4">
 <div v-if="isLoading" class="py-12 flex justify-center">
 <Loader2 class="w-7 h-7 animate-spin text-[#2C9BFF]" />
        </div>
 <div v-else-if="errorText" class="p-3 rounded-xl bg-red-500/10 text-xs text-red-300">
          {{ errorText }}
        </div>
        <template v-else-if="actionData">
          <div class="divide-y divide-white/[0.05] text-xs">
            <div class="grid grid-cols-2 gap-4 py-2.5">
              <div>
                <div class="text-[11px] font-medium text-slate-500">Typ</div>
                <div class="text-sm font-bold uppercase mt-0.5" :class="actionData.action.type === 'ban'? 'text-red-400':'text-amber-300'">
                  {{ actionData.action.type }}
                </div>
              </div>
              <div>
                <div class="text-[11px] font-medium text-slate-500">Gracz</div>
                <div class="text-sm font-semibold text-white mt-0.5 truncate">{{ actionData.action.playerName || 'Nieznany'}}</div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4 py-2.5">
              <div>
                <div class="text-[11px] font-medium text-slate-500">Administrator</div>
                <div class="text-xs font-mono text-white mt-0.5">{{ actionData.action.author }}</div>
              </div>
              <div>
                <div class="text-[11px] font-medium text-slate-500">Data</div>
                <div class="text-xs font-mono text-white mt-0.5">{{ tsToLocaleDateTimeString(actionData.action.timestamp) }}</div>
              </div>
            </div>
            <div class="py-2.5">
              <div class="text-[11px] font-medium text-slate-500 mb-1">Powód</div>
              <div class="text-sm text-white">{{ actionData.action.reason }}</div>
            </div>
          </div>

          <div v-if="actionData.action.revocation?.timestamp" class="py-3 border-t border-white/[0.05] text-xs text-emerald-300">
            Zdjęte przez <strong class="text-white">{{ actionData.action.revocation.author }}</strong> ({{ tsToLocaleDateTimeString(actionData.action.revocation.timestamp) }})
          </div>

          <div v-if="actionData.action.ids?.length" class="pt-2 border-t border-white/[0.05] space-y-1.5">
            <div class="flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <Fingerprint class="w-3.5 h-3.5 text-[#2C9BFF]" />
              <span>Powiązane identyfikatory ({{ actionData.action.ids.length }})</span>
            </div>
            <div class="max-h-36 overflow-y-auto divide-y divide-white/[0.05]">
              <div
                v-for="idStr in actionData.action.ids"
                :key="idStr"
                class="py-1.5 text-xs font-mono text-slate-300"
              >
                {{ idStr }}
              </div>
            </div>
          </div>
        </template>
      </div>

 <div class="flex items-center justify-between px-6 py-3.5 bg-[#111625]">
        <button
          v-if="actionData && !actionData.action.revocation?.timestamp && state.hasPerm('players.ban')"
          type="button"
 class="bl-btn-danger"
          :disabled="isRevoking"
          @click="revokeAction"
        >
 <Undo2 class="w-3.5 h-3.5" />
          <span>Revoke Action</span>
        </button>
        <div v-else />
 <button type="button" class="bl-btn-secondary" @click="closeModal">Close</button>
      </div>
    </div>
  </div>
</template>
