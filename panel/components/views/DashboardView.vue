<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { Activity, Cpu, DoorOpen, Gauge, HardDrive, Loader2, Timer, Users } from 'lucide-vue-next';
import { createPanelSocket } from '../../composables/usePanelSocket';
import { useBackendApi } from '../../composables/useApi';
import {
  formatTickBoundary,
  getBucketTicketsEstimatedTime,
  getServerStatsData,
  getTimeWeightedHistogram,
  processPerfLog,
} from '../../utils/chartingUtils';
import drawFullPerfChart from '../../utils/drawFullPerfChart';
import { playerDropCategories, playerDropCategoryDefaultColor } from '../../utils/playerDropCategories';
import { dateToLocaleDateString, dateToLocaleTimeString, isDateToday } from '../../utils/dateTime';
import type { PerfChartApiResp, PerfChartApiSuccessResp } from '@shared/otherTypes';
import type { DashboardDataEventType } from '@shared/socketioTypes';
import type { Socket } from 'socket.io-client';

const state = usePanelState();
const { authedFetch } = useBackendApi();

const selectedThread = ref<'svMain' | 'svSync' | 'svNetwork'>('svMain');
const chartApiData = ref<PerfChartApiSuccessResp | null>(null);
const chartApiAge = ref(0);
const chartError = ref('');
const isChartLoading = ref(true);

const chartContainerRef = ref<HTMLDivElement | null>(null);
const svgRef = ref<SVGSVGElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const activeDropId = ref<string | null>(null);

let dashSocket: Socket | null = null;
let resizeObserver: ResizeObserver | null = null;
let refreshInterval: ReturnType<typeof setInterval> | null = null;

async function fetchPerfChart() {
  isChartLoading.value = true;
  chartError.value = '';
  try {
    const resp = await authedFetch<PerfChartApiResp>(`/perfChartData/${selectedThread.value}/`);
    if (!resp) {
      chartError.value = 'Empty response from server.';
      chartApiData.value = null;
    } else if ('fail_reason' in resp) {
      chartError.value = resp.fail_reason;
      chartApiData.value = null;
    } else {
      chartApiData.value = resp as PerfChartApiSuccessResp;
      chartApiAge.value = Date.now();
    }
  } catch (e: any) {
    chartError.value = e?.message || 'Failed to load performance data.';
  } finally {
    isChartLoading.value = false;
  }
}

const processedFullChart = computed(() => {
  if (!chartApiData.value) return null;
  const parsed = processPerfLog(chartApiData.value.threadPerfLog, (perfLog) => {
    const est = getBucketTicketsEstimatedTime([...chartApiData.value!.boundaries]);
    return getTimeWeightedHistogram([...perfLog.buckets], est);
  });
  if (!parsed) return null;
  return {
    ...parsed,
    bucketLabels: chartApiData.value.boundaries.map(formatTickBoundary),
  };
});

watch(
  [processedFullChart, chartApiAge],
  ([parsed]) => {
    if (!parsed) {
      state.dashServerStats.value = undefined;
    } else {
      state.dashServerStats.value = getServerStatsData(parsed.lifespans, 24, chartApiAge.value);
    }
  },
  { immediate: true }
);

function renderFullChart() {
  const parsed = processedFullChart.value;
  if (!parsed || !svgRef.value || !canvasRef.value || !chartContainerRef.value) return;
  const width = chartContainerRef.value.clientWidth;
  const height = chartContainerRef.value.clientHeight;
  if (!width || !height || !parsed.lifespans.length) return;

  try {
    drawFullPerfChart({
      svgRef: svgRef.value,
      canvasRef: canvasRef.value,
      setRenderError: (err) => {
        chartError.value = err;
      },
      size: { width, height },
      margins: { top: 12, right: 56, bottom: 34, left: 42, axis: 1 },
      isDarkMode: state.theme.value === 'dark',
      ...parsed,
      cursorSetter: (snap) => {
        state.dashPerfCursor.value = snap ? { threadName: selectedThread.value, snap } : undefined;
      },
    });
  } catch (err: any) {
    chartError.value = err?.message || 'Chart render failed.';
  }
}

watch([processedFullChart, () => state.theme.value], () => {
  setTimeout(renderFullChart, 0);
});

watch(selectedThread, () => {
  fetchPerfChart();
});

const telemetryStats = computed(() => {
  const svrt = state.dashSvRuntime.value;
  const cursor = state.dashPerfCursor.value;
  const past = state.dashServerStats.value;

  const uptimePct = past?.uptimePct ? `${past.uptimePct.toFixed(2)}%` : '--';
  const medianPlayers = past?.medianPlayerCount ? Math.ceil(past.medianPlayerCount) : '--';
  const fxsMem = cursor?.snap.fxsMemory ?? svrt?.fxsMemory;
  const nodeUsed = cursor?.snap.nodeMemory ?? svrt?.nodeMemory?.used;
  const nodeLimit = svrt?.nodeMemory?.limit ?? 0;
  const nodePct = nodeUsed && nodeLimit ? Math.ceil((nodeUsed / nodeLimit) * 100) : 0;

  let cursorTime = 'LIVE';
  if (cursor?.snap) {
    const tStr = dateToLocaleTimeString(cursor.snap.end, '2-digit', '2-digit');
    const dStr = dateToLocaleDateString(cursor.snap.end, 'short');
    cursorTime = isDateToday(cursor.snap.end) ? tStr : `${tStr} - ${dStr}`;
  }

  return {
    uptimePct,
    medianPlayers,
    fxsMemStr: typeof fxsMem === 'number' ? `${fxsMem.toFixed(1)} MB` : '--',
    nodeMemStr: typeof nodeUsed === 'number' ? `${nodeUsed.toFixed(1)} MB` : '--',
    nodePct,
    cursorTime,
  };
});

const threadHistogramBars = computed(() => {
  const svrt = state.dashSvRuntime.value;
  const cursor = state.dashPerfCursor.value;
  if (!svrt?.perfBoundaries || !svrt.perfBucketCounts) return [];

  const thread = cursor?.threadName || selectedThread.value;
  const buckets = cursor ? cursor.snap.weightedPerf : getTimeWeightedHistogram(
    svrt.perfBucketCounts[selectedThread.value] || [],
    getBucketTicketsEstimatedTime([...svrt.perfBoundaries])
  );
  const rawCounts = cursor ? [] : (svrt.perfBucketCounts[selectedThread.value] || []);

  return svrt.perfBoundaries.map((b, idx) => {
    const pct = Math.max(0, Math.min(100, (buckets[idx] ?? 0) * 100));
    const color =
      idx <= 3 ? '#10B981' : idx <= 6 ? '#34D399' : idx <= 9 ? '#FBBF24' : idx <= 11 ? '#F97316' : '#EF4444';
    return {
      label: formatTickBoundary(b),
      pct,
      count: rawCounts[idx] ?? null,
      color,
      thread,
    };
  });
});

const playerDropsSummary = computed(() => {
  const raw = state.dashPlayerDrop.value?.summaryLast6h;
  if (!raw || !raw.length) return { total: 0, items: [] as any[] };
  const total = raw.reduce((acc, [, c]) => acc + c, 0);
  const items = raw.map(([reason, count]) => ({
    id: reason,
    label: playerDropCategories[reason]?.label ?? reason,
    count,
    pct: total > 0 ? ((count / total) * 100).toFixed(1) : '0.0',
    color: playerDropCategories[reason]?.color ?? playerDropCategoryDefaultColor,
  }));
  return { total, items };
});

onMounted(() => {
  dashSocket = createPanelSocket(['dashboard']);
  dashSocket.on('dashboard', (data: DashboardDataEventType) => {
    state.dashSvRuntime.value = data.svRuntime;
    state.dashPlayerDrop.value = data.playerDrop;
    state.dashDataTs.value = Date.now();
  });

  fetchPerfChart();
  refreshInterval = setInterval(fetchPerfChart, 60_000);

  if (chartContainerRef.value) {
    resizeObserver = new ResizeObserver(() => renderFullChart());
    resizeObserver.observe(chartContainerRef.value);
  }
});

onUnmounted(() => {
  dashSocket?.removeAllListeners();
  dashSocket?.disconnect();
  resizeObserver?.disconnect();
  if (refreshInterval) clearInterval(refreshInterval);
});
</script>

<template>
 <div class="space-y-6">
    <!-- Clean R2 Heading -->
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Przegląd serwera</h1>
 <p class="text-sm text-slate-400 mt-0.5">
          Telemetria czasu rzeczywistego &middot;
 <span class="font-mono text-[#2C9BFF]">{{ telemetryStats.cursorTime }}</span>
        </p>
      </div>

 <div class="flex items-center gap-1.5">
        <button
          v-for="t in (['svMain', 'svSync', 'svNetwork'] as const)"
          :key="t"
          type="button"
 class="filter-pill font-mono text-xs"
 :class="{ active: selectedThread === t }"
          @click="selectedThread = t"
        >
          {{ t }}
        </button>
      </div>
    </div>

    <!-- Inline Metrics Bar (Zero KPI kafelki) -->
    <div class="flex flex-wrap items-center gap-x-8 gap-y-2 py-2.5 px-4 rounded-xl bg-white/[0.03] text-xs">
      <div class="flex items-baseline gap-2">
        <span class="text-slate-400">Dostępność 24h</span>
        <span class="text-base font-bold font-mono tabular-nums text-[#2C9BFF]">{{ telemetryStats.uptimePct }}</span>
      </div>
      <div class="flex items-baseline gap-2">
        <span class="text-slate-400">Mediana graczy</span>
        <span class="text-base font-bold font-mono tabular-nums text-white">{{ telemetryStats.medianPlayers }}</span>
        <span class="text-slate-400 font-mono">({{ state.playerCount.value }} online)</span>
      </div>
      <div class="flex items-baseline gap-2">
        <span class="text-slate-400">FXServer</span>
        <span class="text-base font-bold font-mono tabular-nums text-white">{{ telemetryStats.fxsMemStr }}</span>
      </div>
      <div class="flex items-center gap-2.5">
        <span class="text-slate-400">Node.js</span>
        <span class="text-base font-bold font-mono tabular-nums text-white">{{ telemetryStats.nodeMemStr }}</span>
        <span class="font-mono font-semibold text-emerald-400">{{ telemetryStats.nodePct }}%</span>
        <div class="w-16 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            class="h-full rounded-full transition-all"
            :class="telemetryStats.nodePct > 85 ? 'bg-red-500' : telemetryStats.nodePct > 70 ? 'bg-amber-400' : 'bg-emerald-400'"
            :style="{ width: `${Math.min(100, telemetryStats.nodePct)}%` }"
          />
        </div>
      </div>
    </div>

    <!-- Main Analytical Workspace -->
 <div class="grid grid-cols-1 2xl:grid-cols-12 gap-5">
      <!-- Left: Full Server Performance Heatmap/Line Chart -->
 <div class="2xl:col-span-8 bg-[#161c2e] rounded-xl overflow-hidden flex flex-col">
 <div class="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.05]">
 <h2 class="text-sm font-semibold text-white">
            Wydajność serwera ({{ selectedThread }})
          </h2>
 <span class="text-xs font-mono text-slate-400">Ostatnie 30h</span>
        </div>

 <div ref="chartContainerRef" class="relative h-[420px] w-full overflow-hidden">
          <div
            v-if="isChartLoading"
 class="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-400"
          >
 <Loader2 class="w-7 h-7 animate-spin text-[#2C9BFF]" />
 <span class="text-xs">Wczytywanie telemetrii...</span>
          </div>
          <div
            v-else-if="chartError || !processedFullChart"
 class="absolute inset-0 flex flex-col items-center justify-center text-center px-6 text-xs text-slate-400"
          >
 <Gauge class="w-8 h-8 mb-2 opacity-40" />
            <span>{{ chartError === 'not_enough_data' ? 'Za mało danych historycznych (minimum 30 minut pracy).' : (chartError || 'Brak danych wydajności.') }}</span>
          </div>
 <canvas ref="canvasRef" class="block pointer-events-none" />
 <svg ref="svgRef" class="absolute inset-0 w-full h-full z-10" />
        </div>
      </div>

      <!-- Right: Drop Causes & Thread Histogram -->
 <div class="2xl:col-span-4 flex flex-col gap-5">
        <!-- Thread Tick Histogram -->
 <div class="bg-[#161c2e] rounded-xl overflow-hidden flex flex-col flex-1">
 <div class="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.05]">
 <h2 class="text-sm font-semibold text-white">
              Rozkład ticków ({{ state.dashPerfCursor.value?.threadName || selectedThread }})
            </h2>
 <span class="text-xs font-mono text-[#2C9BFF]">
              {{ state.dashPerfCursor.value ? 'Snapshot' : 'Ostatnia minuta' }}
            </span>
          </div>

 <div class="p-4 space-y-2 flex-1">
 <div v-if="!threadHistogramBars.length" class="py-10 text-center text-xs text-slate-500">
              Oczekiwanie na histogram serwera...
            </div>
            <div
              v-for="bar in threadHistogramBars"
              :key="bar.label"
 class="grid grid-cols-[62px_1fr_42px] items-center gap-2.5 text-xs"
            >
 <span class="font-mono text-right text-slate-400">{{ bar.label }}</span>
 <div class="h-2.5 rounded-full bg-[#1e263d] overflow-hidden">
                <div
 class="h-full rounded-full transition-all duration-150"
                  :style="{ width: `${bar.pct}%`, backgroundColor: bar.color }"
                />
              </div>
 <span class="font-mono font-semibold text-right text-white tabular-nums">
                {{ bar.pct.toFixed(0) }}%
              </span>
            </div>
          </div>
        </div>

        <!-- Player Drop Causes (6h) -->
 <div class="bg-[#161c2e] rounded-xl overflow-hidden flex flex-col">
 <div class="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.05]">
 <h2 class="text-sm font-semibold text-white">Przyczyny rozłączeń (6h)</h2>
 <span class="text-xs font-mono font-semibold text-pink-400">Suma: {{ playerDropsSummary.total }}</span>
          </div>

 <div class="p-4 space-y-3">
 <div v-if="!playerDropsSummary.items.length" class="py-6 text-center text-xs text-slate-500">
              Brak rozłączeń w ciągu ostatnich 6 godzin.
            </div>
            <div
              v-for="item in playerDropsSummary.items"
              :key="item.id"
 class="space-y-1 cursor-pointer"
 :class="activeDropId && activeDropId !== item.id ? 'opacity-45':''"
              @click="activeDropId = activeDropId === item.id ? null : item.id"
            >
 <div class="flex items-center justify-between text-xs">
 <div class="flex items-center gap-2">
 <span class="w-2.5 h-2.5 rounded-full inline-block" :style="{ backgroundColor: item.color }" />
 <span class="font-medium text-white">{{ item.label }}</span>
                </div>
 <div class="font-mono tabular-nums text-slate-400">
 <strong class="text-white">{{ item.count }}</strong> ({{ item.pct }}%)
                </div>
              </div>
 <div class="h-1.5 rounded-full bg-[#1e263d] overflow-hidden">
 <div class="h-full rounded-full" :style="{ width: `${item.pct}%`, backgroundColor: item.color }" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
