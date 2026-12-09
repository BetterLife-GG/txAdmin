<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Crown, KeyRound, Loader2, Pencil, Plus, Shield, Trash2, X } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';

type AdminEntry = {
  name: string;
  master: boolean;
  providers: {
    citizenfx?: { id: string; identifier: string };
    discord?: { id: string; identifier: string };
  };
  permissions: string[];
  allowedServers: string[];
  serverPermissions: Record<string, string[]>;
  isSelf: boolean;
};

type AdminListResp = {
  admins: AdminEntry[];
  registeredPermissions: Record<string, string>;
  servers: { slug: string; name: string }[];
  error?: string;
};

const state = usePanelState();
const { authedFetch } = useBackendApi();

const data = ref<AdminListResp | null>(null);
const isLoading = ref(true);
const modalMode = ref<'add' | 'edit' | null>(null);
const isSaving = ref(false);
const createdPassword = ref<string | null>(null);

const formName = ref('');
const formCfxId = ref('');
const formDiscordId = ref('');
const formPerms = ref<string[]>([]);
const formAllServers = ref(true);
const formAllowedServers = ref<string[]>([]);

async function loadAdmins() {
  isLoading.value = true;
  try {
    const res = await authedFetch<AdminListResp>('/adminManager/list');
    data.value = res;
  } finally {
    isLoading.value = false;
  }
}

function openAdd() {
  modalMode.value = 'add';
  formName.value = '';
  formCfxId.value = '';
  formDiscordId.value = '';
  formPerms.value = [];
  formAllServers.value = true;
  formAllowedServers.value = (data.value?.servers ?? []).map((s) => s.slug);
}

function openEdit(adm: AdminEntry) {
  modalMode.value = 'edit';
  formName.value = adm.name;
  formCfxId.value = adm.providers?.citizenfx?.id ?? '';
  formDiscordId.value = adm.providers?.discord?.id ?? '';
  formPerms.value = [...adm.permissions];
  const allSrv = !adm.allowedServers?.length || adm.allowedServers.includes('*');
  formAllServers.value = allSrv;
  formAllowedServers.value = allSrv ? (data.value?.servers ?? []).map((s) => s.slug) : [...adm.allowedServers];
}

function togglePerm(perm: string) {
  if (formPerms.value.includes(perm)) {
    formPerms.value = formPerms.value.filter((p) => p !== perm);
  } else {
    formPerms.value = [...formPerms.value, perm];
  }
}

function toggleServer(slug: string) {
  if (formAllowedServers.value.includes(slug)) {
    formAllowedServers.value = formAllowedServers.value.filter((s) => s !== slug);
  } else {
    formAllowedServers.value = [...formAllowedServers.value, slug];
  }
}

async function saveAdmin() {
  if (!modalMode.value) return;
  const allowedServersPayload = formAllServers.value ? ['*'] : formAllowedServers.value;
  if (!formAllServers.value && !allowedServersPayload.length) {
    state.addToast({ type: 'error', message: 'Select at least one server or enable All Servers.' });
    return;
  }
  isSaving.value = true;
  try {
    const endpoint = modalMode.value === 'add' ? '/adminManager/add' : '/adminManager/edit';
    const resp = await authedFetch<any>(endpoint, {
      method: 'POST',
      body: {
        name: formName.value.trim(),
        citizenfxID: formCfxId.value.trim(),
        discordID: formDiscordId.value.trim(),
        permissions: formPerms.value,
        allowedServers: allowedServersPayload,
      },
    });
    if (resp?.type === 'danger' || resp?.error) {
      state.addToast({ type: 'error', message: resp.message || resp.error || 'Failed to save admin.' });
    } else if (resp?.type === 'showPassword') {
      modalMode.value = null;
      createdPassword.value = resp.password;
      await loadAdmins();
    } else {
      state.addToast({ type: 'success', message: `Admin '${formName.value}' saved.` });
      modalMode.value = null;
      await loadAdmins();
    }
  } finally {
    isSaving.value = false;
  }
}

function deleteAdmin(adm: AdminEntry) {
  state.openConfirm({
    title: 'Delete Administrator',
    message: `Are you sure you want to remove administrator '${adm.name}'?`,
    isDanger: true,
    confirmLabel: 'Delete Admin',
    onConfirm: async () => {
      const resp = await authedFetch<any>('/adminManager/delete', {
        method: 'POST',
        body: { name: adm.name },
      });
      if (resp?.type === 'danger' || resp?.error) {
        state.addToast({ type: 'error', message: resp.message || resp.error });
      } else {
        state.addToast({ type: 'success', message: `Removed '${adm.name}'.` });
        await loadAdmins();
      }
    },
  });
}

onMounted(loadAdmins);
</script>

<template>
 <div class="space-y-4">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Administratorzy i uprawnienia</h1>
 <p class="text-sm text-slate-400 mt-0.5">Zarządzaj kontami administracji, identyfikatorami OAuth oraz dostępem do instancji.</p>
      </div>
 <button type="button" class="bl-btn-primary" @click="openAdd">
 <Plus class="w-4 h-4" />
        <span>Dodaj administratora</span>
      </button>
    </div>

 <div v-if="isLoading" class="py-16 flex justify-center">
 <Loader2 class="w-8 h-8 animate-spin text-[#2C9BFF]" />
    </div>

 <div v-else-if="data?.error" class="bl-card p-4 text-xs text-red-400">
      {{ data.error }}
    </div>

 <div v-else-if="data" class="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
      <div
        v-for="adm in data.admins"
        :key="adm.name"
 class="bg-[#161c2e] rounded-xl p-5 flex flex-col justify-between gap-4"
      >
 <div class="space-y-2.5">
 <div class="flex items-center justify-between gap-2">
 <div class="flex items-center gap-2 min-w-0">
 <Crown v-if="adm.master" class="w-4 h-4 text-pink-400 shrink-0" />
 <Shield v-else class="w-4 h-4 text-[#2C9BFF] shrink-0" />
 <span class="font-bold text-sm text-white truncate">{{ adm.name }}</span>
 <span v-if="adm.isSelf" class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#2C9BFF]/15 text-[#2C9BFF]">Ty</span>
            </div>
 <span class="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/5 text-slate-300">
              {{ adm.master ? 'Master' : `${adm.permissions.length} upr.` }}
            </span>
          </div>

 <div class="space-y-1 text-[11px] font-mono text-[var(--bl-muted)]">
            <div v-if="adm.providers?.citizenfx">Cfx.re: {{ adm.providers.citizenfx.id }}</div>
            <div v-if="adm.providers?.discord">Discord: {{ adm.providers.discord.id }}</div>
 <div class="text-white/75">
              Servers: {{ !adm.allowedServers?.length || adm.allowedServers.includes('*') ? 'All Instances (*)' : adm.allowedServers.join(', ') }}
            </div>
          </div>
        </div>

 <div v-if="!adm.master" class="flex items-center justify-end gap-2 pt-2">
 <button type="button" class="bl-btn-secondary py-1.5" @click="openEdit(adm)">
 <Pencil class="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
 <button v-if="!adm.isSelf" type="button" class="bl-btn-danger py-1.5" @click="deleteAdmin(adm)">
 <Trash2 class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>

    <!-- Created Temp Password Modal (NO backdrop click dismissal) -->
 <div v-if="createdPassword" class="fixed inset-0 z-[8000] bg-black/80 flex items-center justify-center p-4">
 <div class="w-full max-w-md bg-[#131826] rounded-2xl p-6 space-y-4 shadow-2xl">
 <div class="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
 <KeyRound class="w-4 h-4" />
          <span>Utworzono tymczasowe hasło</span>
        </div>
 <p class="text-xs text-slate-400">
          Skopiuj i przekaż jednorazowe hasło nowemu administratorowi. Przy pierwszym logowaniu ustawi własne hasło.
        </p>
 <div class="p-3 bg-[#1e263d] rounded-xl font-mono text-center text-lg font-bold text-white select-all">
          {{ createdPassword }}
        </div>
 <div class="flex justify-end">
 <button type="button" class="bl-btn-primary" @click="createdPassword = null">Gotowe</button>
        </div>
      </div>
    </div>

    <!-- Add/Edit Admin Modal (NO backdrop click dismissal) -->
 <div v-if="modalMode" class="fixed inset-0 z-[8000] bg-black/80 flex items-center justify-center p-4">
 <div class="w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#131826] rounded-2xl overflow-hidden shadow-2xl">
 <div class="flex items-center justify-between px-6 py-4 bg-[#111625]">
 <h3 class="text-sm font-semibold text-white">
            {{ modalMode === 'add' ? 'Nowy administrator' : `Edycja konta: ${formName}` }}
          </h3>
 <button type="button" class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5" @click="modalMode = null">
 <X class="w-4 h-4" />
          </button>
        </div>

 <div class="flex-1 overflow-y-auto p-5 space-y-4">
 <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Username</label>
 <input v-model="formName" :disabled="modalMode === 'edit'" type="text" class="bl-input" required />
            </div>
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Cfx.re ID</label>
 <input v-model="formCfxId" type="text" class="bl-input font-mono" placeholder="fivem:12345" />
            </div>
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Discord ID</label>
 <input v-model="formDiscordId" type="text" class="bl-input font-mono" placeholder="1234567890" />
            </div>
          </div>

 <div class="space-y-2 pt-3">
 <label class="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
              <input v-model="formAllServers" type="checkbox" />
              <span>Allow access to all server instances (*)</span>
            </label>
 <div v-if="!formAllServers" class="flex flex-wrap gap-2">
              <button
                v-for="srv in (data?.servers ?? [])"
                :key="srv.slug"
                type="button"
 class="px-2.5 py-1 text-xs font-mono"
 :class="formAllowedServers.includes(srv.slug) ? '-[#00AAFF] bg-[#00AAFF]/15 text-[#00AAFF]':'-[#1E2430] text-[#8A96A8]'"
                @click="toggleServer(srv.slug)"
              >
                {{ srv.name }} (/{{ srv.slug }})
              </button>
            </div>
          </div>

 <div class="space-y-2 pt-3">
 <div class="text-[11px] font-extrabold uppercase tracking-wider text-[#8A96A8]">Permissions</div>
 <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-1">
              <label
                v-for="(desc, permKey) in (data?.registeredPermissions ?? {})"
                :key="permKey"
 class="flex items-start gap-2 p-2 bg-white/[0.03] text-xs cursor-pointer hover:-[#00AAFF]"
              >
                <input
                  type="checkbox"
                  :checked="formPerms.includes(String(permKey))"
                  @change="togglePerm(String(permKey))"
                />
 <div class="min-w-0">
 <div class="font-mono font-bold text-white truncate">{{ permKey }}</div>
 <div class="text-[10px] text-[#8A96A8]">{{ desc }}</div>
                </div>
              </label>
            </div>
          </div>
        </div>

 <div class="flex justify-end gap-2 px-5 py-3 bg-[#111625]">
 <button type="button" class="bl-btn-secondary" @click="modalMode = null">Cancel</button>
 <button type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveAdmin">
            Save Administrator
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
