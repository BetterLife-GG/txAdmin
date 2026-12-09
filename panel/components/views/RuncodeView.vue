<script setup lang="ts">
import { computed, ref } from 'vue';
import { Code2, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-vue-next';

const state = usePanelState();
const iframeKey = ref(0);

const hasAccess = computed(() => state.hasPerm('all_permissions'));
const isServerAlive = computed(() => Boolean(state.globalStatus.value?.runner.isChildAlive));

const iframeUrl = computed(() => {
  const slug = encodeURIComponent(state.activeServerSlug.value || 'default');
  return `/blRuncode/ui/index.html?txadmin=1&server=${slug}&v=${iframeKey.value}`;
});
</script>

<template>
  <div class="h-[calc(100vh-7rem)] flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div>
        <div class="flex items-center gap-2">
          <Code2 class="w-5 h-5 text-[#2C9BFF]" />
          <h1 class="text-xl font-bold tracking-tight text-white">BetterLife Runcode (Lua IDE)</h1>
          <span
            class="px-2 py-0.5 rounded-full text-[11px] font-medium"
            :class="isServerAlive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'"
          >
            {{ isServerAlive ? 'Mostek gotowy' : 'Serwer wyłączony' }}
          </span>
        </div>
        <p class="text-xs text-slate-400 mt-0.5">
          Wbudowany edytor bl-runcode ze zdalnym wykonywaniem Lua na serwerze i wskazanych graczach.
        </p>
      </div>

      <div v-if="hasAccess" class="flex items-center gap-2">
        <button type="button" class="bl-btn-secondary" @click="iframeKey++">
          <RefreshCw class="w-3.5 h-3.5" />
          <span>Przeładuj IDE</span>
        </button>
        <a :href="iframeUrl" target="_blank" class="bl-btn-secondary">
          <ExternalLink class="w-3.5 h-3.5" />
          <span>Otwórz osobno</span>
        </a>
      </div>
    </div>

    <div
      v-if="!hasAccess"
      class="bg-[#161c2e] rounded-xl p-10 text-center space-y-2 text-slate-300"
    >
      <ShieldAlert class="w-8 h-8 mx-auto text-red-400" />
      <div class="text-sm font-semibold text-white">Brak dostępu do Runcode</div>
      <p class="text-xs text-slate-400">
        Zdalne wykonywanie kodu wymaga konta Master lub pełnych uprawnień (all_permissions).
      </p>
    </div>

    <div v-else class="flex-1 min-h-0 bg-[#1e1e1e] rounded-xl overflow-hidden shadow-2xl">
      <iframe
        :key="iframeKey"
        :src="iframeUrl"
        title="BetterLife Studio Code (bl-runcode)"
        class="w-full h-full border-0 block"
      />
    </div>
  </div>
</template>
