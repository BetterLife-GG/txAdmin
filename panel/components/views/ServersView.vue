<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Globe, Loader2, Pencil, Plus, Save, Server, Trash2, X } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import type { GlobalConfigSettingsType, ServerDbMode, ServerSummaryType } from '@shared/multiServerTypes';

type ServersApiResp = {
  servers: ServerSummaryType[];
  availableProfiles: { profileName: string; profilePath: string; serverName?: string }[];
};

const state = usePanelState();
const { authedFetch } = useBackendApi();

const servers = ref<ServerSummaryType[]>([]);
const availableProfiles = ref<ServersApiResp['availableProfiles']>([]);
const isLoading = ref(true);
const isSaving = ref(false);

const addOpen = ref(false);
const addName = ref('');
const addSlug = ref('');
const addDbMode = ref<ServerDbMode>('shared');
const addCustomFxsPath = ref('');
const addImportProfile = ref('');

const editTarget = ref<ServerSummaryType | null>(null);
const editName = ref('');
const editSlug = ref('');
const editDbMode = ref<ServerDbMode>('shared');
const editCustomFxsPath = ref('');
const editAutoStart = ref(false);

const oauthClientId = ref('');
const oauthClientSecret = ref('');
const limiterMinutes = ref(15);
const limiterAttempts = ref(15);
const disableNuiSourceCheck = ref(false);

function toSlug(val: string) {
  return val.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
}

async function loadAll() {
  isLoading.value = true;
  try {
    const [srvResp, globResp] = await Promise.all([
      authedFetch<ServersApiResp>('/servers'),
      authedFetch<{ settings?: GlobalConfigSettingsType }>('/globalSettings'),
    ]);
    if (srvResp?.servers) {
      servers.value = srvResp.servers;
      availableProfiles.value = srvResp.availableProfiles ?? [];
      state.serversList.value = srvResp.servers;
    }
    if (globResp?.settings) {
      oauthClientId.value = globResp.settings.discordOAuth?.clientId ?? '';
      oauthClientSecret.value = globResp.settings.discordOAuth?.clientSecret ?? '';
      limiterMinutes.value = globResp.settings.webServer?.limiterMinutes ?? 15;
      limiterAttempts.value = globResp.settings.webServer?.limiterAttempts ?? 15;
      disableNuiSourceCheck.value = Boolean(globResp.settings.webServer?.disableNuiSourceCheck);
    }
  } finally {
    isLoading.value = false;
  }
}

async function createServer() {
  if (!addName.value.trim() || !addSlug.value.trim()) {
    state.addToast({ type: 'error', message: 'Enter both server name and slug.' });
    return;
  }
  isSaving.value = true;
  try {
    const resp = await authedFetch<any>('/servers', {
      method: 'POST',
      body: {
        name: addName.value.trim(),
        slug: toSlug(addSlug.value),
        dbMode: addDbMode.value,
        customFxsPath: addCustomFxsPath.value.trim() || undefined,
        importProfileName: addImportProfile.value || undefined,
      },
    });
    if (resp?.error) {
      state.addToast({ type: 'error', message: resp.error });
    } else {
      state.addToast({ type: 'success', message: `Server '${resp.server?.name}' created.` });
      addOpen.value = false;
      addName.value = '';
      addSlug.value = '';
      await loadAll();
    }
  } finally {
    isSaving.value = false;
  }
}

function openEdit(srv: ServerSummaryType) {
  editTarget.value = srv;
  editName.value = srv.name;
  editSlug.value = srv.slug;
  editDbMode.value = srv.dbMode;
  editCustomFxsPath.value = srv.customFxsPath ?? '';
  editAutoStart.value = Boolean(srv.autoStart);
}

async function saveEdit() {
  if (!editTarget.value) return;
  isSaving.value = true;
  try {
    const resp = await authedFetch<any>(`/servers/${encodeURIComponent(editTarget.value.slug)}/update`, {
      method: 'POST',
      body: {
        name: editName.value.trim(),
        slug: toSlug(editSlug.value),
        dbMode: editDbMode.value,
        customFxsPath: editCustomFxsPath.value.trim() || null,
        autoStart: editAutoStart.value,
      },
    });
    if (resp?.error) {
      state.addToast({ type: 'error', message: resp.error });
    } else {
      state.addToast({ type: 'success', message: 'Server updated.' });
      editTarget.value = null;
      await loadAll();
    }
  } finally {
    isSaving.value = false;
  }
}

function deleteServer(srv: ServerSummaryType) {
  state.openConfirm({
    title: 'Delete Server Instance',
    message: `Remove server instance '${srv.name}' (/${srv.slug}) from BetterLife registry?`,
    isDanger: true,
    confirmLabel: 'Remove Server',
    onConfirm: async () => {
      const resp = await authedFetch<any>(`/servers/${encodeURIComponent(srv.slug)}/delete`, {
        method: 'POST',
        body: { deleteFiles: false },
      });
      if (resp?.error) state.addToast({ type: 'error', message: resp.error });
      else {
        state.addToast({ type: 'success', message: `Removed '${srv.name}'.` });
        await loadAll();
      }
    },
  });
}

async function saveGlobalSettings() {
  isSaving.value = true;
  try {
    const resp = await authedFetch<any>('/globalSettings', {
      method: 'POST',
      body: {
        discordOAuth: {
          clientId: oauthClientId.value.trim() || null,
          clientSecret: oauthClientSecret.value.trim() || null,
        },
        webServer: {
          limiterMinutes: Math.max(1, Number(limiterMinutes.value) || 15),
          limiterAttempts: Math.max(1, Number(limiterAttempts.value) || 15),
          disableNuiSourceCheck: disableNuiSourceCheck.value,
        },
      },
    });
    if (resp?.error) state.addToast({ type: 'error', message: resp.error });
    else state.addToast({ type: 'success', message: 'Global settings saved.' });
  } finally {
    isSaving.value = false;
  }
}

onMounted(loadAll);
</script>

<template>
 <div class="space-y-6">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Instancje i ustawienia globalne</h1>
 <p class="text-sm text-slate-400 mt-0.5">Zarządzaj instancjami FXServer, OAuth Discord oraz limitami bezpieczeństwa.</p>
      </div>
 <button type="button" class="bl-btn-primary" @click="addOpen = true">
 <Plus class="w-4 h-4" />
        <span>Dodaj instancję</span>
      </button>
    </div>

 <div v-if="isLoading" class="py-12 flex justify-center">
 <Loader2 class="w-8 h-8 animate-spin text-[#2C9BFF]" />
    </div>

    <template v-else>
 <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          v-for="srv in servers"
          :key="srv.slug"
 class="bg-[#161c2e] rounded-xl p-5 space-y-3"
 :class="srv.slug === state.activeServerSlug.value ? '-[#2C9BFF]/50':'-white/10'"
        >
 <div class="flex items-center justify-between">
 <div class="flex items-center gap-3">
 <Server class="w-4 h-4 text-[#2C9BFF]" />
              <div>
 <div class="text-sm font-bold text-white">{{ srv.name }}</div>
 <div class="text-xs font-mono text-[#2C9BFF]">/s/{{ srv.slug }}</div>
              </div>
            </div>
 <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/5 text-slate-300">
              {{ srv.health }} &middot; {{ srv.playerCount }} online
            </span>
          </div>

 <div class="text-xs font-mono text-slate-400 space-y-0.5">
            <div>Baza: {{ srv.dbMode }}</div>
            <div>Auto-start: {{ srv.autoStart ? 'Włączony' : 'Wyłączony' }}</div>
          </div>

 <div class="flex items-center justify-between pt-2">
 <button type="button" class="bl-btn-secondary py-1.5" @click="state.switchServer(srv.slug, { subRoute:'/'})">
              Otwórz przegląd
            </button>
 <div class="flex items-center gap-1.5">
 <button type="button" class="bl-btn-secondary py-1.5" @click="openEdit(srv)">
 <Pencil class="w-3.5 h-3.5" />
              </button>
 <button v-if="!srv.isDefault" type="button" class="bl-btn-danger py-1.5" @click="deleteServer(srv)">
 <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Global Platform Settings -->
 <div class="bg-[#161c2e] rounded-xl p-5 space-y-4">
 <div class="flex items-center gap-2 pb-2">
 <Globe class="w-4 h-4 text-pink-400" />
 <h2 class="text-sm font-semibold text-white">Ustawienia globalne platformy</h2>
        </div>

 <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
 <div class="space-y-1.5">
 <label class="text-xs font-medium text-slate-300">Discord OAuth Client ID</label>
 <input v-model="oauthClientId" type="text" class="bl-input font-mono" />
          </div>
 <div class="space-y-1.5">
 <label class="text-xs font-medium text-slate-300">Discord OAuth Client Secret</label>
 <input v-model="oauthClientSecret" type="password" class="bl-input font-mono" />
          </div>
 <div class="space-y-1.5">
 <label class="text-xs font-medium text-slate-300">Okno limitera logowania (minuty)</label>
 <input v-model.number="limiterMinutes" type="number" min="1" class="bl-input font-mono" />
          </div>
 <div class="space-y-1.5">
 <label class="text-xs font-medium text-slate-300">Maksymalna liczba prób logowania</label>
 <input v-model.number="limiterAttempts" type="number" min="1" class="bl-input font-mono" />
          </div>
        </div>

 <label class="flex items-center gap-2 text-xs text-white cursor-pointer">
          <input v-model="disableNuiSourceCheck" type="checkbox" />
          <span>Disable NUI WebPipe origin verification (Dev only)</span>
        </label>

 <div class="flex justify-end">
 <button type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveGlobalSettings">
 <Save class="w-3.5 h-3.5" />
            <span>Save Global Settings</span>
          </button>
        </div>
      </div>
    </template>

    <!-- Add Server Modal (NO backdrop click dismissal) -->
    <div v-if="addOpen" class="fixed inset-0 z-[8000] bg-black/80 flex items-center justify-center p-4">
      <div class="w-full max-w-lg bg-[#131826] rounded-2xl overflow-hidden shadow-2xl">
        <div class="flex items-center justify-between px-5 py-4 bg-[#111625]">
          <h3 class="text-sm font-semibold text-white">Nowa instancja serwera</h3>
          <button type="button" class="text-slate-400 hover:text-white" @click="addOpen = false"><X class="w-5 h-5" /></button>
        </div>
 <div class="p-5 space-y-3">
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Server Display Name</label>
 <input v-model="addName" type="text" class="bl-input" @input="addSlug = toSlug(addName)" />
          </div>
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">URL Slug</label>
 <input v-model="addSlug" type="text" class="bl-input font-mono" />
          </div>
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Database Mode</label>
            <BlSelect
              v-model="addDbMode"
              :options="[
                { value: 'shared', label: 'Shared (shared bans/players DB)' },
                { value: 'isolated', label: 'Isolated (separate SQLite/JSON DB)' },
              ]"
            />
          </div>
 <div v-if="availableProfiles.length" class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Import Existing Profile (Optional)</label>
            <BlSelect
              v-model="addImportProfile"
              :options="[
                { value: '', label: '-- Create Fresh Profile --' },
                ...availableProfiles.map((p) => ({
                  value: p.profileName,
                  label: `${p.profileName} (${p.serverName || p.profilePath})`,
                })),
              ]"
            />
          </div>
        </div>
 <div class="flex justify-end gap-2 px-5 py-3 bg-[#111625]">
 <button type="button" class="bl-btn-secondary" @click="addOpen = false">Cancel</button>
 <button type="button" class="bl-btn-primary" :disabled="isSaving" @click="createServer">Create</button>
        </div>
      </div>
    </div>

    <!-- Edit Server Modal (NO backdrop click dismissal) -->
    <div v-if="editTarget" class="fixed inset-0 z-[8000] bg-black/80 flex items-center justify-center p-4">
      <div class="w-full max-w-lg bg-[#131826] rounded-2xl overflow-hidden shadow-2xl">
        <div class="flex items-center justify-between px-5 py-4 bg-[#111625]">
          <h3 class="text-sm font-semibold text-white">Edycja instancji: {{ editTarget.name }}</h3>
          <button type="button" class="text-slate-400 hover:text-white" @click="editTarget = null"><X class="w-5 h-5" /></button>
        </div>
 <div class="p-5 space-y-3">
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Display Name</label>
 <input v-model="editName" type="text" class="bl-input" />
          </div>
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">URL Slug</label>
 <input v-model="editSlug" type="text" class="bl-input font-mono" />
          </div>
 <div class="space-y-1">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Custom FXServer Path (Optional)</label>
 <input v-model="editCustomFxsPath" type="text" class="bl-input font-mono" />
          </div>
 <label class="flex items-center gap-2 text-xs text-white cursor-pointer pt-1">
            <input v-model="editAutoStart" type="checkbox" />
            <span>Auto-start FXServer on boot</span>
          </label>
        </div>
 <div class="flex justify-end gap-2 px-5 py-3 bg-[#111625]">
 <button type="button" class="bl-btn-secondary" @click="editTarget = null">Cancel</button>
 <button type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveEdit">Save Changes</button>
        </div>
      </div>
    </div>
  </div>
</template>
