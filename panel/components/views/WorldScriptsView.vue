<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Compass,
  FastForward,
  Ghost,
  MapPin,
  Megaphone,
  Moon,
  RefreshCw,
  Search,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  Wind,
  Wrench,
  ZapOff,
} from 'lucide-vue-next';
import { ApiTimeout, useBackendApi } from '../../composables/useApi';
import { useBlAdmin } from '../../composables/useBlAdmin';
import { usePanelState } from '../../composables/usePanelState';

const state = usePanelState();
const bl = useBlAdmin();
const { callApi } = useBackendApi();

const activeTab = ref<'world' | 'vehicles' | 'scripts'>('world');

const announceMsg = ref('');
const timeHours = ref(12);
const timeMinutes = ref(0);
const frontDir = ref<'H' | 'V'>('V');
const activeFront = ref<string>('NORMAL');
const sectorId = ref('V2');
const sectorWeather = ref('CLEAR');

const vehSearch = ref('');
const vehRows = ref<any[]>([]);
const isVehLoading = ref(false);

const scooterStations = ref<any[]>([]);
const phoneSearch = ref('');
const phoneResults = ref<{ phones: any[]; twitter: any[]; instashots: any[] }>({
  phones: [],
  twitter: [],
  instashots: [],
});
const hasSearchedPhone = ref(false);
const newPinMap = ref<Record<string, string>>({});

const WEATHER_OPTIONS = [
  { id: 'EXTRASUNNY', label: 'Pełne słońce', icon: Sun },
  { id: 'CLEAR', label: 'Bezchmurnie', icon: CloudSun },
  { id: 'CLOUDS', label: 'Pochmurno', icon: Cloud },
  { id: 'OVERCAST', label: 'Zachmurzenie', icon: Cloud },
  { id: 'CLEARING', label: 'Przejaśnienia', icon: CloudSun },
  { id: 'NEUTRAL', label: 'Neutralna', icon: Wind },
  { id: 'FOGGY', label: 'Gęsta mgła', icon: CloudFog },
  { id: 'SMOG', label: 'Smog', icon: CloudFog },
  { id: 'RAIN', label: 'Deszcz', icon: CloudRain },
  { id: 'THUNDER', label: 'Burza z piorunami', icon: CloudLightning },
  { id: 'SNOWLIGHT', label: 'Lekki śnieg', icon: Snowflake },
  { id: 'SNOW', label: 'Śnieg', icon: Snowflake },
  { id: 'BLIZZARD', label: 'Zamieć śnieżna', icon: Snowflake },
  { id: 'XMAS', label: 'Świąteczny śnieg', icon: Snowflake },
  { id: 'HALLOWEEN', label: 'Halloween', icon: Ghost },
] as const;

const FRONT_PRESETS = [
  { id: 'NORMAL', label: 'Normalny', desc: 'Słońce i lekkie chmury', icon: Sun },
  { id: 'RAINY', label: 'Deszczowy', desc: 'Przelotne opady', icon: CloudRain },
  { id: 'STORM', label: 'Burzowy', desc: 'Ulewa i pioruny', icon: CloudLightning },
  { id: 'FOGGY', label: 'Mglisty', desc: 'Gęsta mgła i smog', icon: CloudFog },
  { id: 'WINTER', label: 'Zimowy', desc: 'Opady śniegu i chłód', icon: Snowflake },
] as const;

const SECTORS = [
  { id: 'V1', label: 'V1 · Port LS i Ocean' },
  { id: 'V2', label: 'V2 · Centrum Downtown i South LS' },
  { id: 'V3', label: 'V3 · Vinewood Hills i Tataviam' },
  { id: 'V4', label: 'V4 · Pustynia Grand Senora i Alamo' },
  { id: 'V5', label: 'V5 · Grapeseed i Mount Chiliad' },
  { id: 'V6', label: 'V6 · Paleto Bay i Północny Ocean' },
  { id: 'H1', label: 'H1 · Zachodnie Wybrzeże i Chumash' },
  { id: 'H2', label: 'H2 · Środek Mapy i Autostrady' },
  { id: 'H3', label: 'H3 · Wschodnie Wybrzeże i Góry' },
] as const;

const TIME_PRESETS = [
  { label: 'Świt', hour: 6, minute: 0, icon: Sunrise },
  { label: 'Południe', hour: 12, minute: 0, icon: Sun },
  { label: 'Zachód', hour: 19, minute: 30, icon: Sunset },
  { label: 'Noc', hour: 23, minute: 30, icon: Moon },
] as const;

const currentWeatherMeta = computed(() => {
  const code = String(bl.worldState.value?.weather || 'EXTRASUNNY').toUpperCase();
  const match = WEATHER_OPTIONS.find((w) => w.id === code);
  return {
    code,
    label: match ? match.label : code,
  };
});

const selectedSectorLabel = computed(() => {
  return SECTORS.find((s) => s.id === sectorId.value)?.label || sectorId.value;
});

async function loadWorld() {
  const resp = await callApi<any>({ method: 'GET', path: '/blAdmin/world' });
  if (resp?.ok && resp.worldState) {
    bl.worldState.value = resp.worldState;
    timeHours.value = resp.worldState.hour ?? 12;
    timeMinutes.value = resp.worldState.minute ?? 0;
  }
}

async function runWorld(action: string, extra: Record<string, any> = {}) {
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/world',
    data: { action, ...extra },
    toastLoadingMessage: 'Aktualizacja świata...',
  });
  if (resp?.ok) {
    if (resp.worldState) {
      bl.worldState.value = resp.worldState;
      timeHours.value = resp.worldState.hour ?? timeHours.value;
      timeMinutes.value = resp.worldState.minute ?? timeMinutes.value;
    }
    state.addToast({ type: 'success', message: resp.message || 'Gotowe.' });
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd świata.' });
  }
}

function sendAnnouncement() {
  const msg = announceMsg.value.trim();
  if (!msg) return;
  runWorld('announcement', { message: msg });
  announceMsg.value = '';
}

function applyPresetTime(hour: number, minute: number) {
  timeHours.value = hour;
  timeMinutes.value = minute;
  runWorld('setTime', { hours: hour, minutes: minute });
}

function applyManualTime() {
  const h = Math.max(0, Math.min(23, Number(timeHours.value) || 0));
  const m = Math.max(0, Math.min(59, Number(timeMinutes.value) || 0));
  timeHours.value = h;
  timeMinutes.value = m;
  runWorld('setTime', { hours: h, minutes: m });
}

function applyFront(frontId: string) {
  activeFront.value = frontId;
  runWorld('setFront', { frontName: frontId, dir: frontDir.value });
}

function setDirection(dir: 'V' | 'H') {
  frontDir.value = dir;
  runWorld('setFrontDir', { dir });
}

async function loadVehicles() {
  isVehLoading.value = true;
  const resp = await callApi<any>({
    method: 'GET',
    path: '/blAdmin/vehicles',
    queryParams: { search: vehSearch.value.trim() },
    timeout: ApiTimeout.MEDIUM,
  });
  isVehLoading.value = false;
  if (resp?.ok && Array.isArray(resp.rows)) {
    vehRows.value = resp.rows;
  }
}

async function runVehicleAction(vehId: number, action: string, extra: Record<string, any> = {}) {
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/vehicles/action',
    data: { vehId, action, ...extra },
    toastLoadingMessage: `Pojazd #${vehId}...`,
  });
  if (resp?.ok) {
    state.addToast({ type: 'success', message: resp.message });
    await loadVehicles();
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd pojazdu.' });
  }
}

function confirmImpoundVehicle(veh: any) {
  state.openConfirm({
    title: 'Odholuj na parking policyjny',
    message: `Czy na pewno wysłać pojazd #${veh.id} (${veh.plate}) na parking policyjny?`,
    confirmLabel: 'Wyślij na parking',
    danger: true,
    onConfirm: () => runVehicleAction(veh.id, 'impound'),
  });
}

function promptChangePlate(veh: any) {
  state.openPrompt({
    title: `Zmiana tablicy #${veh.id}`,
    message: `Aktualna tablica: ${veh.plate}. Podaj nową (max 8 znaków):`,
    initialValue: veh.plate,
    submitLabel: 'Zapisz tablicę',
    onSubmit: (plate) => runVehicleAction(veh.id, 'changePlate', { plate }),
  });
}

async function loadScooters() {
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/scripts',
    data: { action: 'scooters.list' },
  });
  if (resp?.ok && Array.isArray(resp.stations)) {
    scooterStations.value = resp.stations;
  }
}

function confirmDeleteScooter(st: any, idx: number) {
  const name = st.zone || st.label || `Stacja #${idx + 1}`;
  state.openConfirm({
    title: 'Usuń stację hulajnóg',
    message: `Czy na pewno usunąć stację „${name}”?`,
    confirmLabel: 'Usuń stację',
    danger: true,
    onConfirm: () =>
      runScriptAction('scooters.delete', {
        x: st.coords?.x ?? st.x,
        y: st.coords?.y ?? st.y,
        z: st.coords?.z ?? st.z,
      }),
  });
}

async function runScriptAction(action: string, extra: Record<string, any> = {}) {
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/scripts',
    data: { action, ...extra },
    toastLoadingMessage: 'Wykonywanie...',
  });
  if (resp?.ok) {
    state.addToast({ type: 'success', message: resp.message || 'Gotowe.' });
    if (action.startsWith('scooters.')) await loadScooters();
    if (action.startsWith('phone.')) await searchPhones();
  } else {
    state.addToast({ type: 'error', message: resp?.error || resp?.message || 'Błąd skryptu.' });
  }
}

async function searchPhones() {
  hasSearchedPhone.value = true;
  const resp = await callApi<any>({
    method: 'POST',
    path: '/blAdmin/scripts',
    data: { action: 'phone.search', query: phoneSearch.value.trim() },
  });
  if (resp?.ok) {
    phoneResults.value = {
      phones: resp.phones || [],
      twitter: resp.twitter || [],
      instashots: resp.instashots || [],
    };
  }
}

onMounted(() => {
  loadWorld();
  loadVehicles();
  loadScooters();
});
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-white">Świat, Pojazdy i Skrypty</h1>
      <p class="text-sm text-slate-400 mt-0.5">
        Przejrzyste sterowanie pogodą, porą dnia, ogłoszeniami, bazą pojazdów oraz systemami skryptowymi.
      </p>
    </div>

    <div class="flex flex-wrap gap-2 pb-1">
      <button
        type="button"
        class="filter-pill"
        :class="{ active: activeTab === 'world' }"
        @click="activeTab = 'world'"
      >
        Świat &amp; Pogoda
      </button>
      <button
        type="button"
        class="filter-pill"
        :class="{ active: activeTab === 'vehicles' }"
        @click="activeTab = 'vehicles'"
      >
        Baza Pojazdów ({{ vehRows.length }})
      </button>
      <button
        type="button"
        class="filter-pill"
        :class="{ active: activeTab === 'scripts' }"
        @click="activeTab = 'scripts'"
      >
        Hulajnogi &amp; Telefon
      </button>
    </div>

    <!-- WORLD -->
    <div v-if="activeTab === 'world'" class="space-y-5">
      <!-- 1. Global Announcement -->
      <div class="bg-[#161c2e] rounded-xl p-5 space-y-3">
        <div class="flex items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 text-sm font-semibold text-white">
              <Megaphone class="w-4 h-4 text-[#2C9BFF]" />
              <span>Ogłoszenie globalne</span>
            </div>
            <p class="text-xs text-slate-400 mt-0.5">Wyświetla wyraźny baner informacyjny każdemu graczowi na serwerze.</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2.5">
          <input
            v-model="announceMsg"
            type="text"
            placeholder="Wpisz treść komunikatu dla całego serwera..."
            class="bl-input flex-1 min-w-[240px]"
            @keyup.enter="sendAnnouncement"
          />
          <button
            type="button"
            class="bl-btn-primary px-5 disabled:opacity-40 disabled:cursor-not-allowed"
            :disabled="!announceMsg.trim()"
            @click="sendAnnouncement"
          >
            Wyślij ogłoszenie
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <!-- 2. Time & Blackout -->
        <div class="xl:col-span-5 bg-[#161c2e] rounded-xl p-5 space-y-4">
          <div class="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.05]">
            <div>
              <h2 class="text-sm font-semibold text-white">Pora dnia &amp; Oświetlenie</h2>
              <p class="text-xs text-slate-400 mt-0.5">Ustaw godzinę na wyspie jednym kliknięciem lub zatrzymaj zegar.</p>
            </div>
            <div class="text-right shrink-0">
              <div class="font-mono text-xl font-bold text-[#2C9BFF] leading-none">
                {{ String(bl.worldState.value?.hour ?? timeHours).padStart(2, '0') }}:{{ String(bl.worldState.value?.minute ?? timeMinutes).padStart(2, '0') }}
              </div>
              <div class="text-[11px] text-slate-400 mt-1">
                {{ bl.worldState.value?.freezeTime ? 'Zegar zamrożony' : 'Czas płynie' }}
              </div>
            </div>
          </div>

          <!-- Quick time presets -->
          <div class="space-y-1.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Szybka zmiana pory dnia</div>
            <div class="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-2">
              <button
                v-for="preset in TIME_PRESETS"
                :key="preset.label"
                type="button"
                class="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-[#2C9BFF]/15 hover:text-[#2C9BFF] text-slate-200 transition-colors"
                @click="applyPresetTime(preset.hour, preset.minute)"
              >
                <span class="flex items-center gap-2">
                  <component :is="preset.icon" class="w-3.5 h-3.5 text-[#2C9BFF]" />
                  <span>{{ preset.label }}</span>
                </span>
                <span class="font-mono text-[11px] text-slate-400">
                  {{ String(preset.hour).padStart(2, '0') }}:{{ String(preset.minute).padStart(2, '0') }}
                </span>
              </button>
            </div>
          </div>

          <!-- Exact hour / minute -->
          <div class="space-y-1.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Dokładna godzina</div>
            <div class="flex items-center gap-2">
              <label class="flex items-center gap-1.5 text-xs text-slate-400">
                <span>Godz.</span>
                <input v-model.number="timeHours" type="number" min="0" max="23" class="bl-input w-16 font-mono text-center" />
              </label>
              <span class="text-slate-500 font-bold">:</span>
              <label class="flex items-center gap-1.5 text-xs text-slate-400">
                <span>Min.</span>
                <input v-model.number="timeMinutes" type="number" min="0" max="59" class="bl-input w-16 font-mono text-center" />
              </label>
              <button type="button" class="bl-btn-primary px-4 ml-auto" @click="applyManualTime">
                Ustaw
              </button>
            </div>
          </div>

          <!-- Toggles & Sync -->
          <div class="divide-y divide-white/[0.05] pt-1">
            <div class="py-3 flex items-center justify-between gap-3">
              <div>
                <div class="text-xs font-semibold text-white">Zatrzymaj upływ czasu</div>
                <div class="text-[11px] text-slate-400">Blokuje zegar na wybranej godzinie.</div>
              </div>
              <button
                type="button"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0"
                :class="bl.worldState.value?.freezeTime ? 'bg-[#2C9BFF] text-slate-950' : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'"
                @click="runWorld('setFreezeTime', { value: !bl.worldState.value?.freezeTime })"
              >
                {{ bl.worldState.value?.freezeTime ? 'Zamrożony' : 'Odblokowany' }}
              </button>
            </div>

            <div class="py-3 flex items-center justify-between gap-3">
              <div>
                <div class="text-xs font-semibold text-white flex items-center gap-1.5">
                  <ZapOff class="w-3.5 h-3.5 text-amber-300" />
                  <span>Blackout miasta (Brak prądu)</span>
                </div>
                <div class="text-[11px] text-slate-400">Gasi latarnie, sygnalizację i światła budynków.</div>
              </div>
              <button
                type="button"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0"
                :class="bl.worldState.value?.blackout ? 'bg-red-500/20 text-red-300' : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'"
                @click="runWorld('setBlackout', { value: !bl.worldState.value?.blackout })"
              >
                {{ bl.worldState.value?.blackout ? 'Włączony' : 'Wyłączony' }}
              </button>
            </div>

            <div class="pt-3 flex items-center justify-between gap-3">
              <div>
                <div class="text-xs font-semibold text-white">Wymuś synchronizację</div>
                <div class="text-[11px] text-slate-400">Odświeża stan pogody i czasu u wszystkich graczy.</div>
              </div>
              <button type="button" class="bl-btn-secondary px-3 py-1.5 shrink-0" @click="runWorld('syncNow')">
                <RefreshCw class="w-3.5 h-3.5" />
                <span>Synchronizuj</span>
              </button>
            </div>
          </div>
        </div>

        <!-- 3. Static Global Weather -->
        <div class="xl:col-span-7 bg-[#161c2e] rounded-xl p-5 space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/[0.05]">
            <div>
              <h2 class="text-sm font-semibold text-white">Pogoda na całej mapie</h2>
              <p class="text-xs text-slate-400 mt-0.5">
                Kliknij dowolny kafelek, aby od razu ustawić pogodę dla całego stanu San Andreas.
              </p>
            </div>
            <div class="text-right shrink-0">
              <div class="text-xs font-semibold text-amber-300">{{ currentWeatherMeta.label }}</div>
              <div class="font-mono text-[11px] text-slate-500">{{ currentWeatherMeta.code }}</div>
            </div>
          </div>

          <div class="flex items-center justify-between gap-3 py-2 border-b border-white/[0.05]">
            <div>
              <div class="text-xs font-semibold text-white">Dynamiczna pogoda (System frontów)</div>
              <div class="text-[11px] text-slate-400">
                Aby ręcznie ustawiona pogoda nie zmieniła się sama po kilku minutach, przełącz ją na tryb statyczny.
              </div>
            </div>
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0"
              :class="!bl.worldState.value?.freezeWeather ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#2C9BFF]/20 text-[#2C9BFF]'"
              @click="runWorld('setFreezeWeather', { value: !bl.worldState.value?.freezeWeather })"
            >
              {{ bl.worldState.value?.freezeWeather ? 'Tryb statyczny (Zamrożona)' : 'Dynamiczna (Aktywna)' }}
            </button>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              v-for="w in WEATHER_OPTIONS"
              :key="w.id"
              type="button"
              class="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors"
              :class="
                currentWeatherMeta.code === w.id
                  ? 'bg-[#2C9BFF]/20 text-white'
                  : 'bg-white/[0.03] hover:bg-white/[0.07] text-slate-200'
              "
              @click="runWorld('setWeather', { weather: w.id })"
            >
              <component
                :is="w.icon"
                class="w-4 h-4 shrink-0"
                :class="currentWeatherMeta.code === w.id ? 'text-[#2C9BFF]' : 'text-slate-400'"
              />
              <div class="min-w-0">
                <div class="text-xs font-semibold truncate">{{ w.label }}</div>
                <div class="text-[10px] font-mono text-slate-500">{{ w.id }}</div>
              </div>
            </button>
          </div>
        </div>
      </div>

      <!-- 4 & 5. Dynamic Fronts & Map Sectors -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <!-- Dynamic Weather Fronts -->
        <div class="xl:col-span-6 bg-[#161c2e] rounded-xl p-5 space-y-4">
          <div class="pb-3 border-b border-white/[0.05]">
            <h2 class="text-sm font-semibold text-white">Fronty pogodowe (Przesuwająca się fala)</h2>
            <p class="text-xs text-slate-400 mt-0.5">
              Wybierz gotowy typ frontu przechodzącego falami przez mapę (bez wpisywania kodów ręcznie).
            </p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              v-for="fr in FRONT_PRESETS"
              :key="fr.id"
              type="button"
              class="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-left transition-colors"
              :class="
                activeFront === fr.id
                  ? 'bg-[#2C9BFF]/20 text-white'
                  : 'bg-white/[0.03] hover:bg-white/[0.07] text-slate-200'
              "
              @click="applyFront(fr.id)"
            >
              <component
                :is="fr.icon"
                class="w-4 h-4 shrink-0"
                :class="activeFront === fr.id ? 'text-[#2C9BFF]' : 'text-slate-400'"
              />
              <div class="min-w-0">
                <div class="text-xs font-semibold">{{ fr.label }}</div>
                <div class="text-[11px] text-slate-400 truncate">{{ fr.desc }}</div>
              </div>
            </button>
          </div>

          <div class="pt-2 border-t border-white/[0.05] flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-1.5">
              <Compass class="w-3.5 h-3.5 text-slate-400 mr-1" />
              <button
                type="button"
                class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                :class="frontDir === 'V' ? 'bg-[#2C9BFF] text-slate-950 font-semibold' : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'"
                @click="setDirection('V')"
              >
                Północ ↔ Południe (V)
              </button>
              <button
                type="button"
                class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                :class="frontDir === 'H' ? 'bg-[#2C9BFF] text-slate-950 font-semibold' : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'"
                @click="setDirection('H')"
              >
                Zachód ↔ Wschód (H)
              </button>
            </div>

            <button type="button" class="bl-btn-secondary px-3 py-1.5" @click="runWorld('advanceStage')">
              <FastForward class="w-3.5 h-3.5 text-[#F53CA5]" />
              <span>Przesuń etap (+1/4)</span>
            </button>
          </div>
        </div>

        <!-- Per-Sector Weather Override -->
        <div class="xl:col-span-6 bg-[#161c2e] rounded-xl p-5 space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/[0.05]">
            <div>
              <h2 class="text-sm font-semibold text-white">Pogoda w wybranej dzielnicy (Sektor)</h2>
              <p class="text-xs text-slate-400 mt-0.5">
                Nadpisuje pogodę lokalnie w jednej strefie bez zmiany warunków na całej mapie.
              </p>
            </div>
            <span class="text-xs font-medium text-[#2C9BFF]">{{ selectedSectorLabel }}</span>
          </div>

          <div class="space-y-1.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">1. Wybierz dzielnicę / sektor</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
              <button
                v-for="s in SECTORS"
                :key="s.id"
                type="button"
                class="flex items-center gap-2 px-3 py-2 rounded-lg text-left text-xs transition-colors"
                :class="
                  sectorId === s.id
                    ? 'bg-[#2C9BFF]/20 text-white font-semibold'
                    : 'bg-white/[0.03] hover:bg-white/[0.07] text-slate-300'
                "
                @click="sectorId = s.id"
              >
                <MapPin class="w-3.5 h-3.5 shrink-0" :class="sectorId === s.id ? 'text-[#2C9BFF]' : 'text-slate-500'" />
                <span class="truncate">{{ s.label }}</span>
              </button>
            </div>
          </div>

          <div class="space-y-2 pt-1 border-t border-white/[0.05]">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">2. Wybierz pogodę dla sektora {{ sectorId }}</div>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="w in WEATHER_OPTIONS"
                :key="'sec_' + w.id"
                type="button"
                class="px-2.5 py-1 rounded-md text-xs transition-colors"
                :class="
                  sectorWeather === w.id
                    ? 'bg-[#F53CA5]/25 text-white font-semibold'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300'
                "
                @click="sectorWeather = w.id"
              >
                {{ w.label }}
              </button>
            </div>
            <div class="pt-1 flex justify-end">
              <button
                type="button"
                class="bl-btn-primary px-5"
                @click="runWorld('setSectorWeather', { sectorId, weather: sectorWeather })"
              >
                Ustaw w dzielnicy {{ sectorId }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- VEHICLES -->
    <div v-else-if="activeTab === 'vehicles'" class="space-y-4">
      <div class="flex gap-2">
        <div class="relative flex-1 max-w-lg">
          <Search class="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="vehSearch"
            type="text"
            placeholder="Szukaj po tablicy, modelu, ID, CID lub właścicielu..."
            class="bl-input pl-9"
            @keyup.enter="loadVehicles"
          />
        </div>
        <button type="button" class="bl-btn-primary px-5" :disabled="isVehLoading" @click="loadVehicles">Szukaj</button>
      </div>

      <div class="bg-[#161c2e] rounded-xl overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="border-b border-white/[0.06] text-xs font-semibold text-slate-400">
                <th class="px-4 py-3">ID / Tablica</th>
                <th class="px-4 py-3">Model</th>
                <th class="px-4 py-3">Właściciel</th>
                <th class="px-4 py-3">Garaż</th>
                <th class="px-4 py-3">Stan</th>
                <th class="px-4 py-3 text-right">Akcje</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              <tr v-if="!vehRows.length">
                <td colspan="6" class="px-4 py-10 text-center text-slate-500">Brak pojazdów pasujących do wyszukiwania.</td>
              </tr>
              <tr v-for="v in vehRows" :key="v.id" class="hover:bg-white/[0.03] transition-colors">
                <td class="px-4 py-3 font-mono text-xs">
                  <span class="text-[#2C9BFF] font-bold">#{{ v.id }}</span>
                  <span class="ml-2 px-2 py-0.5 rounded bg-white/5 text-white">{{ v.plate }}</span>
                  <span v-if="v.isSpawned" class="ml-1.5 text-[11px] text-emerald-400">Na mapie</span>
                </td>
                <td class="px-4 py-3 font-semibold text-white">{{ v.model }}</td>
                <td class="px-4 py-3 text-xs">
                  <span v-if="v.owner_cid" class="text-white">CID {{ v.owner_cid }} ({{ v.owner_firstname }} {{ v.owner_lastname }})</span>
                  <span v-else-if="v.owning_faction" class="text-[#2C9BFF]">Frakcja: {{ v.owning_faction }}</span>
                  <span v-else class="text-slate-400">{{ v.organization || '—' }}</span>
                </td>
                <td class="px-4 py-3 font-mono text-xs text-slate-400">{{ v.garage || 'impound' }}</td>
                <td class="px-4 py-3 font-mono text-xs text-slate-300">
                  Silnik {{ Math.round(v.health_engine ?? 1000) }} &middot; Paliwo {{ Math.round(v.data_fuel ?? 100) }}%
                </td>
                <td class="px-4 py-3 text-right">
                  <div class="inline-flex gap-1.5">
                    <button type="button" class="bl-btn-secondary px-2.5 py-1.5" @click="runVehicleAction(v.id, 'repair')">
                      <Wrench class="w-3.5 h-3.5" />
                      <span>Napraw</span>
                    </button>
                    <button type="button" class="bl-btn-secondary px-2.5 py-1.5" @click="runVehicleAction(v.id, 'garage')">Do garażu</button>
                    <button type="button" class="bl-btn-secondary px-2.5 py-1.5 !text-amber-300" @click="confirmImpoundVehicle(v)">Na parking</button>
                    <button type="button" class="bl-btn-secondary px-2.5 py-1.5" @click="promptChangePlate(v)">Tablica</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- SCOOTERS & PHONE -->
    <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div class="bg-[#161c2e] rounded-xl p-5 space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-sm font-semibold text-white">Stacje hulajnóg ({{ scooterStations.length }})</div>
            <div class="text-xs text-slate-400">Lista punktów wypożyczania hulajnóg bl-scooter-renting.</div>
          </div>
          <div class="flex gap-1.5">
            <button type="button" class="bl-btn-secondary px-3 py-1.5" @click="loadScooters">Odśwież</button>
            <button type="button" class="bl-btn-primary px-3 py-1.5" @click="runScriptAction('scooters.reload')">Przeładuj</button>
          </div>
        </div>
        <div class="max-h-72 overflow-y-auto divide-y divide-white/5">
          <div v-if="!scooterStations.length" class="py-6 text-xs text-slate-500">Brak stacji hulajnóg.</div>
          <div v-for="(st, idx) in scooterStations" :key="idx" class="py-2.5 flex items-center justify-between text-xs">
            <div class="font-mono text-white">
              {{ st.zone || st.label || `Stacja #${idx + 1}` }}
              <span class="text-slate-400 ml-1">({{ Math.round(st.coords?.x ?? st.x ?? 0) }}, {{ Math.round(st.coords?.y ?? st.y ?? 0) }})</span>
            </div>
            <button type="button" class="bl-btn-danger px-2.5 py-1" @click="confirmDeleteScooter(st, idx)">
              Usuń
            </button>
          </div>
        </div>
      </div>

      <div class="bg-[#161c2e] rounded-xl p-5 space-y-3">
        <div>
          <div class="text-sm font-semibold text-white">Zarządzanie yflipphone</div>
          <div class="text-xs text-slate-400">Resetowanie kodu PIN urządzeń oraz nadawanie weryfikacji kont Y / Instashots.</div>
        </div>
        <div class="flex gap-2">
          <input
            v-model="phoneSearch"
            type="text"
            placeholder="IMEI, numer telefonu lub @username..."
            class="bl-input flex-1"
            @keyup.enter="searchPhones"
          />
          <button type="button" class="bl-btn-primary px-4" @click="searchPhones">Szukaj</button>
        </div>

        <div
          v-if="!hasSearchedPhone"
          class="py-6 text-center text-xs text-slate-500"
        >
          Wpisz numer telefonu, numer IMEI lub nazwę użytkownika @nick i kliknij „Szukaj”.
        </div>
        <div
          v-else-if="!phoneResults.phones.length && !phoneResults.twitter.length && !phoneResults.instashots.length"
          class="py-6 text-center text-xs text-slate-500"
        >
          Nie znaleziono pasujących telefonów ani profili społecznościowych.
        </div>

        <div v-if="phoneResults.phones.length" class="divide-y divide-white/[0.05] max-h-44 overflow-y-auto">
          <div v-for="ph in phoneResults.phones" :key="ph.id" class="py-2.5 flex items-center justify-between gap-2 text-xs">
            <div class="font-mono">
              <div class="text-white font-semibold">{{ ph.phone_number }} &middot; {{ ph.phone_imei }}</div>
              <div class="text-slate-400">Aktualny PIN: {{ ph.pin || 'Brak' }}</div>
            </div>
            <div class="flex gap-1.5">
              <input v-model="newPinMap[ph.phone_imei]" type="text" maxlength="4" placeholder="Nowy PIN" class="bl-input w-24 py-1 text-xs font-mono" />
              <button
                type="button"
                class="bl-btn-secondary px-2.5 py-1 disabled:opacity-40"
                :disabled="!newPinMap[ph.phone_imei]"
                @click="runScriptAction('phone.setPin', { imei: ph.phone_imei, pin: newPinMap[ph.phone_imei] })"
              >
                Zmień PIN
              </button>
            </div>
          </div>
        </div>

        <div v-if="phoneResults.twitter.length || phoneResults.instashots.length" class="divide-y divide-white/[0.05] max-h-44 overflow-y-auto">
          <div v-for="acc in phoneResults.twitter" :key="'y_' + acc.username" class="py-2.5 flex items-center justify-between text-xs">
            <span><strong class="text-[#2C9BFF]">Y:</strong> @{{ acc.username }} ({{ acc.display_name }})</span>
            <button type="button" class="bl-btn-secondary px-2.5 py-1" @click="runScriptAction('phone.toggleVerify', { app: 'twitter', username: acc.username })">
              {{ acc.verified ? 'Zabierz Verify' : 'Nadaj Verify' }}
            </button>
          </div>
          <div v-for="acc in phoneResults.instashots" :key="'ig_' + acc.username" class="py-2.5 flex items-center justify-between text-xs">
            <span><strong class="text-[#F53CA5]">IG:</strong> @{{ acc.username }} ({{ acc.display_name }})</span>
            <button type="button" class="bl-btn-secondary px-2.5 py-1" @click="runScriptAction('phone.toggleVerify', { app: 'instashots', username: acc.username })">
              {{ acc.verified ? 'Zabierz Verify' : 'Nadaj Verify' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
