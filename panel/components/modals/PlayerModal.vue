<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Camera,
  Check,
  Copy,
  Film,
  Loader2,
  Maximize2,
  Plus,
  Radio,
  RefreshCw,
  Save,
  ShieldAlert,
  Square,
  Trash2,
  Video,
  Wrench,
  X,
} from 'lucide-vue-next';
import { ApiTimeout, useBackendApi } from '../../composables/useApi';
import { useBlAdmin } from '../../composables/useBlAdmin';
import { msToDuration, tsToLocaleDateTimeString } from '../../utils/dateTime';
import type { PlayerModalResp, PlayerModalSuccess } from '@shared/playerApiTypes';
import type { BlAdminDbAccountInspect, BlAdminPlayerTelemetry } from '@shared/blAdminTypes';

const state = usePanelState();
const bl = useBlAdmin();
const { callApi } = useBackendApi();

type ModalTab = 'live' | 'characters' | 'inventory' | 'blactions' | 'info' | 'ban';
const activeTab = ref<ModalTab>('live');
const isLoading = ref(false);
const errorText = ref('');
const modalData = ref<PlayerModalSuccess | null>(null);

const dbAccount = ref<BlAdminDbAccountInspect | null>(null);
const isDbLoading = ref(false);
const selectedCid = ref<number | null>(null);
const expandedTxAccountId = ref<number | null>(null);
const bankMutateTarget = ref<Record<number, { amount: number; reason: string }>>({});
const hireJobIndex = ref('');
const hireGradeId = ref<number>(0);

const giveItemName = ref('');
const giveItemCount = ref(1);
const invFilter = ref('');
const selectedItemMeta = ref<Record<string, any> | null>(null);

const videoEl = ref<HTMLVideoElement | null>(null);
const liveTel = ref<BlAdminPlayerTelemetry | null>(null);
const lastShot = ref<string | null>(null);
const lastClip = ref<string | null>(null);
const watchReasonDraft = ref('');

const noteDraft = ref('');
const banReason = ref('');
const banDuration = ref('2d');
const selectedIdsToRemove = ref<string[]>([]);
const isSaving = ref(false);
const copiedField = ref<string | null>(null);

const needName = ref('hunger');
const needVal = ref(100);
const pedInput = ref('');
const weaponInput = ref('WEAPON_PISTOL');
const bucketInput = ref(0);
const destPlayerId = ref<number | ''>('');
const skillNameInput = ref('strength');
const skillValInput = ref(100);
const freezeState = ref(false);

const player = computed(() => modalData.value?.player);

const onlineNetId = computed<number | null>(() => {
  const refObj = state.playerModalRef.value;
  if (player.value?.isConnected && player.value.netid) return player.value.netid;
  if (refObj && 'netid' in refObj) return refObj.netid;
  if (dbAccount.value?.online && dbAccount.value.onlineServerId) return dbAccount.value.onlineServerId;
  return null;
});

const displayTitle = computed(() => {
  if (player.value?.displayName) return player.value.displayName;
  const refObj = state.playerModalRef.value;
  if (refObj && 'displayName' in refObj && refObj.displayName) return refObj.displayName;
  if (dbAccount.value?.onlineName) return dbAccount.value.onlineName;
  return selectedChar.value?.fullName || dbAccount.value?.discordId || 'Karta Gracza';
});

const resolvedDiscordId = computed<string | undefined>(() => {
  const refObj = state.playerModalRef.value;
  if (refObj && 'discordId' in refObj && refObj.discordId) return refObj.discordId;
  if (liveTel.value?.discordId) return liveTel.value.discordId;
  if (dbAccount.value?.discordId) return dbAccount.value.discordId;
  return player.value?.idsOffline.find((id) => id.startsWith('discord:'));
});

const selectedChar = computed(() => {
  if (!dbAccount.value?.characters?.length) return null;
  return dbAccount.value.characters.find((c) => c.cid === selectedCid.value) || dbAccount.value.characters[0];
});

function ensureBankFormsForChar(charObj: any) {
  if (!charObj?.bankAccounts?.length) return;
  for (const acc of charObj.bankAccounts) {
    if (!bankMutateTarget.value[acc.id]) {
      bankMutateTarget.value[acc.id] = { amount: 5000, reason: '' };
    }
  }
}

watch(selectedChar, (c) => ensureBankFormsForChar(c), { immediate: true });

const jobsCatalog = computed(() => dbAccount.value?.jobsCatalog || bl.jobsCatalog.value || []);
const registeredItems = computed(() => dbAccount.value?.registeredItems || bl.registeredItems.value || []);
const availableGradesForHire = computed(() => jobsCatalog.value.find((x) => x.index === hireJobIndex.value)?.grades || []);

const filteredInventoryItems = computed(() => {
  const items = selectedChar.value?.inventory?.items || [];
  const q = invFilter.value.trim().toLowerCase();
  if (!q) return items;
  return items.filter((it) => it.name.toLowerCase().includes(q) || JSON.stringify(it.meta || {}).toLowerCase().includes(q));
});

const itemLabelMap = computed(() => {
  const map = new Map<string, { label: string; weight: number }>();
  for (const r of registeredItems.value) map.set(r.name, { label: r.label, weight: r.weight });
  return map;
});

watch(
  () => bl.liveMediaStream.value,
  (stream) => {
    if (videoEl.value) videoEl.value.srcObject = stream;
  }
);

function copyText(val: string | undefined | null, key: string) {
  if (!val) return;
  navigator.clipboard?.writeText(val).catch(() => {});
  copiedField.value = key;
  setTimeout(() => {
    if (copiedField.value === key) copiedField.value = null;
  }, 1500);
}

async function loadDbInspect(override?: { discordId?: string; cid?: number; serverId?: number }) {
  const refObj = state.playerModalRef.value;
  const target: { discordId?: string; cid?: number; serverId?: number } = override || {};
  if (!target.discordId && !target.cid && !target.serverId) {
    if (onlineNetId.value) target.serverId = onlineNetId.value;
    if (resolvedDiscordId.value) target.discordId = resolvedDiscordId.value;
    if (refObj && 'cid' in refObj && refObj.cid) target.cid = refObj.cid;
  }
  if (!target.discordId && !target.cid && !target.serverId) return;

  isDbLoading.value = true;
  const resp = await callApi<any>({
    method: 'GET',
    path: '/blAdmin/db/account',
    queryParams: target as any,
    timeout: ApiTimeout.LONG,
  });
  isDbLoading.value = false;
  if (resp?.ok && resp.account) {
    dbAccount.value = resp.account;
    if (resp.account.characters?.length) {
      const keep = resp.account.characters.find((c: any) => c.cid === (target.cid ?? selectedCid.value));
      selectedCid.value = keep ? keep.cid : resp.account.characters[0].cid;
      ensureBankFormsForChar(selectedChar.value);
    }
    if (!hireJobIndex.value && jobsCatalog.value.length) {
      hireJobIndex.value = jobsCatalog.value[0].index;
      hireGradeId.value = jobsCatalog.value[0].grades[0]?.id ?? 0;
    }
  }
}

async function loadPlayer() {
  const refObj = state.playerModalRef.value;
  if (!refObj) return;

  isLoading.value = true;
  errorText.value = '';
  modalData.value = null;
  dbAccount.value = null;
  liveTel.value = null;
  lastShot.value = null;
  lastClip.value = null;
  selectedIdsToRemove.value = [];

  bl.ensureCatalogs();

  if ('discordId' in refObj) {
    isLoading.value = false;
    await loadDbInspect({ discordId: refObj.discordId, cid: refObj.cid });
    return;
  }

  const queryParams = 'license' in refObj ? { license: refObj.license } : { mutex: refObj.mutex, netid: refObj.netid };
  const resp = await callApi<PlayerModalResp>({
    method: 'GET',
    path: '/player',
    queryParams,
  });

  isLoading.value = false;
  if (!resp) {
    errorText.value = 'Nie udało się pobrać danych gracza.';
    return;
  }
  if ('error' in resp) {
    errorText.value = resp.error;
    return;
  }
  modalData.value = resp;
  noteDraft.value = resp.player.notes ?? '';

  if (resp.player.isConnected && resp.player.netid) {
    bl.fetchTelemetry(resp.player.netid).then((t) => {
      if (t) {
        liveTel.value = t;
        bucketInput.value = t.bucket;
      }
    });
  }
  loadDbInspect();
}

watch(
  () => [state.playerModalOpen.value, state.playerModalRef.value] as const,
  ([open, refObj]) => {
    if (open) {
      activeTab.value = refObj?.initialTab || ('discordId' in (refObj || {}) ? 'characters' : 'live');
      banReason.value = '';
      banDuration.value = '2d';
      loadPlayer();
    } else if (bl.liveSessionId.value && !bl.liveModalOpen.value) {
      bl.stopLiveStream(false);
    }
  }
);

function closeModal() {
  if (bl.liveSessionId.value && !bl.liveModalOpen.value) {
    bl.stopLiveStream(false);
  }
  state.playerModalOpen.value = false;
}

function getQueryRef() {
  const refObj = state.playerModalRef.value;
  if (!refObj) return {};
  if ('license' in refObj) return { license: refObj.license };
  if ('netid' in refObj) return { mutex: refObj.mutex, netid: String(refObj.netid) };
  return {};
}

async function startInlineLive() {
  if (!onlineNetId.value) return;
  await bl.startLiveStream(onlineNetId.value, displayTitle.value, false);
}

async function stopInlineLive() {
  await bl.stopLiveStream(false);
}

function toggleLocalRec() {
  if (bl.isRecordingLocal.value) bl.stopLocalRecording(true);
  else bl.startLocalRecording();
}

function openFullscreen() {
  videoEl.value?.requestFullscreen?.().catch(() => {});
}

async function refreshTel() {
  if (!onlineNetId.value) return;
  const t = await bl.fetchTelemetry(onlineNetId.value);
  if (t) liveTel.value = t;
}

async function doShot() {
  if (!onlineNetId.value) return;
  const res = await bl.captureScreenshot(onlineNetId.value, 0.85);
  if (res?.url) lastShot.value = res.url;
}

async function doClip() {
  if (!onlineNetId.value) return;
  const res = await bl.captureVideo(onlineNetId.value, 10);
  if (res?.url) lastClip.value = res.url;
}

async function doWatchToggle() {
  const isWatched = Boolean(liveTel.value?.watchData || dbAccount.value?.watchData);
  await bl.setWatchlist({
    serverId: onlineNetId.value || undefined,
    discordId: resolvedDiscordId.value,
    enabled: !isWatched,
    reason: !isWatched ? watchReasonDraft.value.trim() || 'Obserwacja z Karty Gracza' : undefined,
  });
  watchReasonDraft.value = '';
  await refreshTel();
  await loadDbInspect();
}

async function handleJobAction(action: 'setJob' | 'setGrade' | 'fire' | 'switchDuty', jobIndex: string, gradeId?: number) {
  if (!selectedChar.value) return;
  await bl.runAction(action, {
    targetId: selectedChar.value.onlineServerId || undefined,
    cid: selectedChar.value.cid,
    jobIndex,
    gradeId,
  });
  await loadDbInspect({ discordId: dbAccount.value?.discordId, cid: selectedChar.value.cid });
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
    await loadDbInspect({ discordId: dbAccount.value?.discordId, cid: selectedChar.value.cid });
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd dodawania.' });
  }
}

async function handleRemoveItem(itemName: string, slot: number, count: number, itemId?: number) {
  if (!selectedChar.value) return;
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/db/inventory',
    data: { operation: 'remove', cid: selectedChar.value.cid, item: itemName, count, slot, itemId },
    toastLoadingMessage: 'Usuwanie przedmiotu...',
  });
  if (resp?.ok) {
    state.addToast({ type: 'success', message: resp.message });
    await loadDbInspect({ discordId: dbAccount.value?.discordId, cid: selectedChar.value.cid });
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd usuwania.' });
  }
}

async function handleClearInv() {
  if (!selectedChar.value) return;
  state.openConfirm({
    title: 'Wyczyść ekwipunek',
    message: `Usunąć WSZYSTKIE przedmioty postaci ${selectedChar.value.fullName}?`,
    isDanger: true,
    confirmLabel: 'Wyczyść',
    onConfirm: async () => {
      const resp = await callApi<any>({
        method: 'POST',
        path: '/blAdmin/db/inventory',
        data: { operation: 'clear', cid: selectedChar.value?.cid },
        toastLoadingMessage: 'Czyszczenie ekwipunku...',
      });
      if (resp?.ok) {
        state.addToast({ type: 'success', message: resp.message });
        await loadDbInspect({ discordId: dbAccount.value?.discordId, cid: selectedChar.value?.cid });
      }
    },
  });
}

async function handleBankAdjust(accountId: number, op: 'add' | 'remove') {
  const form = bankMutateTarget.value[accountId] || { amount: 0, reason: '' };
  if (!form.amount || form.amount <= 0) return;
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/db/bank',
    data: { operation: op, accountId, amount: form.amount, reason: form.reason },
    toastLoadingMessage: 'Korekta salda...',
  });
  if (resp?.ok) {
    state.addToast({ type: 'success', message: resp.message });
    await loadDbInspect({ discordId: dbAccount.value?.discordId, cid: selectedChar.value?.cid });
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
    await loadDbInspect({ discordId: dbAccount.value?.discordId, cid: selectedChar.value?.cid });
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd pojazdu.' });
  }
}

async function saveNote() {
  isSaving.value = true;
  try {
    await callApi({
      method: 'POST',
      path: '/player/save_note',
      queryParams: getQueryRef(),
      data: { note: noteDraft.value },
      toastLoadingMessage: 'Zapisywanie notatki...',
      toastSuccessMessage: 'Zapisano notatkę.',
    });
    await loadPlayer();
  } finally {
    isSaving.value = false;
  }
}

async function toggleWhitelist() {
  if (!player.value) return;
  const next = !player.value.tsWhitelisted;
  isSaving.value = true;
  try {
    await callApi({
      method: 'POST',
      path: '/player/whitelist',
      queryParams: getQueryRef(),
      data: { status: next },
      toastLoadingMessage: next ? 'Nadawanie whitelist...' : 'Odbieranie whitelist...',
      toastSuccessMessage: 'Zaktualizowano status.',
    });
    await loadPlayer();
  } finally {
    isSaving.value = false;
  }
}

function promptDM() {
  if (!onlineNetId.value) return;
  state.openPrompt({
    title: 'Wiadomość prywatna',
    message: `Wyślij DM do ${displayTitle.value}:`,
    placeholder: 'Treść wiadomości...',
    submitLabel: 'Wyślij',
    required: true,
    onSubmit: (message) => bl.runAction('dm', { targetId: onlineNetId.value, message }),
  });
}

function promptWarn() {
  if (!onlineNetId.value) return;
  state.openPrompt({
    title: 'Ostrzeżenie',
    message: `Wyślij ostrzeżenie do ${displayTitle.value}:`,
    placeholder: 'Powód ostrzeżenia...',
    submitLabel: 'Wyślij',
    required: true,
    onSubmit: (message) => bl.runAction('warn', { targetId: onlineNetId.value, message }),
  });
}

function promptKick() {
  if (!onlineNetId.value) return;
  state.openPrompt({
    title: 'Wyrzuć gracza',
    message: `Wyrzuć ${displayTitle.value} z serwera:`,
    placeholder: 'Powód kicka...',
    submitLabel: 'Wyrzuć',
    onSubmit: (reason) => bl.runAction('kick', { targetId: onlineNetId.value, reason }).then(closeModal),
  });
}

function promptRockstarWarn() {
  if (!onlineNetId.value) return;
  state.openPrompt({
    title: 'Rockstar Fullscreen Warning',
    message: 'Pełnoekranowe ostrzeżenie bl-admin:',
    placeholder: 'Powód...',
    submitLabel: 'Wyślij',
    required: true,
    onSubmit: (msg) => bl.runAction('warn', { targetId: onlineNetId.value, message: msg, rockstar: true }),
  });
}

function promptUnWl() {
  if (!onlineNetId.value) return;
  state.openPrompt({
    title: 'Zabierz Whitelist',
    message: 'Odbiera rolę WL na Discordzie, wpisuje ban entry i wyrzuca gracza.',
    placeholder: 'Powód odebrania whitelist...',
    submitLabel: 'Odbierz WL',
    required: true,
    onSubmit: (reason) => bl.runAction('unWl', { targetId: onlineNetId.value, reason }),
  });
}

async function submitBan() {
  if (!banReason.value.trim()) {
    state.addToast({ type: 'error', message: 'Podaj powód bana.' });
    return;
  }
  isSaving.value = true;
  try {
    const resp = await callApi({
      method: 'POST',
      path: '/player/ban',
      queryParams: getQueryRef(),
      data: { reason: banReason.value.trim(), duration: banDuration.value },
      toastLoadingMessage: 'Banowanie gracza...',
      toastSuccessMessage: 'Zbanowano gracza.',
    });
    if (resp && !('error' in resp)) await loadPlayer();
  } finally {
    isSaving.value = false;
  }
}

async function removeSelectedIds() {
  if (!selectedIdsToRemove.value.length) return;
  isSaving.value = true;
  try {
    await callApi({
      method: 'POST',
      path: '/player/removeIds',
      queryParams: getQueryRef(),
      data: { ids: selectedIdsToRemove.value },
      toastLoadingMessage: 'Usuwanie identyfikatorów...',
      toastSuccessMessage: 'Usunięto wybrane identyfikatory.',
    });
    selectedIdsToRemove.value = [];
    await loadPlayer();
  } finally {
    isSaving.value = false;
  }
}

function toggleIdPick(id: string) {
  selectedIdsToRemove.value = selectedIdsToRemove.value.includes(id)
    ? selectedIdsToRemove.value.filter((x) => x !== id)
    : [...selectedIdsToRemove.value, id];
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && state.playerModalOpen.value) closeModal();
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <div v-if="state.playerModalOpen.value" class="fixed inset-0 z-[7000] bg-black/80 flex items-center justify-center p-2 sm:p-5">
    <!-- Clean 2-Tone Split Modal (Zero nested boxes!) -->
    <div class="w-full max-w-[1380px] h-[92vh] rounded-2xl bg-[#131826] shadow-2xl flex flex-col md:flex-row overflow-hidden">
      <!-- LEFT PROFILE RAIL (Single solid #111625 surface, clean dividers only) -->
      <aside class="w-full md:w-[290px] shrink-0 bg-[#111625] p-5 flex flex-col justify-between gap-5 overflow-y-auto">
        <div class="space-y-5">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="w-11 h-11 rounded-full flex items-center justify-center font-bold text-base shrink-0"
                :class="onlineNetId ? 'bg-emerald-500/15 text-emerald-300' : 'bg-[#1e263d] text-[#2C9BFF]'"
              >
                {{ displayTitle?.[0]?.toUpperCase() || 'G' }}
              </div>
              <div class="min-w-0">
                <h2 class="text-base font-bold text-white truncate">{{ displayTitle }}</h2>
                <div class="flex flex-wrap items-center gap-1.5 mt-1">
                  <span
                    class="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                    :class="onlineNetId ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-slate-400'"
                  >
                    {{ onlineNetId ? `Online #${onlineNetId}` : 'Offline' }}
                  </span>
                  <span
                    v-if="liveTel?.watchData || dbAccount?.watchData"
                    class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F53CA5]/20 text-[#F53CA5]"
                  >
                    Obserwowany
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              title="Zamknij (Esc)"
              class="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
              @click="closeModal"
            >
              <X class="w-5 h-5" />
            </button>
          </div>

          <!-- Flat Key/Value Rows directly on sidebar bg -->
          <div class="divide-y divide-white/[0.05] text-xs">
            <div class="flex items-center justify-between gap-2 py-2.5">
              <span class="text-slate-400 shrink-0">Discord</span>
              <button
                type="button"
                class="font-mono text-slate-200 hover:text-[#2C9BFF] truncate flex items-center gap-1.5"
                @click="copyText(resolvedDiscordId, 'discord')"
              >
                <span class="truncate">{{ resolvedDiscordId || 'Brak' }}</span>
                <Check v-if="copiedField === 'discord'" class="w-3 h-3 text-emerald-400 shrink-0" />
                <Copy v-else-if="resolvedDiscordId" class="w-3 h-3 text-slate-500 shrink-0" />
              </button>
            </div>

            <div class="flex items-center justify-between gap-2 py-2.5">
              <span class="text-slate-400 shrink-0">License</span>
              <button
                type="button"
                class="font-mono text-slate-200 hover:text-[#2C9BFF] truncate flex items-center gap-1.5"
                @click="copyText(player?.license, 'license')"
              >
                <span class="truncate">{{ player?.license || 'Brak' }}</span>
                <Check v-if="copiedField === 'license'" class="w-3 h-3 text-emerald-400 shrink-0" />
                <Copy v-else-if="player?.license" class="w-3 h-3 text-slate-500 shrink-0" />
              </button>
            </div>

            <div v-if="selectedChar" class="flex items-center justify-between gap-2 py-2.5">
              <span class="text-slate-400 shrink-0">Postać</span>
              <span class="font-medium text-white truncate">{{ selectedChar.fullName }} (#{{ selectedChar.cid }})</span>
            </div>

            <div v-if="player" class="flex items-center justify-between gap-2 py-2.5">
              <span class="text-slate-400 shrink-0">Czas gry</span>
              <span class="font-medium text-white text-right">{{ msToDuration(player.playTime * 60_000) }}</span>
            </div>

            <div v-if="player" class="flex items-center justify-between gap-2 py-2.5">
              <span class="text-slate-400 shrink-0">Whitelist</span>
              <span class="font-semibold" :class="player.tsWhitelisted ? 'text-emerald-300' : 'text-slate-400'">
                {{ player.tsWhitelisted ? 'Aktywna' : 'Brak' }}
              </span>
            </div>
          </div>

          <!-- Watchlist Toggle -->
          <div class="pt-2 space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="text-slate-400">Obserwacja (OBS)</span>
              <span :class="liveTel?.watchData || dbAccount?.watchData ? 'text-[#F53CA5] font-semibold' : 'text-slate-500'">
                {{ liveTel?.watchData || dbAccount?.watchData ? 'Aktywna' : 'Brak' }}
              </span>
            </div>
            <input
              v-if="!(liveTel?.watchData || dbAccount?.watchData)"
              v-model="watchReasonDraft"
              type="text"
              placeholder="Powód obserwacji..."
              class="bl-input text-xs py-1.5"
            />
            <button
              type="button"
              class="w-full py-2 rounded-lg text-xs font-semibold transition-colors"
              :class="
                liveTel?.watchData || dbAccount?.watchData
                  ? 'bg-[#F53CA5]/15 text-[#F53CA5] hover:bg-[#F53CA5]/25'
                  : 'bl-btn-secondary'
              "
              @click="doWatchToggle"
            >
              {{ liveTel?.watchData || dbAccount?.watchData ? 'Zdejmij obserwację' : 'Dodaj do obserwacji' }}
            </button>
          </div>
        </div>

        <!-- Quick Actions -->
        <div class="space-y-2 pt-3">
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" class="bl-btn-primary" :disabled="!onlineNetId" @click="startInlineLive(); activeTab = 'live'">
              <Radio class="w-3.5 h-3.5" />
              <span>Live</span>
            </button>
            <button type="button" class="bl-btn-secondary" :disabled="!onlineNetId" @click="doShot(); activeTab = 'live'">
              <Camera class="w-3.5 h-3.5" />
              <span>Screen</span>
            </button>
            <button type="button" class="bl-btn-secondary" :disabled="!onlineNetId" @click="doClip(); activeTab = 'live'">
              <Film class="w-3.5 h-3.5" />
              <span>Klip 10s</span>
            </button>
            <button type="button" class="bl-btn-secondary" :disabled="!onlineNetId" @click="promptDM">
              Wyślij DM
            </button>
            <button type="button" class="bl-btn-secondary" :disabled="!onlineNetId" @click="promptWarn">
              Warn
            </button>
            <button type="button" class="bl-btn-danger" :disabled="!onlineNetId" @click="promptKick">
              Kick
            </button>
          </div>
        </div>
      </aside>

      <!-- RIGHT MAIN WORKSPACE (Flat #131826 canvas, zero nested boxes) -->
      <div class="flex-1 min-w-0 flex flex-col bg-[#131826]">
        <div class="flex items-center justify-between gap-4 px-5 sm:px-6 shrink-0 bg-[#111625]/60">
          <div class="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              v-for="tab in ([
                { id: 'live', label: 'Podgląd Live' },
                { id: 'characters', label: `Postacie, Prace & Bank (${dbAccount?.characters.length ?? 0})` },
                { id: 'inventory', label: `Ekwipunek (${selectedChar?.inventory?.items.length ?? 0})` },
                { id: 'blactions', label: 'Akcje bl-admin' },
                { id: 'info', label: 'Historia & Notatki' },
                { id: 'ban', label: 'Banuj' },
              ] as const)"
              :key="tab.id"
              type="button"
              class="tab-btn text-xs sm:text-sm py-3.5 px-3"
              :class="{ active: activeTab === tab.id }"
              @click="activeTab = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>

          <button
            type="button"
            title="Zamknij kartę (Esc)"
            class="hidden md:flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            @click="closeModal"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          <div v-if="isLoading" class="py-16 flex items-center justify-center gap-2 text-sm text-slate-400">
            <Loader2 class="w-5 h-5 animate-spin text-[#2C9BFF]" />
            <span>Wczytywanie karty gracza...</span>
          </div>
          <div
            v-else-if="errorText && !dbAccount"
            class="p-4 rounded-xl bg-red-500/10 text-sm text-red-300"
          >
            {{ errorText }}
          </div>

          <template v-else>
            <!-- ==================== TAB: LIVE & TELEMETRIA ==================== -->
            <div v-if="activeTab === 'live'" class="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <div class="xl:col-span-8 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="text-xs font-medium text-slate-400">
                    Status:
                    <span class="font-semibold text-white">{{ bl.liveTargetId.value === onlineNetId ? bl.liveStatus.value : 'Gotowy' }}</span>
                    <span v-if="bl.liveTargetId.value === onlineNetId && bl.liveConnectionType.value" class="text-[#2C9BFF] ml-1.5">
                      ({{ bl.liveConnectionType.value }} &middot; {{ bl.liveStats.value.fps }} FPS)
                    </span>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <button
                      v-if="!bl.liveSessionId.value || bl.liveTargetId.value !== onlineNetId"
                      type="button"
                      class="bl-btn-primary"
                      :disabled="!onlineNetId"
                      @click="startInlineLive"
                    >
                      <Radio class="w-3.5 h-3.5" />
                      <span>Połącz Live</span>
                    </button>
                    <button
                      v-else
                      type="button"
                      class="bl-btn-danger"
                      @click="stopInlineLive"
                    >
                      <Square class="w-3.5 h-3.5" />
                      <span>Rozłącz</span>
                    </button>
                    <button
                      type="button"
                      class="bl-btn-secondary"
                      :disabled="!bl.liveMediaStream.value"
                      @click="toggleLocalRec"
                    >
                      <Video class="w-3.5 h-3.5" :class="bl.isRecordingLocal.value ? 'text-red-400 animate-pulse' : ''" />
                      <span>{{ bl.isRecordingLocal.value ? `Stop (${bl.localRecordingSeconds.value}s)` : 'Nagraj .webm' }}</span>
                    </button>
                    <button
                      type="button"
                      title="Pełny ekran"
                      class="bl-btn-secondary"
                      :disabled="!bl.liveMediaStream.value"
                      @click="openFullscreen"
                    >
                      <Maximize2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div class="aspect-video bg-[#080b14] rounded-xl relative flex items-center justify-center overflow-hidden">
                  <video
                    v-show="bl.liveMediaStream.value && bl.liveTargetId.value === onlineNetId"
                    ref="videoEl"
                    autoplay
                    playsinline
                    muted
                    class="w-full h-full object-contain"
                  />
                  <div v-if="!bl.liveMediaStream.value || bl.liveTargetId.value !== onlineNetId" class="text-center p-6 space-y-2">
                    <Radio class="w-7 h-7 text-slate-600 mx-auto" />
                    <div class="text-sm text-slate-400">
                      {{
                        !onlineNetId
                          ? 'Gracz jest offline — podgląd Live wymaga połączenia z serwerem.'
                          : bl.liveError.value || 'Kliknij „Połącz Live”, aby uruchomić strumień WebRTC ekranu gracza.'
                      }}
                    </div>
                  </div>
                </div>

                <div v-if="lastShot || lastClip" class="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <a v-if="lastShot" :href="lastShot" target="_blank" class="block rounded-xl overflow-hidden bg-[#161c2e]">
                    <img :src="lastShot" class="w-full h-36 object-cover" />
                    <div class="px-3 py-2 text-xs text-slate-300">Ostatni Screenshot</div>
                  </a>
                  <div v-if="lastClip" class="rounded-xl overflow-hidden bg-[#161c2e]">
                    <video :src="lastClip" controls class="w-full h-36 object-cover bg-black" />
                    <div class="px-3 py-2 text-xs text-slate-300">Ostatni Klip 10s</div>
                  </div>
                </div>
              </div>

              <!-- Flat Telemetry Section (no outer box-in-box!) -->
              <div class="xl:col-span-4 space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-xs font-semibold text-white">Telemetria na żywo</h3>
                  <button
                    type="button"
                    class="text-xs text-[#2C9BFF] hover:underline flex items-center gap-1"
                    :disabled="!onlineNetId"
                    @click="refreshTel"
                  >
                    <RefreshCw class="w-3 h-3" />
                    <span>Odśwież</span>
                  </button>
                </div>

                <div v-if="liveTel" class="divide-y divide-white/[0.05] text-xs">
                  <div class="flex justify-between py-2">
                    <span class="text-slate-400">HP / Pancerz</span>
                    <span class="font-mono text-white">{{ liveTel.health }}/{{ liveTel.maxHealth }} &middot; {{ liveTel.armor }} AP</span>
                  </div>
                  <div class="flex justify-between py-2">
                    <span class="text-slate-400">Ping / Bucket</span>
                    <span class="font-mono text-white">{{ liveTel.ping }} ms &middot; #{{ liveTel.bucket }}</span>
                  </div>
                  <div class="flex justify-between py-2">
                    <span class="text-slate-400">Prędkość</span>
                    <span class="font-mono text-white">{{ liveTel.speed }} km/h</span>
                  </div>
                  <div class="flex justify-between py-2">
                    <span class="text-slate-400">Pozycja</span>
                    <span class="font-mono text-slate-200">{{ liveTel.coords.x.toFixed(1) }}, {{ liveTel.coords.y.toFixed(1) }}, {{ liveTel.coords.z.toFixed(1) }}</span>
                  </div>
                  <div class="flex justify-between py-2">
                    <span class="text-slate-400">Gotówka</span>
                    <span class="font-mono text-emerald-300">${{ liveTel.cash.toLocaleString() }}</span>
                  </div>
                  <div v-if="liveTel.vehicle" class="flex justify-between py-2">
                    <span class="text-slate-400">Pojazd</span>
                    <span class="font-mono text-[#2C9BFF]">{{ liveTel.vehicle.model }} ({{ liveTel.vehicle.plate }})</span>
                  </div>
                </div>
                <div v-else class="text-xs text-slate-500 py-4">
                  Brak telemetrii (gracz offline).
                </div>
              </div>
            </div>

            <!-- ==================== TAB: CHARACTERS, JOBS, BANK & VEHICLES ==================== -->
            <div v-else-if="activeTab === 'characters'" class="space-y-6">
              <div v-if="isDbLoading" class="py-10 flex items-center justify-center gap-2 text-sm text-slate-400">
                <Loader2 class="w-4 h-4 animate-spin text-[#2C9BFF]" />
                <span>Pobieranie danych postaci z bazy MySQL...</span>
              </div>
              <div v-else-if="!dbAccount?.characters.length" class="py-12 text-center text-sm text-slate-500">
                Nie znaleziono powiązanych postaci w bazie serwera.
              </div>
              <template v-else>
                <!-- Character Selector Tabs -->
                <div class="flex flex-wrap gap-2">
                  <button
                    v-for="ch in dbAccount.characters"
                    :key="ch.cid"
                    type="button"
                    class="px-4 py-2 rounded-lg text-left transition-colors"
                    :class="
                      ch.cid === selectedChar?.cid
                        ? 'bg-[#2C9BFF]/18 text-white'
                        : 'bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.07]'
                    "
                    @click="selectedCid = ch.cid"
                  >
                    <div class="text-xs font-semibold flex items-center gap-2">
                      <span v-if="ch.online" class="w-2 h-2 rounded-full bg-emerald-400" />
                      <span>#{{ ch.cid }} &middot; {{ ch.fullName }}</span>
                    </div>
                  </button>
                </div>

                <div v-if="selectedChar" class="space-y-6">
                  <!-- Flat inline character summary -->
                  <div class="flex flex-wrap items-center gap-x-8 gap-y-2 text-xs py-2">
                    <div>
                      <span class="text-slate-400 mr-2">Gotówka:</span>
                      <span class="font-bold font-mono text-emerald-300 text-sm">${{ Number(liveTel?.cash ?? dbAccount?.telemetry?.cash ?? 0).toLocaleString() }}</span>
                    </div>
                    <div>
                      <span class="text-slate-400 mr-2">Czas gry:</span>
                      <span class="font-bold font-mono text-white text-sm">{{ Math.round((selectedChar.playtime || 0) / 60) }}h</span>
                    </div>
                    <div>
                      <span class="text-slate-400 mr-2">Dane:</span>
                      <span class="font-medium text-white">{{ selectedChar.sex || '—' }} &middot; {{ selectedChar.dateofbirth || '—' }}</span>
                    </div>
                    <div>
                      <span class="text-slate-400 mr-2">Ostatnia sesja:</span>
                      <span class="font-medium text-white">{{ selectedChar.lastPlayed || '—' }}</span>
                    </div>
                  </div>

                  <!-- Jobs & Hiring -->
                  <div class="space-y-3 pt-2">
                    <h4 class="text-xs font-semibold text-white">Prace i zatrudnienie ({{ selectedChar.jobs.length }})</h4>
                    <div v-if="!selectedChar.jobs.length" class="text-xs text-slate-500">Postać nie ma przypisanych prac.</div>
                    <div class="divide-y divide-white/[0.05]">
                      <div
                        v-for="job in selectedChar.jobs"
                        :key="job.job"
                        class="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div>
                          <div class="font-semibold text-white">
                            {{ job.jobLabel }}
                            <span class="font-mono text-[#2C9BFF] ml-1">{{ job.gradeLabel }} (Stopień {{ job.grade }})</span>
                          </div>
                          <div class="text-slate-400 mt-0.5">
                            Zatrudniony: {{ job.hiredAt || '—' }}
                            <span v-if="job.salary"> &middot; Pensja: ${{ job.salary }}</span>
                          </div>
                        </div>
                        <div class="flex flex-wrap items-center gap-1.5">
                          <BlSelect
                            button-class="w-44 py-1 text-xs"
                            :model-value="job.grade"
                            :options="(jobsCatalog.find((c) => c.index === job.job)?.grades || [{ id: job.grade, label: job.gradeLabel }]).map((g) => ({
                              value: g.id,
                              label: `[${g.id}] ${g.label}`,
                            }))"
                            @change="(val: any) => handleJobAction('setGrade', job.job, Number(val))"
                          />
                          <button type="button" class="bl-btn-secondary" @click="handleJobAction('switchDuty', job.job)">
                            Zmień służbę
                          </button>
                          <button type="button" class="bl-btn-danger" @click="handleJobAction('fire', job.job)">
                            Zwolnij
                          </button>
                        </div>
                      </div>
                    </div>

                    <div class="flex flex-wrap gap-2 pt-1">
                      <BlSelect
                        v-model="hireJobIndex"
                        button-class="w-56 text-xs"
                        :options="jobsCatalog.map((j) => ({ value: j.index, label: `${j.label} (${j.index})` }))"
                      />
                      <BlSelect
                        v-model="hireGradeId"
                        button-class="w-48 text-xs"
                        :options="availableGradesForHire.map((g) => ({ value: g.id, label: `[${g.id}] ${g.label}` }))"
                      />
                      <button type="button" class="bl-btn-primary" @click="handleJobAction('setJob', hireJobIndex, hireGradeId)">
                        Zatrudnij postać
                      </button>
                    </div>
                  </div>

                  <!-- Bank Accounts -->
                  <div class="space-y-3 pt-2">
                    <h4 class="text-xs font-semibold text-white">Konta bankowe ({{ selectedChar.bankAccounts.length }})</h4>
                    <div v-if="!selectedChar.bankAccounts.length" class="text-xs text-slate-500">Brak kont bankowych.</div>
                    <div class="divide-y divide-white/[0.05]">
                      <div
                        v-for="acc in selectedChar.bankAccounts"
                        :key="acc.id"
                        class="py-3 space-y-2.5 text-xs"
                      >
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div class="font-semibold text-white">
                              Konto {{ acc.account }} <span class="text-slate-400">({{ acc.bank }})</span>
                            </div>
                            <div class="text-slate-500 mt-0.5">
                              {{ acc.isCompany ? `Konto firmowe: ${acc.companyLabel || 'Firma'}` : 'Konto prywatne' }}
                            </div>
                          </div>
                          <div class="flex items-center gap-3">
                            <span class="text-base font-bold font-mono text-emerald-300">${{ Number(acc.balance).toLocaleString() }}</span>
                            <button
                              type="button"
                              class="text-xs text-[#2C9BFF] hover:underline"
                              @click="expandedTxAccountId = expandedTxAccountId === acc.id ? null : acc.id"
                            >
                              {{ expandedTxAccountId === acc.id ? 'Ukryj historię' : `Historia (${acc.transactions.length})` }}
                            </button>
                          </div>
                        </div>

                        <div v-if="bankMutateTarget[acc.id]" class="flex flex-wrap gap-2">
                          <input v-model.number="bankMutateTarget[acc.id].amount" type="number" min="1" class="bl-input w-32 font-mono text-xs" />
                          <input v-model="bankMutateTarget[acc.id].reason" type="text" placeholder="Powód korekty..." class="bl-input flex-1 min-w-[180px] text-xs" />
                          <button type="button" class="bl-btn-secondary !text-emerald-300" @click="handleBankAdjust(acc.id, 'add')">
                            + Dodaj
                          </button>
                          <button type="button" class="bl-btn-danger" @click="handleBankAdjust(acc.id, 'remove')">
                            - Odejmij
                          </button>
                        </div>

                        <div v-if="expandedTxAccountId === acc.id && acc.transactions.length" class="space-y-1 max-h-40 overflow-y-auto pt-2">
                          <div
                            v-for="tx in acc.transactions"
                            :key="tx.id"
                            class="flex items-center justify-between text-[11px] font-mono text-slate-300 py-1"
                          >
                            <span>{{ tx.title || tx.method || 'Przelew' }} &middot; {{ tx.senderName || '?' }} &rarr; {{ tx.recipientName || '?' }}</span>
                            <span class="text-emerald-300">
                              ${{ tx.amount.toLocaleString() }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Owned Vehicles -->
                  <div class="space-y-3 pt-2">
                    <h4 class="text-xs font-semibold text-white">Pojazdy postaci ({{ selectedChar.vehicles.length }})</h4>
                    <div v-if="!selectedChar.vehicles.length" class="text-xs text-slate-500">Brak przypisanych pojazdów.</div>
                    <div class="divide-y divide-white/[0.05]">
                      <div
                        v-for="v in selectedChar.vehicles"
                        :key="v.id"
                        class="flex items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div>
                          <span class="font-semibold text-white">{{ v.model }}</span>
                          <span class="font-mono text-[#2C9BFF] ml-1.5">({{ v.plate }})</span>
                          <span class="text-slate-400 ml-2">&middot; Garaż: {{ v.garage || 'Brak' }}</span>
                        </div>
                        <div class="flex gap-1.5">
                          <button type="button" class="bl-btn-secondary px-2.5 py-1" @click="handleVehicleAction(v.id, 'repair')">
                            <Wrench class="w-3 h-3" />
                          </button>
                          <button type="button" class="bl-btn-secondary px-2.5 py-1" @click="handleVehicleAction(v.id, 'impound')">
                            Parking
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </div>

            <!-- ==================== TAB: INVENTORY ==================== -->
            <div v-else-if="activeTab === 'inventory'" class="space-y-4">
              <div v-if="!selectedChar" class="py-12 text-center text-sm text-slate-500">
                Wybierz postać w zakładce „Postacie, Prace & Bank”.
              </div>
              <template v-else>
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="text-xs text-slate-300">
                    Ekwipunek: <strong class="text-white">{{ selectedChar.fullName }}</strong>
                    <span class="ml-2 px-2 py-0.5 rounded-full bg-white/5 text-[11px] font-semibold">
                      {{ selectedChar.online ? 'Live Pamięć' : 'SQL Offline' }}
                    </span>
                  </div>
                  <button type="button" class="bl-btn-danger" @click="handleClearInv">Wyczyść cały ekwipunek</button>
                </div>

                <div class="flex flex-wrap gap-2">
                  <input v-model="giveItemName" list="bl-items-dl" placeholder="Nazwa przedmiotu..." class="bl-input flex-1 min-w-[200px]" />
                  <datalist id="bl-items-dl">
                    <option v-for="r in registeredItems" :key="r.name" :value="r.name">{{ r.label }}</option>
                  </datalist>
                  <input v-model.number="giveItemCount" type="number" min="1" class="bl-input w-24 font-mono" />
                  <button type="button" class="bl-btn-primary" @click="handleGiveItem">
                    <Plus class="w-4 h-4" />
                    <span>Dodaj przedmiot</span>
                  </button>
                  <input v-model="invFilter" type="text" placeholder="Filtruj posiadane..." class="bl-input w-56" />
                </div>

                <div class="divide-y divide-white/[0.05]">
                  <div v-if="!filteredInventoryItems.length" class="py-10 text-center text-sm text-slate-500">
                    Brak przedmiotów spełniających filtr.
                  </div>
                  <div
                    v-for="item in filteredInventoryItems"
                    :key="`${item.slot}-${item.name}-${item.id || ''}`"
                    class="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div class="min-w-0">
                      <span class="font-semibold text-white">
                        {{ itemLabelMap.get(item.name)?.label || item.name }}
                      </span>
                      <span class="font-mono text-[#2C9BFF] ml-1.5">x{{ item.count }}</span>
                      <span class="text-slate-500 font-mono ml-2">Slot {{ item.slot }} &middot; {{ item.name }}</span>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        v-if="item.meta && Object.keys(item.meta).length"
                        type="button"
                        class="text-[#2C9BFF] hover:underline px-1.5"
                        @click="selectedItemMeta = item.meta"
                      >
                        Meta
                      </button>
                      <button
                        type="button"
                        class="p-1.5 rounded-lg text-red-400 hover:bg-red-500/15"
                        @click="handleRemoveItem(item.name, item.slot, item.count, item.id)"
                      >
                        <Trash2 class="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="selectedItemMeta" class="p-4 rounded-xl bg-[#161c2e] space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-white">Metadane przedmiotu</span>
                    <button type="button" class="text-xs text-[#2C9BFF]" @click="selectedItemMeta = null">Zamknij</button>
                  </div>
                  <pre class="text-xs font-mono text-slate-300 overflow-x-auto">{{ JSON.stringify(selectedItemMeta, null, 2) }}</pre>
                </div>
              </template>
            </div>

            <!-- ==================== TAB: BL-ADMIN ACTIONS ==================== -->
            <div v-else-if="activeTab === 'blactions'" class="space-y-6">
              <div v-if="!onlineNetId" class="py-12 text-center text-sm text-slate-500">
                Akcje bl-admin wymagają obecności gracza na serwerze.
              </div>
              <template v-else>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div class="space-y-2.5">
                    <h4 class="text-xs font-semibold text-white">Postać & Stan</h4>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('revive', { targetId: onlineNetId })">Revive</button>
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('heal', { targetId: onlineNetId })">Heal HP</button>
                      <button type="button" class="bl-btn-secondary" @click="freezeState = !freezeState; bl.runAction('freeze', { targetId: onlineNetId, freeze: freezeState })">Freeze / Unfreeze</button>
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('slap', { targetId: onlineNetId })">Slap</button>
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('ragdoll', { targetId: onlineNetId })">Ragdoll</button>
                      <button type="button" class="bl-btn-danger" @click="bl.runAction('kill', { targetId: onlineNetId })">Kill</button>
                    </div>
                  </div>

                  <div class="space-y-2.5">
                    <h4 class="text-xs font-semibold text-white">Kajdanki, Worek, Pojazd</h4>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('unhandcuff', { targetId: onlineNetId })">Zdejmij kajdanki</button>
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('removeHeadbag', { targetId: onlineNetId })">Zdejmij worek</button>
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('turnOffEngine', { targetId: onlineNetId })">Zgaś silnik</button>
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('toggleHeadbag', { targetId: onlineNetId })">Załóż worek</button>
                    </div>
                  </div>

                  <div class="space-y-2.5">
                    <h4 class="text-xs font-semibold text-white">Moderacja & Wygląd</h4>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('clothingMenu', { targetId: onlineNetId })">Menu Ubrań</button>
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('charCreator', { targetId: onlineNetId })">Kreator Postaci</button>
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('tattooMenu', { targetId: onlineNetId })">Menu Tatuaży</button>
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('forceLogout', { targetId: onlineNetId })">Force Logout</button>
                      <button type="button" class="bl-btn-secondary" @click="promptRockstarWarn">Rockstar Warn</button>
                      <button type="button" class="bl-btn-danger" @click="promptUnWl">Zabierz WL</button>
                    </div>
                  </div>

                  <div class="space-y-2.5">
                    <h4 class="text-xs font-semibold text-white">Teleportacja & Bucket</h4>
                    <div class="flex flex-wrap gap-2">
                      <input v-model.number="destPlayerId" type="number" placeholder="Docelowe ID" class="bl-input w-28 text-xs" />
                      <button
                        type="button"
                        class="bl-btn-primary"
                        :disabled="!destPlayerId"
                        @click="bl.runAction('teleportPlayerToPlayer', { targetId: onlineNetId, destId: Number(destPlayerId) })"
                      >
                        Przenieś do ID
                      </button>
                      <input v-model.number="bucketInput" type="number" class="bl-input w-20 text-xs font-mono" />
                      <button type="button" class="bl-btn-secondary" @click="bl.runAction('setBucket', { targetId: onlineNetId, bucket: Number(bucketInput) })">
                        Ustaw Bucket
                      </button>
                    </div>
                  </div>

                  <div class="space-y-2.5 md:col-span-2">
                    <h4 class="text-xs font-semibold text-white">Statystyki, Broń, Ped & Potrzeby</h4>
                    <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div class="flex gap-2">
                        <BlSelect
                          v-model="needName"
                          button-class="w-32 text-xs"
                          :options="[
                            { value: 'hunger', label: 'Głód' },
                            { value: 'thirst', label: 'Pragnienie' },
                            { value: 'stress', label: 'Stres' },
                          ]"
                        />
                        <input v-model.number="needVal" type="number" min="0" max="100" class="bl-input w-20 text-xs font-mono" />
                        <button type="button" class="bl-btn-secondary" @click="bl.runAction('setNeed', { targetId: onlineNetId, needName, value: needVal })">Ustaw</button>
                      </div>
                      <div class="flex gap-2">
                        <input v-model="weaponInput" type="text" placeholder="WEAPON_PISTOL" class="bl-input flex-1 text-xs font-mono" />
                        <button type="button" class="bl-btn-secondary" @click="bl.runAction('giveWeapon', { targetId: onlineNetId, weaponName: weaponInput })">Daj broń</button>
                      </div>
                      <div class="flex gap-2">
                        <input v-model="pedInput" type="text" placeholder="Model peda (lub pusty = reset)" class="bl-input flex-1 text-xs font-mono" />
                        <button type="button" class="bl-btn-secondary" @click="bl.runAction('setPed', { targetId: onlineNetId, pedModel: pedInput })">Ustaw Ped</button>
                      </div>
                      <div class="flex gap-2">
                        <input v-model="skillNameInput" type="text" placeholder="strength / stamina" class="bl-input flex-1 text-xs font-mono" />
                        <input v-model.number="skillValInput" type="number" class="bl-input w-20 text-xs font-mono" />
                        <button type="button" class="bl-btn-secondary" @click="bl.runAction('setSkill', { targetId: onlineNetId, skillName: skillNameInput, value: skillValInput })">Ustaw Skill</button>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </div>

            <!-- ==================== TAB: HISTORY, NOTES & IDS ==================== -->
            <div v-else-if="activeTab === 'info'" class="space-y-6">
              <div v-if="!player" class="py-10 text-center text-sm text-slate-500">
                Brak wpisu w historii txAdmin (postać znaleziona tylko w bazie SQL).
              </div>
              <template v-else>
                <div class="space-y-3">
                  <div class="flex items-center justify-between">
                    <h4 class="text-xs font-semibold text-white">Notatka administratora</h4>
                    <button type="button" class="bl-btn-secondary" :disabled="isSaving" @click="toggleWhitelist">
                      {{ player.tsWhitelisted ? 'Odbierz Whitelist' : 'Nadaj Whitelist' }}
                    </button>
                  </div>
                  <textarea v-model="noteDraft" rows="3" placeholder="Notatki o graczu..." class="bl-input" />
                  <button type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveNote">
                    <Save class="w-3.5 h-3.5" />
                    <span>Zapisz notatkę</span>
                  </button>
                </div>

                <div class="space-y-2.5">
                  <div class="flex items-center justify-between">
                    <h4 class="text-xs font-semibold text-white">Zapisane identyfikatory ({{ player.idsOffline.length }})</h4>
                    <button
                      v-if="selectedIdsToRemove.length"
                      type="button"
                      class="bl-btn-danger"
                      :disabled="isSaving"
                      @click="removeSelectedIds"
                    >
                      Usuń zaznaczone ({{ selectedIdsToRemove.length }})
                    </button>
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs font-mono">
                    <label
                      v-for="idStr in player.idsOffline"
                      :key="idStr"
                      class="flex items-center gap-2 py-1.5 cursor-pointer"
                    >
                      <input type="checkbox" :checked="selectedIdsToRemove.includes(idStr)" @change="toggleIdPick(idStr)" />
                      <span class="truncate text-slate-300">{{ idStr }}</span>
                    </label>
                  </div>
                </div>

                <div class="space-y-2">
                  <h4 class="text-xs font-semibold text-white">Historia ostrzeżeń i banów ({{ player.actionHistory.length }})</h4>
                  <div v-if="!player.actionHistory.length" class="text-xs text-slate-500">Czysta historia.</div>
                  <div class="divide-y divide-white/[0.05]">
                    <div
                      v-for="act in player.actionHistory"
                      :key="act.id"
                      class="flex items-center justify-between gap-3 py-2 text-xs cursor-pointer hover:text-[#2C9BFF]"
                      @click="state.openActionModal(act.id)"
                    >
                      <div class="min-w-0">
                        <span class="font-semibold uppercase mr-2" :class="act.type === 'ban' ? 'text-red-400' : 'text-amber-300'">{{ act.type }}</span>
                        <span class="text-white">{{ act.reason }}</span>
                      </div>
                      <span class="text-slate-500 shrink-0">{{ tsToLocaleDateTimeString(act.ts) }}</span>
                    </div>
                  </div>
                </div>
              </template>
            </div>

            <!-- ==================== TAB: BAN ==================== -->
            <div v-else-if="activeTab === 'ban'" class="max-w-lg space-y-4">
              <div class="p-4 rounded-xl bg-red-500/10 flex items-start gap-3 text-xs text-red-200">
                <ShieldAlert class="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>Zbanowanie gracza natychmiast wyrzuci go z serwera i zablokuje wszystkie jego identyfikatory.</span>
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-medium text-slate-300">Czas trwania</label>
                <BlSelect
                  v-model="banDuration"
                  :options="[
                    { value: '2h', label: '2 godziny' },
                    { value: '8h', label: '8 godzin' },
                    { value: '1d', label: '1 dzień' },
                    { value: '2d', label: '2 dni' },
                    { value: '1w', label: '1 tydzień' },
                    { value: '2w', label: '2 tygodnie' },
                    { value: 'permanent', label: 'Permanentny' },
                  ]"
                />
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-medium text-slate-300">Powód bana</label>
                <textarea v-model="banReason" rows="3" placeholder="Opisz powód nałożenia kary..." class="bl-input" />
              </div>
              <button type="button" class="bl-btn-danger py-2.5 px-5" :disabled="isSaving" @click="submitBan">
                Zastosuj Ban
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
