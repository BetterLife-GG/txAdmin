<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { ArrowDownToLine, Eraser, Search, Send, TerminalSquare, Wifi, WifiOff } from 'lucide-vue-next';
import { createPanelSocket } from '../../composables/usePanelSocket';
import { openExternalLink } from '../../utils/navigation';
import type { Socket } from 'socket.io-client';

const state = usePanelState();

const termHostRef = ref<HTMLDivElement | null>(null);
const isConnected = ref(false);
const cmdInput = ref('');
const searchText = ref('');
const showSearch = ref(false);
const historyIndex = ref(-1);
const cmdHistory = ref<string[]>([]);

let socket: Socket | null = null;
let term: Terminal | null = null;
let fitAddon: FitAddon | null = null;
let searchAddon: SearchAddon | null = null;
let resizeObs: ResizeObserver | null = null;

function applyTermTheme() {
  if (!term) return;
  term.options.theme = {
    background: '#131826',
    foreground: '#E2E8F0',
    cursor: '#2C9BFF',
    selectionBackground: 'rgba(44, 155, 255, 0.30)',
  };
}

watch(() => state.theme.value, applyTermTheme);

function sendCommand() {
  const val = cmdInput.value.trim();
  if (!val || !socket || !isConnected.value) return;
  if (val === 'cls' || val === 'clear') {
    term?.clear();
    term?.writeln('\x1b[36m[BetterLife Console Cleared]\x1b[0m');
  } else {
    socket.emit('consoleCommand', val);
    cmdHistory.value = [val, ...cmdHistory.value.filter((c) => c !== val)].slice(0, 50);
  }
  cmdInput.value = '';
  historyIndex.value = -1;
}

function cycleHistory(dir: -1 | 1) {
  if (!cmdHistory.value.length) return;
  const next = historyIndex.value + dir;
  if (next < 0) {
    historyIndex.value = -1;
    cmdInput.value = '';
  } else if (next < cmdHistory.value.length) {
    historyIndex.value = next;
    cmdInput.value = cmdHistory.value[next];
  }
}

function downloadLog() {
  const base = window?.txConsts?.isWebInterface ? '' : 'https://monitor/WebPipe';
  window.open(`${base}/fxserver/downloadLog`, '_blank');
}

onMounted(() => {
  term = new Terminal({
    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
    fontSize: 13,
    lineHeight: 1.35,
    scrollback: 5000,
    convertEol: true,
    cursorBlink: false,
    disableStdin: true,
  });
  fitAddon = new FitAddon();
  searchAddon = new SearchAddon();
  term.loadAddon(fitAddon);
  term.loadAddon(searchAddon);
  term.loadAddon(new WebLinksAddon((_ev, uri) => openExternalLink(uri)));
  applyTermTheme();

  if (termHostRef.value) {
    term.open(termHostRef.value);
    fitAddon.fit();
    resizeObs = new ResizeObserver(() => fitAddon?.fit());
    resizeObs.observe(termHostRef.value);
  }

  socket = createPanelSocket(['liveconsole']);
  socket.on('connect', () => {
    isConnected.value = true;
  });
  socket.on('disconnect', () => {
    isConnected.value = false;
  });
  socket.on('consoleData', (data: string) => {
    term?.write(data);
  });
});

onUnmounted(() => {
  socket?.removeAllListeners();
  socket?.disconnect();
  resizeObs?.disconnect();
  term?.dispose();
});
</script>

<template>
 <div class="flex flex-col gap-4">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Konsola Live (FXServer)</h1>
 <div class="flex items-center gap-2 text-xs font-mono mt-0.5">
 <Wifi v-if="isConnected" class="w-3.5 h-3.5 text-emerald-400" />
 <WifiOff v-else class="w-3.5 h-3.5 text-red-400" />
 <span :class="isConnected ? 'text-emerald-400':'text-red-400'">
            {{ isConnected ? 'Połączono ze strumieniem' : 'Rozłączono' }}
          </span>
        </div>
      </div>

 <div class="flex items-center gap-2">
 <button type="button" class="bl-btn-secondary" @click="showSearch = !showSearch">
 <Search class="w-3.5 h-3.5" />
          <span>Szukaj</span>
        </button>
 <button type="button" class="bl-btn-secondary" @click="term?.clear()">
 <Eraser class="w-3.5 h-3.5" />
          <span>Wyczyść</span>
        </button>
 <button type="button" class="bl-btn-secondary" @click="downloadLog">
 <ArrowDownToLine class="w-3.5 h-3.5" />
          <span>Pobierz log</span>
        </button>
      </div>
    </div>

 <div v-if="showSearch" class="bg-[#161c2e] rounded-xl p-3 flex items-center gap-2">
      <input
        v-model="searchText"
        type="text"
 class="bl-input"
        placeholder="Szukaj w konsoli..."
        @keydown.enter="searchAddon?.findNext(searchText)"
      />
 <button type="button" class="bl-btn-secondary" @click="searchAddon?.findPrevious(searchText)">Poprz.</button>
 <button type="button" class="bl-btn-primary" @click="searchAddon?.findNext(searchText)">Nast.</button>
    </div>

 <div class="bg-[#131826] rounded-xl p-3 min-h-[60vh] overflow-hidden">
 <div ref="termHostRef" class="w-full h-full min-h-[58vh]" />
    </div>

 <form class="flex items-center gap-2.5" @submit.prevent="sendCommand">
 <div class="relative flex-1">
 <span class="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-[#2C9BFF]">&gt;</span>
        <input
          v-model="cmdInput"
          type="text"
          :disabled="!state.hasPerm('console.write') || !isConnected"
          placeholder="Wpisz komendę FXServer (ensure, restart, status...)..."
 class="bl-input pl-8 font-mono text-xs"
          @keydown.up.prevent="cycleHistory(1)"
          @keydown.down.prevent="cycleHistory(-1)"
        />
      </div>
      <button
        type="submit"
 class="bl-btn-primary px-5"
        :disabled="!state.hasPerm('console.write') || !isConnected || !cmdInput.trim()"
      >
 <Send class="w-3.5 h-3.5" />
        <span>Wykonaj</span>
      </button>
    </form>
  </div>
</template>
