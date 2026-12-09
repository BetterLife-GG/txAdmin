<script setup lang="ts">
import { ref } from 'vue';
import { Download, ShieldAlert, Trash2 } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';

const state = usePanelState();
const { callApi } = useBackendApi();

const playersFilter = ref('30d');
const bansFilter = ref('expired');
const warnsFilter = ref('30d');
const hwidsFilter = ref('none');
const wlFilter = ref('30d');
const isBusy = ref(false);

async function runCleanDatabase() {
  state.openConfirm({
    title: 'Czyszczenie bazy danych txAdmin',
    message: 'Czy na pewno chcesz trwale usunąć zaznaczone wpisy z playersDB?',
    isDanger: true,
    confirmLabel: 'Wyczyść bazę',
    onConfirm: async () => {
      isBusy.value = true;
      const resp = await callApi<any>({
        method: 'POST',
        path: '/masterActions/cleanDatabase',
        data: {
          players: playersFilter.value,
          bans: bansFilter.value === 'expired' ? 'revokedExpired' : bansFilter.value,
          warns: warnsFilter.value,
          hwids: hwidsFilter.value,
        },
        toastLoadingMessage: 'Czyszczenie bazy danych...',
      });
      isBusy.value = false;
      if (resp && !resp.error) {
        state.addToast({
          type: 'success',
          message: `Usunięto: ${resp.playersRemoved} graczy, ${resp.actionsRemoved} kar, ${resp.hwidsRemoved} HWID (${resp.msElapsed}ms).`,
        });
      }
    },
  });
}

async function runRevokeWhitelists() {
  state.openConfirm({
    title: 'Masowe odebranie Whitelist',
    message: 'Czy na pewno chcesz cofnąć whitelistę wybranym kontom?',
    isDanger: true,
    confirmLabel: 'Cofnij Whitelisty',
    onConfirm: async () => {
      isBusy.value = true;
      const resp = await callApi<any>({
        method: 'POST',
        path: '/masterActions/revokeWhitelists',
        data: { filter: wlFilter.value },
        toastLoadingMessage: 'Aktualizacja whitelisty...',
      });
      isBusy.value = false;
      if (resp && !resp.error) {
        state.addToast({
          type: 'success',
          message: `Odebrano whitelistę dla ${resp.cntRemoved} kont (${resp.msElapsed}ms).`,
        });
      }
    },
  });
}
</script>

<template>
 <div class="space-y-6">
    <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Akcje Master (Konserwacja)</h1>
 <p class="text-sm text-slate-400 mt-0.5">Kopie zapasowe bazy txAdmin, czyszczenie starych wpisów oraz zarządzanie whitelistą.</p>
    </div>

 <div v-if="!state.hasPerm('master')" class="bg-amber-500/10 rounded-xl p-5 flex items-center gap-3 text-sm text-amber-200">
 <ShieldAlert class="w-5 h-5 text-amber-400 shrink-0" />
      <span>Ta sekcja jest dostępna wyłącznie dla głównego administratora (Master).</span>
    </div>

 <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- Database Cleaner -->
 <div class="bg-[#161c2e] rounded-xl p-5 space-y-4">
        <div>
 <h2 class="text-base font-semibold text-white">Czyszczenie bazy graczy i kar</h2>
 <p class="text-xs text-slate-400 mt-0.5">Usuń nieaktywne konta (bez notatek) oraz wygasłe ostrzeżenia lub bany.</p>
        </div>

 <div class="grid grid-cols-2 gap-3 text-xs">
 <div class="space-y-1">
 <label class="text-slate-300 font-medium">Nieaktywni gracze</label>
            <BlSelect
              v-model="playersFilter"
              :options="[
                { value: 'none', label: 'Nie usuwaj' },
                { value: '60d', label: 'Starsze niż 60 dni' },
                { value: '30d', label: 'Starsze niż 30 dni' },
                { value: '15d', label: 'Starsze niż 15 dni' },
              ]"
            />
          </div>
 <div class="space-y-1">
 <label class="text-slate-300 font-medium">Bany</label>
            <BlSelect
              v-model="bansFilter"
              :options="[
                { value: 'none', label: 'Nie usuwaj' },
                { value: 'revoked', label: 'Tylko zdjęte' },
                { value: 'expired', label: 'Zdjęte lub wygasłe' },
                { value: 'all', label: 'Wszystkie' },
              ]"
            />
          </div>
 <div class="space-y-1">
 <label class="text-slate-300 font-medium">Ostrzeżenia (Warny)</label>
            <BlSelect
              v-model="warnsFilter"
              :options="[
                { value: 'none', label: 'Nie usuwaj' },
                { value: 'revoked', label: 'Tylko zdjęte' },
                { value: '30d', label: 'Starsze niż 30 dni' },
                { value: '15d', label: 'Starsze niż 15 dni' },
                { value: 'all', label: 'Wszystkie' },
              ]"
            />
          </div>
 <div class="space-y-1">
 <label class="text-slate-300 font-medium">Identyfikatory HWID</label>
            <BlSelect
              v-model="hwidsFilter"
              :options="[
                { value: 'none', label: 'Zachowaj wszystkie' },
                { value: 'players', label: 'Wyczyść przy graczach' },
                { value: 'bans', label: 'Wyczyść przy banach' },
                { value: 'all', label: 'Wyczyść wszystkie' },
              ]"
            />
          </div>
        </div>

 <button type="button" class="bl-btn-danger" :disabled="isBusy" @click="runCleanDatabase">
 <Trash2 class="w-4 h-4" />
          <span>Wykonaj czyszczenie</span>
        </button>
      </div>

      <!-- Backup & Whitelist Revoker -->
 <div class="space-y-5">
 <div class="bg-[#161c2e] rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
 <h2 class="text-base font-semibold text-white">Backup bazy danych</h2>
 <p class="text-xs text-slate-400 mt-0.5">Pobierz pełny plik JSON bazy graczy i historii kar.</p>
          </div>
 <a href="/masterActions/backupDatabase" target="_blank" class="bl-btn-primary">
 <Download class="w-4 h-4" />
            <span>Pobierz JSON</span>
          </a>
        </div>

 <div class="bg-[#161c2e] rounded-xl p-5 space-y-3">
          <div>
 <h2 class="text-base font-semibold text-white">Masowe cofanie Whitelist</h2>
 <p class="text-xs text-slate-400 mt-0.5">Odbiera status whitelist kontom nieaktywnym od wybranego okresu.</p>
          </div>
 <div class="flex flex-wrap gap-3">
            <BlSelect
              v-model="wlFilter"
              button-class="w-56"
              :options="[
                { value: '30d', label: 'Nieaktywni > 30 dni' },
                { value: '15d', label: 'Nieaktywni > 15 dni' },
                { value: '7d', label: 'Nieaktywni > 7 dni' },
                { value: 'all', label: 'Wszyscy gracze' },
              ]"
            />
 <button type="button" class="bl-btn-danger" :disabled="isBusy" @click="runRevokeWhitelists">
              Cofnij Whitelisty
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
