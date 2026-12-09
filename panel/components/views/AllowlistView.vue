<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Check, Plus, RefreshCw, Search, Trash2, X } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import { tsToLocaleDateTimeString } from '../../utils/dateTime';

const state = usePanelState();
const { callApi } = useBackendApi();

const activeTab = ref<'requests' | 'approvals'>('requests');
const requests = ref<any[]>([]);
const approvals = ref<any[]>([]);
const newestVisible = ref(0);
const searchInput = ref('');
const newIdentifier = ref('');
const isLoading = ref(false);

async function loadData() {
  isLoading.value = true;
  const [reqResp, appResp] = await Promise.all([
    callApi<any>({ method: 'GET', path: '/whitelist/requests', queryParams: { searchString: searchInput.value.trim(), page: 1 } }),
    callApi<any>({ method: 'GET', path: '/whitelist/approvals', queryParams: { searchString: searchInput.value.trim() } }),
  ]);
  isLoading.value = false;
  if (reqResp?.requests) {
    requests.value = reqResp.requests;
    newestVisible.value = reqResp.newest || 0;
  }
  if (Array.isArray(appResp)) approvals.value = appResp;
}

async function handleRequestAction(action: 'approve' | 'deny' | 'deny_all', reqId?: string) {
  const resp = await callApi<any>({
    method: 'POST',
    path: `/whitelist/requests/${action}`,
    data: action === 'deny_all' ? { newestVisible: String(newestVisible.value) } : { reqId },
    toastLoadingMessage: 'Aktualizacja whitelist...',
  });
  if (resp?.success) {
    state.addToast({ type: 'success', message: 'Zaktualizowano prośby o dołączenie.' });
    await loadData();
  }
}

async function handleApprovalAction(action: 'add' | 'remove', identifier: string) {
  if (!identifier.trim()) return;
  const resp = await callApi<any>({
    method: 'POST',
    path: `/whitelist/approvals/${action}`,
    data: { identifier: identifier.trim() },
    toastLoadingMessage: action === 'add' ? 'Dodawanie do allowlisty...' : 'Usuwanie z allowlisty...',
  });
  if (resp?.success) {
    if (action === 'add') newIdentifier.value = '';
    state.addToast({ type: 'success', message: action === 'add' ? 'Dodano identyfikator.' : 'Usunięto identyfikator.' });
    await loadData();
  }
}

onMounted(loadData);
</script>

<template>
 <div class="space-y-5">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Allowlista serwera</h1>
 <p class="text-sm text-slate-400 mt-0.5">Oczekujące prośby graczy oraz zatwierdzone identyfikatory dostępu.</p>
      </div>
 <div class="flex items-center gap-2">
 <button type="button" class="filter-pill" :class="{ active: activeTab === 'requests'}" @click="activeTab = 'requests'">
          Prośby ({{ requests.length }})
        </button>
 <button type="button" class="filter-pill" :class="{ active: activeTab === 'approvals'}" @click="activeTab = 'approvals'">
          Zatwierdzeni ({{ approvals.length }})
        </button>
 <button type="button" class="bl-btn-secondary" @click="loadData">
 <RefreshCw class="w-4 h-4" :class="isLoading ? 'animate-spin':''" />
        </button>
      </div>
    </div>

 <div class="flex flex-wrap gap-3">
 <div class="relative flex-1 min-w-[240px]">
 <Search class="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
 <input v-model="searchInput" type="text" placeholder="Szukaj po nicku, ID prośby lub Discord..." class="bl-input pl-9" @keyup.enter="loadData" />
      </div>
 <button type="button" class="bl-btn-primary" @click="loadData">Filtruj</button>
      <button
        v-if="activeTab === 'requests' && requests.length"
        type="button"
 class="bl-btn-danger"
        @click="handleRequestAction('deny_all')"
      >
        Odrzuć wszystkie widoczne
      </button>
    </div>

    <!-- Requests Table -->
 <div v-if="activeTab === 'requests'" class="bg-[#161c2e] rounded-xl overflow-hidden">
 <table class="w-full text-sm text-left">
 <thead class="bg-[#1e263d] text-xs font-semibold text-slate-400">
          <tr>
 <th class="px-4 py-3">Gracz</th>
 <th class="px-4 py-3">ID Prośby / Discord</th>
 <th class="px-4 py-3">Ostatnia próba</th>
 <th class="px-4 py-3 text-right">Decyzja</th>
          </tr>
        </thead>
 <tbody class="divide-y divide-white/5">
          <tr v-if="!requests.length">
 <td colspan="4" class="px-4 py-10 text-center text-slate-500">Brak oczekujących próśb.</td>
          </tr>
 <tr v-for="req in requests" :key="req.id" class="hover:bg-white/[0.03]">
 <td class="px-4 py-3 font-semibold text-white">{{ req.playerDisplayName }}</td>
 <td class="px-4 py-3 text-xs font-mono text-slate-300">
 <span class="text-[#2C9BFF] font-bold">{{ req.id }}</span>
 <span v-if="req.discordTag" class="ml-2 text-slate-400">{{ req.discordTag }}</span>
            </td>
 <td class="px-4 py-3 text-xs text-slate-400">{{ tsToLocaleDateTimeString(req.tsLastAttempt) }}</td>
 <td class="px-4 py-3 text-right">
 <div class="inline-flex gap-1.5">
 <button type="button" class="bl-btn-primary px-2.5 py-1.5" @click="handleRequestAction('approve', req.id)">
 <Check class="w-3.5 h-3.5" />
                  <span>Akceptuj</span>
                </button>
 <button type="button" class="bl-btn-danger px-2.5 py-1.5" @click="handleRequestAction('deny', req.id)">
 <X class="w-3.5 h-3.5" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Approvals -->
 <div v-else class="space-y-4">
 <form class="flex flex-wrap gap-2 bg-[#161c2e] rounded-xl p-4" @submit.prevent="handleApprovalAction('add', newIdentifier)">
 <input v-model="newIdentifier" type="text" placeholder="discord:123456789 lub license:abcdef..." class="bl-input flex-1 min-w-[260px] font-mono" />
 <button type="submit" class="bl-btn-primary">
 <Plus class="w-4 h-4" />
          <span>Dodaj wstępne zatwierdzenie</span>
        </button>
      </form>

 <div class="bg-[#161c2e] rounded-xl overflow-hidden">
 <table class="w-full text-sm text-left">
 <thead class="bg-[#1e263d] text-xs font-semibold text-slate-400">
            <tr>
 <th class="px-4 py-3">Gracz</th>
 <th class="px-4 py-3">Identyfikator</th>
 <th class="px-4 py-3">Zatwierdził</th>
 <th class="px-4 py-3 text-right">Usuń</th>
            </tr>
          </thead>
 <tbody class="divide-y divide-white/5">
            <tr v-if="!approvals.length">
 <td colspan="4" class="px-4 py-10 text-center text-slate-500">Brak zatwierdzonych wpisów.</td>
            </tr>
 <tr v-for="app in approvals" :key="app.identifier" class="hover:bg-white/[0.03]">
 <td class="px-4 py-3 font-semibold text-white">{{ app.playerName }}</td>
 <td class="px-4 py-3 text-xs font-mono text-[#2C9BFF]">{{ app.identifier }}</td>
 <td class="px-4 py-3 text-xs text-slate-400">{{ app.approvedBy }} &middot; {{ tsToLocaleDateTimeString(app.tsApproved) }}</td>
 <td class="px-4 py-3 text-right">
 <button type="button" class="bl-btn-danger px-2.5 py-1.5" @click="handleApprovalAction('remove', app.identifier)">
 <Trash2 class="w-3.5 h-3.5" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
