<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import {
  Database,
  Eye,
  Plus,
  Radio,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-vue-next';
import { ApiTimeout, useBackendApi } from '../../composables/useApi';
import { useBlAdmin } from '../../composables/useBlAdmin';
import { usePanelState } from '../../composables/usePanelState';
import type { BlAdminDbAccountInspect } from '@shared/blAdminTypes';

const state = usePanelState();
const bl = useBlAdmin();
const { callApi } = useBackendApi();

const searchQuery = ref('');
const searchResults = ref<any[]>([]);
const isSearching = ref(false);
const isInspecting = ref(false);
const accountData = ref<BlAdminDbAccountInspect | null>(null);
const selectedCid = ref<number | null>(null);
const charSubTab = ref<'overview' | 'jobs' | 'bank' | 'inventory'>('overview');

const hireJobIndex = ref('');
const hireGradeId = ref<number>(0);

const giveItemName = ref('');
const giveItemCount = ref(1);
const invFilter = ref('');
const selectedItemMeta = ref<Record<string, any> | null>(null);

const bankMutateTarget = ref<Record<number, { amount: number; reason: string }>>({});
const expandedTxAccountId = ref<number | null>(null);

const selectedChar = computed(() => {
  if (!accountData.value?.characters?.length) return null;
  return (
    accountData.value.characters.find((c) => c.cid === selectedCid.value) ||
    accountData.value.characters[0]
  );
});

const jobsCatalog = computed(() => accountData.value?.jobsCatalog || bl.jobsCatalog.value || []);
const registeredItems = computed(() => accountData.value?.registeredItems || bl.registeredItems.value || []);

const availableGradesForHire = computed(() => {
  const j = jobsCatalog.value.find((x) => x.index === hireJobIndex.value);
  return j?.grades || [];
});

const filteredInventoryItems = computed(() => {
  const items = selectedChar.value?.inventory?.items || [];
  const q = invFilter.value.trim().toLowerCase();
  if (!q) return items;
  return items.filter((it) => it.name.toLowerCase().includes(q) || JSON.stringify(it.meta || {}).toLowerCase().includes(q));
});

const itemLabelMap = computed(() => {
  const map = new Map<string, { label: string; icon?: string; weight: number }>();
  for (const r of registeredItems.value) {
    map.set(r.name, { label: r.label, icon: r.icon, weight: r.weight });
  }
  return map;
});

async function runSearch() {
  isSearching.value = true;
  const resp = await callApi<any>({
    method: 'GET',
    path: '/blAdmin/db/search',
    queryParams: { q: searchQuery.value.trim() },
    timeout: ApiTimeout.MEDIUM,
  });
  isSearching.value = false;
  if (resp?.ok && Array.isArray(resp.results)) {
    searchResults.value = resp.results;
  }
}

async function inspectAccount(target: { discordId?: string; cid?: number; serverId?: number }) {
  isInspecting.value = true;
  selectedItemMeta.value = null;
  const resp = await callApi<any>({
    method: 'GET',
    path: '/blAdmin/db/account',
    queryParams: target as any,
    timeout: ApiTimeout.LONG,
  });
  isInspecting.value = false;
  if (!resp || resp.ok === false) {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Nie udało się załadować konta.' });
    return;
  }
  accountData.value = resp.account;
  if (resp.account?.characters?.length) {
    const stillExists = resp.account.characters.find((c: any) => c.cid === (target.cid ?? selectedCid.value));
    selectedCid.value = stillExists ? stillExists.cid : resp.account.characters[0].cid;
    for (const acc of selectedChar.value?.bankAccounts || []) {
      if (!bankMutateTarget.value[acc.id]) {
        bankMutateTarget.value[acc.id] = { amount: 5000, reason: '' };
      }
    }
  }
  if (!hireJobIndex.value && jobsCatalog.value.length) {
    hireJobIndex.value = jobsCatalog.value[0].index;
    hireGradeId.value = jobsCatalog.value[0].grades[0]?.id ?? 0;
  }
}

async function refreshInspect() {
  if (!accountData.value) return;
  await inspectAccount({ discordId: accountData.value.discordId, cid: selectedCid.value ?? undefined });
}

async function handleJobAction(action: 'setJob' | 'setGrade' | 'fire' | 'switchDuty', jobIndex: string, gradeId?: number) {
  if (!selectedChar.value) return;
  await bl.runAction(action, {
    targetId: selectedChar.value.onlineServerId || undefined,
    cid: selectedChar.value.cid,
    jobIndex,
    gradeId,
  });
  await refreshInspect();
}

async function handleGiveItem() {
  if (!selectedChar.value || !giveItemName.value.trim()) return;
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/db/inventory',
    data: {
      operation: 'give',
      cid: selectedChar.value.cid,
      item: giveItemName.value.trim(),
      count: Number(giveItemCount.value) || 1,
      ignoreChecks: true,
    },
    toastLoadingMessage: 'Dodawanie przedmiotu...',
  });
  if (resp?.ok) {
    state.addToast({ type: 'success', message: resp.message });
    giveItemName.value = '';
    await refreshInspect();
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd dodawania.' });
  }
}

async function handleRemoveItem(itemName: string, slot: number, count: number, itemId?: number) {
  if (!selectedChar.value) return;
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/db/inventory',
    data: {
      operation: 'remove',
      cid: selectedChar.value.cid,
      item: itemName,
      count,
      slot,
      itemId,
    },
    toastLoadingMessage: 'Usuwanie przedmiotu...',
  });
  if (resp?.ok) {
    state.addToast({ type: 'success', message: resp.message });
    await refreshInspect();
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd usuwania.' });
  }
}

async function handleBankAdjust(accountId: number, op: 'add' | 'remove') {
  const form = bankMutateTarget.value[accountId] || { amount: 0, reason: '' };
  if (!form.amount || form.amount <= 0) return;
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/db/bank',
    data: {
      operation: op,
      accountId,
      amount: form.amount,
      reason: form.reason,
    },
    toastLoadingMessage: 'Aktualizacja salda...',
  });
  if (resp?.ok) {
    state.addToast({ type: 'success', message: resp.message });
    await refreshInspect();
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd bankowy.' });
  }
}

async function handleVehicleAction(vehId: number, action: string) {
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/vehicles/action',
    data: { vehId, action },
    toastLoadingMessage: `Pojazd #${vehId}...`,
  });
  if (resp?.ok) {
    state.addToast({ type: 'success', message: resp.message });
    await refreshInspect();
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd pojazdu.' });
  }
}

async function toggleAccountWatch() {
  if (!accountData.value) return;
  const currentlyWatched = Boolean(accountData.value.watchData);
  if (currentlyWatched) {
    await bl.setWatchlist({ discordId: accountData.value.discordId, enabled: false });
    await refreshInspect();
  } else {
    state.openPrompt({
      title: 'Oznacz konto do obserwacji',
      message: `Podaj powód oznaczenia dla ${accountData.value.discordId}:`,
      placeholder: 'Powód...',
      submitLabel: 'Oznacz',
      onSubmit: async (reason) => {
        await bl.setWatchlist({ discordId: accountData.value!.discordId, enabled: true, reason });
        await refreshInspect();
      },
    });
  }
}

watch(
  () => state.dbExplorerTarget.value,
  (target) => {
    if (target && (target.discordId || target.cid || target.serverId)) {
      inspectAccount(target);
      state.dbExplorerTarget.value = null;
    }
  },
  { immediate: true }
);

onMounted(() => {
  bl.ensureCatalogs();
  runSearch();
});
</script>

<template>
 <div class="space-y-6">
    <div>
 <div class="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#00AAFF]">
        BAZA DANYCH // KONTA &amp; POSTACIE
      </div>
 <h1 class="text-2xl font-extrabold uppercase tracking-tight text-white mt-0.5">
        Przeglądarka Graczy i Ekwipunku
      </h1>
    </div>

 <div class="bl-card p-4 space-y-3">
 <div class="flex gap-2">
 <div class="relative flex-1">
 <Search class="w-4 h-4 text-white/35 absolute left-3 top-2.5 pointer-events-none" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Szukaj po Imieniu, CID, Discord ID, Tablicy lub Numerze Konta..."
 class="bl-input pl-9 py-2 text-xs"
            @keyup.enter="runSearch"
          />
        </div>
 <button type="button" class="bl-btn-primary px-5 text-xs" :disabled="isSearching" @click="runSearch">
          {{ isSearching ? 'Szukam...' : 'Szukaj' }}
        </button>
      </div>

 <div v-if="state.playersList.value.length" class="flex items-center gap-1.5 flex-wrap text-[11px]">
 <span class="text-white/40 font-bold uppercase text-[10px] mr-1">Online:</span>
        <button
          v-for="op in state.playersList.value.slice(0, 10)"
          :key="op.netid"
          type="button"
 class="px-2 py-0.5 bg-white/[0.04] hover:bg-white/[0.1] text-white/85 hover:text-[#00AAFF] font-mono text-[11px] transition-colors"
          @click="inspectAccount({ serverId: op.netid })"
        >
          #{{ op.netid }} {{ op.pureName }}
        </button>
      </div>
    </div>

 <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <!-- Search Results -->
 <div class="xl:col-span-4 bl-card overflow-hidden">
 <div class="px-4 py-3 bg-white/[0.02] text-[10px] font-extrabold uppercase tracking-wider text-white/45">
          Wyniki ({{ searchResults.length }})
        </div>
 <div class="max-h-[680px] overflow-y-auto divide-y divide-white/[0.04]">
          <button
            v-for="row in searchResults"
            :key="row.cid"
            type="button"
 class="w-full px-4 py-3 text-left hover:bg-white/[0.04] transition-colors flex items-center justify-between gap-2 -2"
 :class="selectedChar?.cid === row.cid ? 'bg-white/[0.05] -[#00AAFF]':'-transparent'"
            @click="inspectAccount({ discordId: row.discordId, cid: row.cid })"
          >
 <div class="min-w-0">
 <div class="flex items-center gap-2">
 <span class="font-mono text-[11px] font-bold text-[#00AAFF]">#{{ row.cid }}</span>
 <span class="font-bold text-xs text-white truncate">{{ row.fullName || 'Brak danych'}}</span>
 <span v-if="row.isWatched" class="text-[9px] font-extrabold text-[#F53CA5]">OBS</span>
              </div>
 <div class="text-[10px] font-mono text-white/40 truncate mt-0.5">
                {{ row.discordId }} • {{ Math.round((row.playtime || 0) / 60) }}h
              </div>
            </div>
 <span v-if="row.onlineServerId" class="font-mono text-[11px] font-bold text-emerald-400 shrink-0">
              #{{ row.onlineServerId }}
            </span>
          </button>
        </div>
      </div>

      <!-- Dossier -->
 <div class="xl:col-span-8 space-y-4">
 <div v-if="isInspecting" class="bl-card p-12 text-center text-xs text-white/45">
          Wczytywanie postaci, finansów i ekwipunku...
        </div>

 <div v-else-if="!accountData" class="bl-card p-12 text-center space-y-2">
 <Database class="w-7 h-7 text-[#00AAFF] mx-auto opacity-60" />
 <div class="text-sm font-extrabold uppercase text-white">Wybierz postać z listy</div>
 <p class="text-xs text-white/45">
            Pełny podgląd wszystkich postaci konta Discord, prac, kont bankowych, transakcji i ekwipunku offline/online.
          </p>
        </div>

        <template v-else>
          <!-- Account Summary -->
 <div class="bl-card p-5 space-y-4">
 <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
 <div class="flex items-center gap-2.5 flex-wrap">
                  <span
 class="text-[10px] font-extrabold uppercase font-mono"
 :class="accountData.online ? 'text-emerald-400':'text-white/40'"
                  >
                    {{ accountData.online ? `ONLINE #${accountData.onlineServerId}` : 'OFFLINE' }}
                  </span>
 <span class="text-base font-extrabold text-white">
                    {{ accountData.onlineName || selectedChar?.fullName || accountData.discordId }}
                  </span>
 <span class="font-mono text-xs text-white/40">{{ accountData.discordId }}</span>
                </div>
 <div v-if="accountData.watchData" class="text-xs text-[#F53CA5] font-semibold mt-1">
                  Obserwacja: {{ accountData.watchData.reason || 'Brak powodu' }} ({{ accountData.watchData.markedByName || 'Admin' }})
                </div>
              </div>

 <div class="flex flex-wrap items-center gap-1">
                <button
                  v-if="accountData.online && accountData.onlineServerId"
                  type="button"
                  title="Podgląd Live (WebRTC)"
 class="p-2 bg-[#F53CA5]/15 text-[#F53CA5] hover:bg-[#F53CA5]/25"
                  @click="bl.startLiveStream(accountData.onlineServerId, accountData.onlineName || selectedChar?.fullName || '')"
                >
 <Radio class="w-4 h-4" />
                </button>
                <button
                  v-if="accountData.online && accountData.onlineServerId"
                  type="button"
                  title="Karta i akcje gracza"
 class="p-2 bg-white/[0.04] text-white/75 hover:bg-white/[0.09] hover:text-white"
                  @click="state.openPlayerModal({ mutex: state.serverMutex.value || 'current', netid: accountData.onlineServerId })"
                >
 <Eye class="w-4 h-4" />
                </button>
                <button
                  type="button"
                  :title="accountData.watchData ? 'Zdejmij obserwację' : 'Oznacz do obserwacji'"
 class="p-2 transition-colors"
 :class="accountData.watchData ? 'bg-[#F53CA5]/20 text-[#F53CA5]':'bg-white/[0.04] text-white/60 hover:text-[#F53CA5]'"
                  @click="toggleAccountWatch"
                >
 <ShieldAlert class="w-4 h-4" />
                </button>
              </div>
            </div>

            <!-- Character Picker -->
 <div class="bl-sep" />
 <div class="flex flex-wrap gap-2">
              <button
                v-for="ch in accountData.characters"
                :key="ch.cid"
                type="button"
 class="px-3.5 py-2 text-left transition-colors -2"
 :class="
                  selectedChar?.cid === ch.cid
                    ? 'bg-white/[0.06] -[#00AAFF] text-white'
                    :'bg-white/[0.02] -transparent text-white/50 hover:text-white'
                "
                @click="selectedCid = ch.cid"
              >
 <div class="flex items-center gap-2 text-xs font-extrabold">
 <span class="w-1.5 h-1.5 rounded-full" :class="ch.online ? 'bg-emerald-400':'bg-white/25'" />
                  <span>CID #{{ ch.cid }} — {{ ch.fullName }}</span>
                </div>
 <div class="text-[10px] font-mono mt-0.5 opacity-75">
                  {{ ch.jobs.length }} prac • {{ ch.bankAccounts.length }} kont • {{ ch.inventory?.items.length ?? 0 }} slotów
                </div>
              </button>
            </div>
          </div>

          <!-- Selected Character Workspace -->
 <div v-if="selectedChar" class="bl-card p-5 space-y-5">
 <div class="flex flex-wrap xl:flex-nowrap gap-6 overflow-x-auto pb-1">
              <button
                type="button"
 class="pb-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap"
 :class="charSubTab === 'overview'? '-[#00AAFF] text-white':'-transparent text-white/45 hover:text-white'"
                @click="charSubTab = 'overview'"
              >
                Dane &amp; Pojazdy ({{ selectedChar.vehicles.length }})
              </button>
              <button
                type="button"
 class="pb-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap"
 :class="charSubTab === 'jobs'? '-[#00AAFF] text-white':'-transparent text-white/45 hover:text-white'"
                @click="charSubTab = 'jobs'"
              >
                Prace ({{ selectedChar.jobs.length }})
              </button>
              <button
                type="button"
 class="pb-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap"
 :class="charSubTab === 'bank'? '-emerald-400 text-white':'-transparent text-white/45 hover:text-white'"
                @click="charSubTab = 'bank'"
              >
                Bank ({{ selectedChar.bankAccounts.length }})
              </button>
              <button
                type="button"
 class="pb-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap"
 :class="charSubTab === 'inventory'? '-[#F53CA5] text-white':'-transparent text-white/45 hover:text-white'"
                @click="charSubTab = 'inventory'"
              >
                EQ {{ selectedChar.online ? 'LIVE' : 'OFFLINE' }} ({{ selectedChar.inventory?.items.length ?? 0 }})
              </button>
            </div>

            <!-- OVERVIEW & VEHICLES -->
 <div v-if="charSubTab === 'overview'" class="space-y-5">
 <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
 <div class="bg-white/[0.03] p-3">
 <div class="text-[10px] text-white/40 uppercase">Data ur. / Płeć</div>
 <div class="font-bold text-white mt-0.5">{{ selectedChar.dateofbirth || '--'}} ({{ selectedChar.sex || '?'}})</div>
                </div>
 <div class="bg-white/[0.03] p-3">
 <div class="text-[10px] text-white/40 uppercase">Czas gry</div>
 <div class="font-bold font-mono text-white mt-0.5">{{ Math.round((selectedChar.playtime || 0) / 60) }}h</div>
                </div>
 <div class="bg-white/[0.03] p-3">
 <div class="text-[10px] text-white/40 uppercase">Ostatnio online</div>
 <div class="font-bold font-mono text-white mt-0.5">{{ selectedChar.lastPlayed || '--'}}</div>
                </div>
 <div class="bg-white/[0.03] p-3">
 <div class="text-[10px] text-white/40 uppercase">Pozycja</div>
 <div class="font-mono text-[11px] text-white truncate mt-0.5">
                    {{ Math.round(selectedChar.position.x) }}, {{ Math.round(selectedChar.position.y) }}, {{ Math.round(selectedChar.position.z) }}
                  </div>
                </div>
              </div>

 <div class="space-y-2">
 <div class="text-[11px] font-extrabold uppercase tracking-wider text-white/55">
                  Pojazdy postaci ({{ selectedChar.vehicles.length }})
                </div>
 <div v-if="!selectedChar.vehicles.length" class="text-xs text-white/40">Brak zarejestrowanych pojazdów.</div>
 <div v-else class="space-y-1.5">
                  <div
                    v-for="v in selectedChar.vehicles"
                    :key="v.id"
 class="p-3 bg-white/[0.03] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
 <span class="font-mono font-bold text-[#00AAFF]">#{{ v.id }}</span>
 <span class="font-bold text-white mx-2 uppercase">{{ v.model }}</span>
 <span class="px-1.5 py-0.5 bg-white/[0.06] font-mono text-[11px] text-white">{{ v.plate }}</span>
 <span class="text-[11px] text-white/45 ml-2">{{ v.garage || 'brak garażu'}}</span>
                    </div>
 <div class="flex items-center gap-1.5">
 <button type="button" class="bl-btn-secondary text-[10px] py-1 px-2.5" @click="handleVehicleAction(v.id, 'repair')">Napraw</button>
 <button type="button" class="bl-btn-secondary text-[10px] py-1 px-2.5" @click="handleVehicleAction(v.id, 'garage')">Garaż</button>
 <button type="button" class="bl-btn-secondary text-[10px] py-1 px-2.5 text-amber-300" @click="handleVehicleAction(v.id, 'impound')">Impound</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- JOBS -->
 <div v-else-if="charSubTab === 'jobs'" class="space-y-4">
 <div class="grid grid-cols-1 md:grid-cols-12 gap-2 bg-white/[0.03] p-3">
 <div class="md:col-span-5">
                  <BlSelect
                    v-model="hireJobIndex"
                    button-class="text-xs py-1.5"
                    :options="jobsCatalog.map((j) => ({ value: j.index, label: `${j.label} (${j.index})` }))"
                    @change="hireGradeId = availableGradesForHire[0]?.id ?? 0"
                  />
                </div>
 <div class="md:col-span-4">
                  <BlSelect
                    v-model="hireGradeId"
                    button-class="text-xs py-1.5"
                    :options="availableGradesForHire.map((g) => ({ value: g.id, label: `#${g.id} ${g.label} ($${g.salary})` }))"
                  />
                </div>
 <div class="md:col-span-3">
 <button type="button" class="bl-btn-primary w-full py-1.5 text-xs" @click="handleJobAction('setJob', hireJobIndex, hireGradeId)">
 <Plus class="w-3.5 h-3.5" /> Zatrudnij
                  </button>
                </div>
              </div>

 <div v-if="!selectedChar.jobs.length" class="text-xs text-white/40">Postać nie ma aktywnego zatrudnienia.</div>
 <div v-else class="space-y-2">
                <div
                  v-for="job in selectedChar.jobs"
                  :key="job.job"
 class="p-3 bg-white/[0.03] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
 <div class="font-bold text-white">{{ job.jobLabel }} <span class="font-mono text-[#00AAFF]">({{ job.job }})</span></div>
 <div class="text-[11px] text-white/45">
                      {{ job.gradeLabel }} • Wypłata: ${{ job.salary }} • Od: {{ job.hiredAt || '--' }}
                    </div>
                  </div>
 <div class="flex items-center gap-1.5">
                    <BlSelect
                      :model-value="job.grade"
                      button-class="text-[11px] py-1 px-2 w-40"
                      :options="(jobsCatalog.find((x) => x.index === job.job)?.grades || [{ id: job.grade, label: job.gradeLabel, salary: job.salary }]).map((g) => ({
                        value: g.id,
                        label: `${g.label} ($${g.salary})`,
                      }))"
                      @change="(val: any) => handleJobAction('setGrade', job.job, Number(val))"
                    />
 <button v-if="selectedChar.online" type="button" class="bl-btn-secondary text-[11px] py-1 px-2.5" @click="handleJobAction('switchDuty', job.job)">Duty</button>
 <button type="button" class="bl-btn-danger text-[11px] py-1 px-2.5" @click="handleJobAction('fire', job.job)">Zwolnij</button>
                  </div>
                </div>
              </div>
            </div>

            <!-- BANKING -->
 <div v-else-if="charSubTab === 'bank'" class="space-y-3">
 <div v-if="!selectedChar.bankAccounts.length" class="text-xs text-white/40">Brak kont bankowych.</div>
              <div
                v-for="acc in selectedChar.bankAccounts"
                :key="acc.id"
 class="bg-white/[0.03] p-4 space-y-3"
              >
 <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
 <div class="flex items-center gap-2">
 <span class="text-[10px] font-extrabold uppercase text-[#00AAFF]">
                        {{ acc.bank }} • {{ acc.isCompany ? 'FIRMOWE' : 'PRYWATNE' }}
                      </span>
 <span class="font-bold text-white text-sm">{{ acc.companyLabel || 'Rachunek Osobisty'}}</span>
                    </div>
 <div class="text-[11px] font-mono text-white/45 mt-0.5">
                      IBAN: {{ acc.account }} {{ acc.phoneNumber ? '• BLIK: ' + acc.phoneNumber : '' }}
                    </div>
                  </div>
 <div class="text-xl font-extrabold font-mono text-emerald-400">
                    ${{ Number(acc.balance).toLocaleString() }}
                  </div>
                </div>

 <div v-if="bankMutateTarget[acc.id]" class="flex flex-wrap items-center gap-2 pt-2">
 <input v-model.number="bankMutateTarget[acc.id].amount" type="number" min="1" placeholder="Kwota $" class="bl-input w-28 py-1.5 text-xs font-mono" />
 <input v-model="bankMutateTarget[acc.id].reason" type="text" placeholder="Powód korekty salda..." class="bl-input flex-1 py-1.5 text-xs" />
 <button type="button" class="px-3 py-1.5 text-[11px] font-extrabold uppercase bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25" @click="handleBankAdjust(acc.id, 'add')">+ Dodaj</button>
 <button type="button" class="bl-btn-danger text-[11px] py-1.5 px-3" @click="handleBankAdjust(acc.id, 'remove')">- Odejmij</button>
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 px-2.5" @click="expandedTxAccountId = expandedTxAccountId === acc.id ? null : acc.id">
                    Historia ({{ acc.transactions.length }})
                  </button>
                </div>

 <div v-if="expandedTxAccountId === acc.id" class="bg-black/40 max-h-56 overflow-y-auto">
 <table class="w-full text-left text-[11px]">
 <thead class="text-white/40 uppercase text-[10px]">
                      <tr>
 <th class="px-3 py-2">Data</th>
 <th class="px-3 py-2">Nadawca -&gt; Odbiorca</th>
 <th class="px-3 py-2">Tytuł</th>
 <th class="px-3 py-2 text-right">Kwota</th>
                      </tr>
                    </thead>
 <tbody class="divide-y divide-white/[0.04] font-mono">
                      <tr v-for="tx in acc.transactions" :key="tx.id">
 <td class="px-3 py-1.5 text-white/45">{{ tx.date }}</td>
 <td class="px-3 py-1.5 text-white">{{ tx.senderName || tx.sender }} -&gt; {{ tx.recipientName || tx.recipient }}</td>
 <td class="px-3 py-1.5 font-sans text-white/55">{{ tx.title || '--'}}</td>
 <td class="px-3 py-1.5 text-right text-emerald-400">${{ Number(tx.amount).toLocaleString() }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <!-- INVENTORY -->
 <div v-else class="space-y-3">
 <div class="grid grid-cols-1 md:grid-cols-12 gap-2 bg-white/[0.03] p-3">
 <div class="md:col-span-5">
 <input v-model="giveItemName" list="bl-items-datalist" type="text" placeholder="Nazwa przedmiotu..." class="bl-input text-xs py-1.5" />
                  <datalist id="bl-items-datalist">
                    <option v-for="it in registeredItems" :key="it.name" :value="it.name">{{ it.label }} ({{ it.weight }}kg)</option>
                  </datalist>
                </div>
 <div class="md:col-span-2">
 <input v-model.number="giveItemCount" type="number" min="1" placeholder="Ilość" class="bl-input text-xs py-1.5 font-mono" />
                </div>
 <div class="md:col-span-2">
 <button type="button" class="bl-btn-primary w-full py-1.5 text-xs" @click="handleGiveItem">Dodaj</button>
                </div>
 <div class="md:col-span-3">
 <input v-model="invFilter" type="text" placeholder="Filtruj eq / meta..." class="bl-input text-xs py-1.5" />
                </div>
              </div>

 <div v-if="!filteredInventoryItems.length" class="text-xs text-white/40 py-6 text-center">
                Ekwipunek ({{ selectedChar.inventory?.name || 'ply:' + selectedChar.cid }}) jest pusty.
              </div>
 <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                <div
                  v-for="item in filteredInventoryItems"
                  :key="`${item.id}_${item.slot}`"
 class="bg-white/[0.03] p-3 flex items-center justify-between gap-2 text-xs"
                >
 <div class="min-w-0">
 <div class="flex items-center gap-2">
 <span class="font-mono font-bold text-[#00AAFF]">S{{ item.slot }}</span>
 <span class="font-bold text-white truncate">{{ itemLabelMap.get(item.name)?.label || item.name }}</span>
                    </div>
 <div class="text-[10px] font-mono text-white/45 mt-0.5">
                      {{ item.name }} • x{{ item.count }}
                      <span v-if="item.damage != null"> • {{ Math.round(item.damage * 100) }}%</span>
                    </div>
                    <button
                      v-if="item.meta && Object.keys(item.meta).length"
                      type="button"
 class="text-[10px] text-[#F53CA5] underline mt-0.5"
                      @click="selectedItemMeta = item.meta"
                    >
                      Metadata ({{ Object.keys(item.meta).length }})
                    </button>
                  </div>
                  <button
                    type="button"
 class="p-1.5 bg-red-500/10 text-red-400 hover:bg-red-500/20 shrink-0"
                    title="Usuń z tego slotu"
                    @click="handleRemoveItem(item.name, item.slot, item.count, item.id)"
                  >
 <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

 <div v-if="selectedItemMeta" class="bg-black/60 -2 -[#F53CA5] p-3 space-y-1 text-xs">
 <div class="flex items-center justify-between text-[11px] font-extrabold uppercase text-[#F53CA5]">
                  <span>Metadata przedmiotu</span>
 <button type="button" class="text-white underline" @click="selectedItemMeta = null">Zamknij</button>
                </div>
 <pre class="text-[11px] font-mono text-white overflow-x-auto">{{ JSON.stringify(selectedItemMeta, null, 2) }}</pre>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
