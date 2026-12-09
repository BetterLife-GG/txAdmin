<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { KeyRound, ShieldCheck, X } from 'lucide-vue-next';

const { accountModalOpen, authData, addToast } = usePanelState();
const { callApi } = useBackendApi();

const activeTab = ref<'password' | 'identifiers'>('password');
const oldPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const fivemId = ref('');
const discordId = ref('');
const isSaving = ref(false);

watch(accountModalOpen, async (open) => {
  if (!open) return;
  oldPassword.value = '';
  newPassword.value = '';
  confirmPassword.value = '';
  const selfData = await callApi<any>({ method: 'GET', path: '/auth/self' });
  if (selfData && typeof selfData === 'object') {
    fivemId.value = selfData.providers?.citizenfx?.id ?? '';
    discordId.value = selfData.providers?.discord?.id ?? '';
  }
});

function closeModal() {
  if (authData.value && authData.value.isTempPassword) return;
  accountModalOpen.value = false;
}

async function savePassword() {
  if (newPassword.value !== confirmPassword.value) {
    addToast({ type: 'error', message: 'New passwords do not match.' });
    return;
  }
  isSaving.value = true;
  try {
    const res = await callApi<any>({
      method: 'POST',
      path: '/auth/changePassword',
      data: {
        oldPassword: oldPassword.value || undefined,
        newPassword: newPassword.value,
      },
      toastLoadingMessage: 'Updating password...',
    });
    if (res && !res.error && res.type !== 'error') {
      if (authData.value) {
        authData.value = { ...authData.value, isTempPassword: false };
      }
      oldPassword.value = '';
      newPassword.value = '';
      confirmPassword.value = '';
      addToast({ type: 'success', message: 'Password updated.' });
      accountModalOpen.value = false;
    }
  } finally {
    isSaving.value = false;
  }
}

async function saveIdentifiers() {
  isSaving.value = true;
  try {
    await callApi({
      method: 'POST',
      path: '/auth/changeIdentifiers',
      data: {
        fivem: fivemId.value.trim(),
        discord: discordId.value.trim(),
      },
      toastLoadingMessage: 'Saving identifiers...',
    });
  } finally {
    isSaving.value = false;
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && accountModalOpen.value) {
    closeModal();
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <div
    v-if="accountModalOpen && authData"
 class="fixed inset-0 z-[8500] bg-black/80 flex items-center justify-center p-4"
  >
 <div class="w-full max-w-lg bg-[#131826] rounded-2xl overflow-hidden shadow-2xl">
 <div class="flex items-center justify-between px-5 py-4 bg-[#111625]">
 <div class="flex items-center gap-2.5">
 <KeyRound class="w-4 h-4 text-[#2C9BFF]" />
 <h3 class="text-sm font-semibold text-white">
            {{ authData.isTempPassword ? 'Witaj w BetterLife!' : `Konto: ${authData.name}` }}
          </h3>
        </div>
        <button
          v-if="!authData.isTempPassword"
          type="button"
 class="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          @click="closeModal"
        >
 <X class="w-4 h-4" />
        </button>
      </div>

 <div class="grid grid-cols-2 bg-[#111625]">
        <button
          type="button"
 class="py-2.5 text-xs font-semibold border-b-2 transition-colors"
 :class="activeTab === 'password'? '-[#2C9BFF] text-[#2C9BFF]':'-transparent text-slate-400 hover:text-white'"
          @click="activeTab = 'password'"
        >
          Hasło
        </button>
        <button
          type="button"
          :disabled="authData.isTempPassword"
 class="py-2.5 text-xs font-semibold border-b-2 transition-colors disabled:opacity-40"
 :class="activeTab === 'identifiers'? '-[#2C9BFF] text-[#2C9BFF]':'-transparent text-slate-400 hover:text-white'"
          @click="activeTab = 'identifiers'"
        >
          Identyfikatory
        </button>
      </div>

 <form v-if="activeTab === 'password'" class="p-5 space-y-4" @submit.prevent="savePassword">
 <div v-if="authData.isTempPassword" class="p-3 bg-amber-500/10 text-xs text-amber-300">
          You are using a temporary password. Please set a new password to continue.
        </div>
 <div v-else class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase tracking-wider text-[#8A96A8]">Current Password</label>
 <input v-model="oldPassword" type="password" class="bl-input" required />
        </div>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase tracking-wider text-[#8A96A8]">New Password</label>
 <input v-model="newPassword" type="password" class="bl-input" minlength="6" required />
        </div>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase tracking-wider text-[#8A96A8]">Confirm New Password</label>
 <input v-model="confirmPassword" type="password" class="bl-input" minlength="6" required />
        </div>
 <div class="flex justify-end gap-2 pt-2">
 <button v-if="!authData.isTempPassword" type="button" class="bl-btn-secondary" @click="closeModal">
            Cancel
          </button>
 <button type="submit" class="bl-btn-primary" :disabled="isSaving">
            Save Password
          </button>
        </div>
      </form>

 <form v-else class="p-5 space-y-4" @submit.prevent="saveIdentifiers">
 <div class="p-3 bg-white/[0.03] text-xs text-[#8A96A8] flex items-center gap-2">
 <ShieldCheck class="w-4 h-4 text-[#00AAFF] shrink-0" />
          <span>Link your Cfx.re and Discord IDs used for OAuth login & server admin sync.</span>
        </div>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase tracking-wider text-[#8A96A8]">Cfx.re / CitizenFX ID</label>
 <input v-model="fivemId" type="text" class="bl-input font-mono" placeholder="fivem:123456" />
        </div>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase tracking-wider text-[#8A96A8]">Discord User ID</label>
 <input v-model="discordId" type="text" class="bl-input font-mono" placeholder="discord:123456789012345678" />
        </div>
 <div class="flex justify-end gap-2 pt-2">
 <button type="button" class="bl-btn-secondary" @click="closeModal">Cancel</button>
 <button type="submit" class="bl-btn-primary" :disabled="isSaving">Save Identifiers</button>
        </div>
      </form>
    </div>
  </div>
</template>
