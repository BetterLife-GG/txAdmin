<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Camera,
  Database,
  Film,
  Maximize2,
  Square,
  Video,
  X,
} from 'lucide-vue-next';
import { useBlAdmin } from '../../composables/useBlAdmin';
import { usePanelState } from '../../composables/usePanelState';

const state = usePanelState();
const bl = useBlAdmin();

const videoEl = ref<HTMLVideoElement | null>(null);
const lastSnapshotUrl = ref<string | null>(null);
const lastVideoUrl = ref<string | null>(null);
const dmText = ref('');
const warnText = ref('');
const warnRockstar = ref(false);
const freezeToggled = ref(false);
const headbagToggled = ref(false);
const watchReasonInput = ref('');

const t = computed(() => bl.liveTelemetry.value);
const isWatched = computed(() => Boolean(t.value?.watchData));

watch(
  () => bl.liveMediaStream.value,
  (stream) => {
    if (videoEl.value) {
      videoEl.value.srcObject = stream;
    }
  }
);

watch(
  () => bl.liveModalOpen.value,
  (open) => {
    if (open) {
      lastSnapshotUrl.value = null;
      lastVideoUrl.value = null;
      watchReasonInput.value = '';
    }
  }
);

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && bl.liveModalOpen.value) {
    bl.stopLiveStream(true);
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));

async function takeShot() {
  if (!bl.liveTargetId.value) return;
  const res = await bl.captureScreenshot(bl.liveTargetId.value, 0.85);
  if (res?.url) lastSnapshotUrl.value = res.url;
}

async function takeR2Clip() {
  if (!bl.liveTargetId.value) return;
  const res = await bl.captureVideo(bl.liveTargetId.value, 10);
  if (res?.url) lastVideoUrl.value = res.url;
}

function toggleLocalRecord() {
  if (bl.isRecordingLocal.value) {
    bl.stopLocalRecording(true);
  } else {
    bl.startLocalRecording();
  }
}

function openFullscreen() {
  if (videoEl.value && videoEl.value.requestFullscreen) {
    videoEl.value.requestFullscreen().catch(() => {});
  }
}

async function sendDm() {
  if (!bl.liveTargetId.value || !dmText.value.trim()) return;
  await bl.runAction('dm', { targetId: bl.liveTargetId.value, message: dmText.value.trim() });
  dmText.value = '';
}

async function sendWarn() {
  if (!bl.liveTargetId.value || !warnText.value.trim()) return;
  await bl.runAction('warn', {
    targetId: bl.liveTargetId.value,
    message: warnText.value.trim(),
    rockstar: warnRockstar.value,
  });
  warnText.value = '';
}

async function toggleWatch() {
  if (!bl.liveTargetId.value) return;
  const enabling = !isWatched.value;
  await bl.setWatchlist({
    serverId: bl.liveTargetId.value,
    enabled: enabling,
    reason: enabling ? watchReasonInput.value.trim() || 'Obserwacja Live' : undefined,
  });
  const refreshed = await bl.fetchTelemetry(bl.liveTargetId.value);
  if (refreshed) bl.liveTelemetry.value = refreshed;
}

function inspectInDb() {
  const sid = bl.liveTargetId.value;
  if (!sid) return;
  bl.stopLiveStream(true);
  state.openDbExplorer({ serverId: sid, discordId: t.value?.discordId ?? undefined, cid: t.value?.cid ?? undefined });
}
</script>

<template>
  <div
    v-if="bl.liveModalOpen.value"
 class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6"
  >
 <div class="w-full max-w-[1400px] max-h-[94vh] bg-[#131826] rounded-2xl flex flex-col overflow-hidden shadow-2xl">
      <!-- Header -->
 <div class="px-6 py-4 bg-[#111625] flex flex-wrap items-center justify-between gap-3">
 <div class="min-w-0">
 <div class="flex items-center gap-2.5 flex-wrap">
 <span class="font-mono text-xs font-bold text-[#2C9BFF]">
              #{{ bl.liveTargetId.value }}
            </span>
 <span class="text-base font-bold text-white truncate">
              {{ t?.charName || bl.liveTargetName.value }}
            </span>
 <span v-if="t?.charName && t?.name" class="text-xs font-mono text-slate-400">
              ({{ t.name }})
            </span>
            <span
              v-if="isWatched"
 class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-pink-500/15 text-pink-300"
            >
              OBS &middot; {{ (t?.watchData?.reason || 'Obserwowany') }}
            </span>
          </div>
 <div class="flex items-center gap-3 text-[11px] font-mono text-white/45 mt-0.5">
            <span
 class="font-bold uppercase"
 :class="
                bl.liveStatus.value === 'connected'
                  ? 'text-emerald-400'
                  : bl.liveStatus.value === 'error'
                    ? 'text-red-400'
                    : 'text-amber-400'
              "
            >
              {{ bl.liveConnectionType.value }}
            </span>
            <span v-if="bl.liveStats.value.width">{{ bl.liveStats.value.width }}x{{ bl.liveStats.value.height }}</span>
            <span v-if="bl.liveStats.value.fps">{{ bl.liveStats.value.fps }} FPS</span>
            <span v-if="bl.liveStats.value.bitrateKbps">{{ bl.liveStats.value.bitrateKbps }} kbps</span>
          </div>
        </div>

 <div class="flex flex-wrap items-center gap-1.5">
 <button type="button" title="Zrzut ekranu HQ" class="p-2 bg-white/[0.05] text-[#00AAFF] hover:bg-white/[0.1]" @click="takeShot">
 <Camera class="w-4 h-4" />
          </button>
 <button type="button" title="Nagraj klip 10s (R2)" class="p-2 bg-white/[0.05] text-amber-400 hover:bg-white/[0.1]" @click="takeR2Clip">
 <Film class="w-4 h-4" />
          </button>
          <button
            type="button"
            :title="bl.isRecordingLocal.value ? 'Zatrzymaj i pobierz WebM' : 'Nagrywaj lokalnie WebM'"
 class="px-2.5 py-2 text-xs font-bold uppercase flex items-center gap-1.5 transition-colors"
 :class="bl.isRecordingLocal.value ? 'bg-red-500/20 text-red-400':'bg-white/[0.05] text-[#F53CA5] hover:bg-white/[0.1]'"
            :disabled="!bl.liveMediaStream.value"
            @click="toggleLocalRecord"
          >
 <Square v-if="bl.isRecordingLocal.value" class="w-4 h-4 fill-red-400" />
 <Video v-else class="w-4 h-4" />
            <span v-if="bl.isRecordingLocal.value">{{ bl.localRecordingSeconds.value }}s</span>
          </button>
 <button type="button" title="Pełny ekran" class="p-2 bg-white/[0.05] text-white/75 hover:bg-white/[0.1]" @click="openFullscreen">
 <Maximize2 class="w-4 h-4" />
          </button>
 <button type="button" title="Otwórz w Bazie Danych" class="p-2 bg-white/[0.05] text-[#00AAFF] hover:bg-white/[0.1]" @click="inspectInDb">
 <Database class="w-4 h-4" />
          </button>
 <button type="button" title="Zakończ Live (Esc)" class="p-2 bg-red-500/15 text-red-400 hover:bg-red-500 hover:text-white" @click="bl.stopLiveStream(true)">
 <X class="w-4 h-4" />
          </button>
        </div>
      </div>

      <!-- Body -->
 <div class="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 overflow-hidden">
 <div class="xl:col-span-8 bg-[#050609] flex flex-col min-h-0 overflow-y-auto p-4 gap-4">
 <div class="relative aspect-video w-full bg-black flex items-center justify-center overflow-hidden">
 <video ref="videoEl" autoplay playsinline muted class="w-full h-full object-contain bg-black" />

            <div
              v-if="bl.liveStatus.value !== 'connected'"
 class="absolute inset-0 flex flex-col items-center justify-center bg-black/80 text-center p-6"
            >
 <div class="text-sm font-extrabold uppercase tracking-wider text-white">
                {{ bl.liveStatus.value === 'error' ? 'Błąd transmisji WebRTC' : bl.liveConnectionType.value }}
              </div>
 <p v-if="bl.liveError.value" class="text-xs text-red-400 mt-1 max-w-md">
                {{ bl.liveError.value }}
              </p>
 <p v-else class="text-xs text-white/45 mt-1">
                Oczekiwanie na zestawienie połączenia P2P / TURN z klientem gracza...
              </p>
            </div>

 <div v-if="t" class="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
 <span class="px-2 py-0.5 text-[10px] font-mono font-bold bg-black/80 text-emerald-400">
                HP {{ Math.max(0, t.health - 100) }}% / ARM {{ t.armor }}%
              </span>
 <span class="px-2 py-0.5 text-[10px] font-mono font-bold bg-black/80 text-[#00AAFF]">
                {{ t.speed }} KM/H • {{ t.ping }}ms
              </span>
 <span class="px-2 py-0.5 text-[10px] font-mono font-bold bg-black/80 text-white">
                BUCKET {{ t.bucket }}
              </span>
            </div>
          </div>

 <div v-if="lastSnapshotUrl || lastVideoUrl" class="grid grid-cols-1 md:grid-cols-2 gap-4">
 <div v-if="lastSnapshotUrl" class="bg-white/[0.03] p-3 space-y-2">
 <div class="flex items-center justify-between text-[11px] font-extrabold uppercase text-[#00AAFF]">
                <span>Ostatni zrzut ekranu</span>
 <a :href="lastSnapshotUrl" target="_blank" class="underline text-white">Otwórz</a>
              </div>
 <img :src="lastSnapshotUrl" class="w-full h-36 object-cover" />
            </div>
 <div v-if="lastVideoUrl" class="bg-white/[0.03] p-3 space-y-2">
 <div class="flex items-center justify-between text-[11px] font-extrabold uppercase text-amber-400">
                <span>Ostatni klip R2 (10s)</span>
 <a :href="lastVideoUrl" target="_blank" class="underline text-white">Otwórz</a>
              </div>
 <video :src="lastVideoUrl" controls class="w-full h-36 bg-black" />
            </div>
          </div>
        </div>

        <!-- Right Control Rail -->
 <div class="xl:col-span-4 bg-[#080a10] overflow-y-auto p-5 space-y-5">
 <div class="space-y-2.5">
 <div class="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/40">
              Telemetria na żywo
            </div>
 <div v-if="t" class="grid grid-cols-2 gap-2 text-xs">
 <div class="bg-white/[0.03] p-2.5">
 <div class="text-[10px] text-white/40 uppercase">Stan</div>
 <div class="font-bold text-white truncate">{{ t.statusLabel }}</div>
              </div>
 <div class="bg-white/[0.03] p-2.5">
 <div class="text-[10px] text-white/40 uppercase">Postać / Służba</div>
 <div class="font-bold font-mono text-white truncate">
                  CID {{ t.cid ?? '--' }} {{ t.activeDuty ? '• DUTY' : '' }}
                </div>
              </div>
 <div class="bg-white/[0.03] p-2.5">
 <div class="text-[10px] text-white/40 uppercase">Gotówka / Bank</div>
 <div class="font-bold font-mono text-emerald-400 truncate">
                  ${{ t.cash.toLocaleString() }} / {{ t.bankBalance != null ? '$' + t.bankBalance.toLocaleString() : '--' }}
                </div>
              </div>
 <div class="bg-white/[0.03] p-2.5">
 <div class="text-[10px] text-white/40 uppercase">Pozycja</div>
 <div class="font-mono text-[11px] text-white truncate">
                  {{ Math.round(t.coords.x) }}, {{ Math.round(t.coords.y) }}, {{ Math.round(t.coords.z) }}
                </div>
              </div>
 <div v-if="t.vehicle" class="col-span-2 bg-white/[0.03] p-2.5 flex items-center justify-between">
 <span class="font-mono font-bold text-white">{{ t.vehicle.plate || 'BRAK'}} • ENG {{ t.vehicle.engineHealth }}</span>
 <span class="text-[10px] font-mono text-white/50">{{ t.vehicle.locked ? 'ZAMKNIĘTY':'OTWARTY'}}</span>
              </div>
            </div>
          </div>

 <div class="bl-sep" />

 <div class="space-y-2">
 <div class="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/40">
              Obserwacja
            </div>
            <input
              v-if="!isWatched"
              v-model="watchReasonInput"
              type="text"
              placeholder="Powód obserwacji..."
 class="bl-input text-xs py-1.5"
            />
            <button
              type="button"
 class="w-full py-2 text-xs font-extrabold uppercase tracking-wider transition-colors"
 :class="
                isWatched
                  ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                  : 'bg-[#F53CA5]/15 text-[#F53CA5] hover:bg-[#F53CA5]/25'
              "
              @click="toggleWatch"
            >
              {{ isWatched ? 'Usuń oznaczenie obserwacji' : 'Oznacz do obserwacji' }}
            </button>
          </div>

 <div class="bl-sep" />

 <div class="space-y-2">
 <div class="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/40">
              Szybkie Akcje
            </div>
 <div class="grid grid-cols-2 gap-1.5">
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 justify-start" @click="bl.runAction('healAllNeeds', { targetId: bl.liveTargetId.value })">Ulecz + Needs</button>
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 justify-start" @click="bl.runAction('revive', { targetId: bl.liveTargetId.value })">Revive</button>
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 justify-start" @click="freezeToggled = !freezeToggled; bl.runAction('freeze', { targetId: bl.liveTargetId.value, state: freezeToggled })">{{ freezeToggled ? 'Odmróź':'Zamróź'}}</button>
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 justify-start" @click="bl.runAction('ragdoll', { targetId: bl.liveTargetId.value })">Ragdoll</button>
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 justify-start" @click="bl.runAction('engineoff', { targetId: bl.liveTargetId.value })">Zgaś silnik</button>
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 justify-start" @click="bl.runAction('repairVehicle', { targetId: bl.liveTargetId.value })">Napraw pojazd</button>
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 justify-start" @click="bl.runAction('unhandcuff', { targetId: bl.liveTargetId.value })">Odkuj</button>
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 justify-start" @click="headbagToggled = !headbagToggled; bl.runAction('headbag', { targetId: bl.liveTargetId.value, state: headbagToggled })">{{ headbagToggled ? 'Zdejmij worek':'Załóż worek'}}</button>
 <button type="button" class="bl-btn-secondary text-[11px] py-1.5 justify-start text-amber-300" @click="bl.runAction('slap', { targetId: bl.liveTargetId.value, damage: 25 })">Slap (-25)</button>
 <button type="button" class="bl-btn-danger text-[11px] py-1.5 justify-start" @click="bl.runAction('kill', { targetId: bl.liveTargetId.value })">Zabij gracza</button>
            </div>
          </div>

 <div class="space-y-2 pt-2">
 <div class="flex gap-1.5">
 <input v-model="dmText" type="text" placeholder="Wiadomość DM..." class="bl-input text-xs py-1.5 flex-1" @keyup.enter="sendDm" />
 <button type="button" class="bl-btn-primary text-xs px-3 py-1.5 shrink-0" @click="sendDm">DM</button>
            </div>
 <div class="flex gap-1.5">
 <input v-model="warnText" type="text" placeholder="Ostrzeżenie..." class="bl-input text-xs py-1.5 flex-1" @keyup.enter="sendWarn" />
 <button type="button" class="px-3 py-1.5 text-xs font-extrabold uppercase bg-amber-500/20 text-amber-300 hover:bg-amber-500 hover:text-black shrink-0" @click="sendWarn">Warn</button>
            </div>
 <label class="flex items-center gap-2 text-[11px] text-white/45 select-none cursor-pointer">
 <input v-model="warnRockstar" type="checkbox" class="accent-[#F53CA5]" />
              Tryb Rockstar Fullscreen Warning
            </label>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
