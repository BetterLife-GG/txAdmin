<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { Check, ChevronDown } from 'lucide-vue-next';

export interface BlSelectOption {
  value: string | number | boolean;
  label: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue: string | number | boolean | null | undefined;
    options: BlSelectOption[];
    disabled?: boolean;
    placeholder?: string;
    buttonClass?: string;
  }>(),
  {
    disabled: false,
    placeholder: 'Wybierz...',
    buttonClass: '',
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: any): void;
  (e: 'change', value: any): void;
}>();

const isOpen = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const menuRef = ref<HTMLElement | null>(null);
const menuStyle = ref<Record<string, string>>({});

const selectedLabel = computed(() => {
  const found = props.options.find((o) => o.value === props.modelValue);
  return found ? found.label : props.placeholder;
});

function updatePosition() {
  const el = triggerRef.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom;
  const estHeight = Math.min(260, props.options.length * 36 + 12);
  const openUpward = spaceBelow < estHeight && rect.top > estHeight;

  menuStyle.value = {
    position: 'fixed',
    left: `${rect.left}px`,
    width: `${Math.max(rect.width, 160)}px`,
    top: openUpward ? 'auto' : `${rect.bottom + 6}px`,
    bottom: openUpward ? `${window.innerHeight - rect.top + 6}px` : 'auto',
    zIndex: '9500',
  };
}

async function toggleOpen() {
  if (props.disabled) return;
  isOpen.value = !isOpen.value;
  if (isOpen.value) {
    updatePosition();
    await nextTick();
    updatePosition();
  }
}

function selectOption(opt: BlSelectOption) {
  if (opt.disabled) return;
  const changed = opt.value !== props.modelValue;
  isOpen.value = false;
  emit('update:modelValue', opt.value);
  if (changed) emit('change', opt.value);
}

function onDocPointerDown(e: MouseEvent) {
  if (!isOpen.value) return;
  const target = e.target as Node | null;
  if (triggerRef.value?.contains(target) || menuRef.value?.contains(target)) return;
  isOpen.value = false;
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOpen.value) {
    isOpen.value = false;
  }
}

function onWindowScrollOrResize(e: Event) {
  if (!isOpen.value) return;
  if (e.type === 'scroll' && menuRef.value?.contains(e.target as Node | null)) return;
  updatePosition();
}

onMounted(() => {
  document.addEventListener('mousedown', onDocPointerDown);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onWindowScrollOrResize);
  window.addEventListener('scroll', onWindowScrollOrResize, true);
});

onUnmounted(() => {
  document.removeEventListener('mousedown', onDocPointerDown);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('resize', onWindowScrollOrResize);
  window.removeEventListener('scroll', onWindowScrollOrResize, true);
});
</script>

<template>
  <button
    ref="triggerRef"
    type="button"
    :disabled="disabled"
    class="bl-select-trigger"
    :class="[buttonClass, { 'opacity-45 pointer-events-none': disabled }]"
    @click="toggleOpen"
  >
    <span class="truncate text-left">{{ selectedLabel }}</span>
    <ChevronDown
      class="w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150"
      :class="{ 'rotate-180 text-[#2C9BFF]': isOpen }"
    />
  </button>

  <Teleport to="body">
    <div
      v-if="isOpen"
      ref="menuRef"
      :style="menuStyle"
      class="bl-select-menu max-h-64 overflow-y-auto py-1.5"
    >
      <button
        v-for="opt in options"
        :key="String(opt.value)"
        type="button"
        :disabled="opt.disabled"
        class="bl-select-option"
        :class="{
          'bl-select-option-active': opt.value === modelValue,
          'opacity-40 pointer-events-none': opt.disabled,
        }"
        @click="selectOption(opt)"
      >
        <span class="truncate">{{ opt.label }}</span>
        <Check v-if="opt.value === modelValue" class="w-3.5 h-3.5 text-[#2C9BFF] shrink-0" />
      </button>
    </div>
  </Teleport>
</template>
