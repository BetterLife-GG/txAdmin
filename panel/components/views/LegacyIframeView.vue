<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const props = defineProps<{
  legacyUrl: string;
  title: string;
}>();

const state = usePanelState();
const iframeRef = ref<HTMLIFrameElement | null>(null);

const iframeSrc = computed(() => {
  const base = window?.txConsts?.isWebInterface ? '' : 'https://monitor/WebPipe';
  return `${base}/legacy/${props.legacyUrl}`;
});

function syncThemeToIframe() {
  try {
    const body = iframeRef.value?.contentDocument?.body;
    if (body) {
 body.classList.toggle('theme--dark', state.theme.value === 'dark');
    }
  } catch {}
}

watch(() => state.theme.value, syncThemeToIframe);
</script>

<template>
 <div class="h-full flex flex-col space-y-3">
 <div class="flex items-center justify-between bg-black -4 -[#00AAFF] px-4 py-2.5 shrink-0">
 <h1 class="text-sm font-extrabold uppercase tracking-wider text-white">{{ title }}</h1>
 <span class="text-[10px] font-mono uppercase tracking-widest text-[#8A96A8]">/legacy/{{ legacyUrl }}</span>
    </div>
 <div class="flex-1 bl-card overflow-hidden min-h-[72vh]">
      <iframe
        id="legacyPageIframe"
        ref="iframeRef"
        :src="iframeSrc"
 class="w-full h-full min-h-[72vh] -0 bg-transparent"
        @load="syncThemeToIframe"
      />
    </div>
  </div>
</template>
