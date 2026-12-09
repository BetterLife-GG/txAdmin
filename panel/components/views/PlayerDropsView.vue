<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Loader2, RefreshCw, TrendingDown } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import { playerDropCategories, playerDropCategoryDefaultColor } from '../../utils/playerDropCategories';
import type { PlayerDropsApiResp, PlayerDropsApiSuccessResp } from '@shared/otherTypes';

const { callApi } = useBackendApi();

const windowDays = ref(7);
const isLoading = ref(true);
const errorMsg = ref('');
const dropsData = ref<PlayerDropsApiSuccessResp | null>(null);

async function fetchDrops() {
  isLoading.value = true;
  errorMsg.value = '';
  try {
    const resp = await callApi<PlayerDropsApiResp>({
      method: 'GET',
      path: '/playerDropsData',
      queryParams: { days: windowDays.value },
    });
    if (!resp) {
      errorMsg.value = 'Request failed.';
      return;
    }
    if ('fail_reason' in resp) {
      errorMsg.value = resp.fail_reason;
      dropsData.value = null;
      return;
    }
    dropsData.value = resp;
  } finally {
    isLoading.value = false;
  }
}

onMounted(fetchDrops);
</script>

<template>
 <div class="space-y-5">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Analityka rozłączeń</h1>
 <p class="text-sm text-slate-400 mt-0.5">Statystyki crashy klientów, timeoutów, kicków i rozłączeń sieciowych.</p>
      </div>
 <div class="flex items-center gap-2">
        <BlSelect
          v-model="windowDays"
          button-class="w-40"
          :options="[
            { value: 1, label: 'Ostatnie 24h' },
            { value: 3, label: 'Ostatnie 3 dni' },
            { value: 7, label: 'Ostatnie 7 dni' },
            { value: 14, label: 'Ostatnie 14 dni' },
          ]"
          @change="fetchDrops"
        />
 <button type="button" class="bl-btn-secondary" @click="fetchDrops">
 <RefreshCw class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

 <div v-if="isLoading" class="py-16 flex justify-center">
 <Loader2 class="w-8 h-8 animate-spin text-[#2C9BFF]" />
    </div>
 <div v-else-if="errorMsg || !dropsData" class="bg-[#161c2e] rounded-xl p-8 text-center text-sm text-slate-400">
 <TrendingDown class="w-8 h-8 mx-auto mb-2 opacity-40" />
      <span>{{ errorMsg || 'Brak danych o rozłączeniach dla wybranego zakresu.' }}</span>
    </div>
 <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div class="bg-[#161c2e] rounded-xl p-5">
        <h2 class="text-sm font-semibold text-white pb-3 border-b border-white/[0.05]">Podsumowanie kategorii</h2>
        <div class="divide-y divide-white/[0.05]">
          <div
            v-for="cat in dropsData.summary"
            :key="cat[0]"
            class="flex items-center justify-between py-3 text-xs"
          >
            <div class="flex items-center gap-3">
              <span
                class="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                :style="{ backgroundColor: playerDropCategories[cat[0]]?.color ?? playerDropCategoryDefaultColor }"
              />
              <div>
                <div class="font-semibold text-white">{{ playerDropCategories[cat[0]]?.label ?? cat[0] }}</div>
                <div class="text-xs text-slate-400">{{ playerDropCategories[cat[0]]?.description ?? ''}}</div>
              </div>
            </div>
            <span class="font-mono text-base font-bold text-white tabular-nums">{{ cat[1] }}</span>
          </div>
        </div>
      </div>

      <div class="bg-[#161c2e] rounded-xl p-5">
        <h2 class="text-sm font-semibold text-white pb-3 border-b border-white/[0.05]">
          Ostatnie okna czasowe ({{ dropsData.detailed.length }})
        </h2>
        <div class="max-h-96 overflow-y-auto divide-y divide-white/[0.05]">
          <div
            v-for="win in dropsData.detailed.slice(-24).reverse()"
            :key="win.ts"
            class="flex items-center justify-between py-2.5 text-xs"
          >
            <span class="font-mono text-[#8A96A8]">{{ new Date(win.ts).toLocaleString() }}</span>
            <div class="flex items-center gap-2 font-mono">
              <span
                v-for="[reason, cnt] in win.dropTypes"
                :key="reason"
                class="px-1.5 py-0.5 rounded text-[10px] font-bold text-black"
                :style="{ backgroundColor: playerDropCategories[reason]?.color ?? playerDropCategoryDefaultColor }"
              >
                {{ reason }}: {{ cnt }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
