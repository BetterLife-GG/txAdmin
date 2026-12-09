<script setup lang="ts">
defineProps<{
  subtitle?: string;
  compact?: boolean;
  iconOnly?: boolean;
}>();
</script>

<template>
 <div class="inline-flex items-center gap-3 select-none">
    <img
      src="/betterlife-logo.svg"
      alt="BetterLife"
 class="shrink-0 object-contain"
 :class="compact ? 'h-7 w-7':'h-8 w-8'"
    />
 <div v-if="!iconOnly" class="flex items-baseline gap-2 leading-none whitespace-nowrap">
      <span
 class="font-bold tracking-tight text-white"
 :class="compact ? 'text-xl':'text-2xl'"
      >
        BetterLife
      </span>
      <span
        v-if="subtitle"
 class="text-xs font-semibold text-[#2C9BFF]"
      >
        {{ subtitle }}
      </span>
    </div>
  </div>
</template>
