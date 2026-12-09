import { ref, computed } from 'vue';
import type {
  BlAdminEvidenceItem,
  BlAdminPlayerTelemetry,
  BlAdminReport,
  BlAdminWatchlistEntry,
  BlAdminWorldState,
} from '@shared/blAdminTypes';
import { ApiTimeout, useBackendApi } from './useApi';
import { usePanelState } from './usePanelState';

const watchlist = ref<BlAdminWatchlistEntry[]>([]);
const reports = ref<BlAdminReport[]>([]);
const onlineTelemetry = ref<BlAdminPlayerTelemetry[]>([]);
const evidence = ref<BlAdminEvidenceItem[]>([]);
const worldState = ref<BlAdminWorldState | null>(null);
const jobsCatalog = ref<{ index: string; label: string; type: string; grades: { id: number; label: string; salary: number }[] }[]>([]);
const registeredItems = ref<{ name: string; label: string; weight: number; stackable: boolean; icon?: string }[]>([]);

const isOverviewLoading = ref(false);
const bridgeError = ref('');

// Live WebRTC Monitor State
const liveModalOpen = ref(false);
const liveTargetId = ref<number | null>(null);
const liveTargetName = ref('');
const liveSessionId = ref<string | null>(null);
const liveStatus = ref<'idle' | 'requesting' | 'connecting' | 'connected' | 'ended' | 'error'>('idle');
const liveConnectionType = ref('Oczekiwanie...');
const liveError = ref('');
const liveStats = ref<{ fps: number; bitrateKbps: number; width: number; height: number }>({
  fps: 0,
  bitrateKbps: 0,
  width: 0,
  height: 0,
});
const liveMediaStream = ref<MediaStream | null>(null);
const liveTelemetry = ref<BlAdminPlayerTelemetry | null>(null);

// Local Browser MediaRecorder State
const isRecordingLocal = ref(false);
const localRecordingSeconds = ref(0);

let pc: RTCPeerConnection | null = null;
let statsTimer: ReturnType<typeof setInterval> | null = null;
let telemetryTimer: ReturnType<typeof setInterval> | null = null;
let localRecorder: MediaRecorder | null = null;
let localRecordInterval: ReturnType<typeof setInterval> | null = null;
let recordedChunks: Blob[] = [];
let prevBytesReceived = 0;
let prevBytesTs = 0;

export function useBlAdmin() {
  const state = usePanelState();
  const { callApi } = useBackendApi();

  const watchedDiscordSet = computed(() => {
    const set = new Set<string>();
    for (const entry of watchlist.value) {
      if (entry.discordId) set.add(entry.discordId);
    }
    return set;
  });

  const watchedServerIds = computed(() => {
    const map = new Map<number, BlAdminWatchlistEntry>();
    for (const entry of watchlist.value) {
      if (entry.online && entry.serverId) {
        map.set(entry.serverId, entry);
      }
    }
    return map;
  });

  async function fetchOverview() {
    isOverviewLoading.value = true;
    bridgeError.value = '';
    const resp = await callApi<any>({
      method: 'GET',
      path: '/blAdmin/overview',
      timeout: ApiTimeout.LONG,
    });
    isOverviewLoading.value = false;

    if (!resp || resp.ok === false) {
      bridgeError.value = resp?.error || resp?.message || 'Brak odpowiedzi z mostka bl-admin.';
      return false;
    }

    watchlist.value = Array.isArray(resp.watchlist) ? resp.watchlist : [];
    reports.value = Array.isArray(resp.reports) ? resp.reports : [];
    onlineTelemetry.value = Array.isArray(resp.onlineTelemetry) ? resp.onlineTelemetry : [];
    if (Array.isArray(resp.evidence)) evidence.value = resp.evidence;
    if (resp.worldState) worldState.value = resp.worldState;
    if (Array.isArray(resp.jobs)) jobsCatalog.value = resp.jobs;
    if (Array.isArray(resp.registeredItems)) registeredItems.value = resp.registeredItems;
    return true;
  }

  async function ensureCatalogs() {
    if (jobsCatalog.value.length > 0 && registeredItems.value.length > 0) return;
    const resp = await callApi<any>({
      method: 'GET',
      path: '/blAdmin/catalogs',
      timeout: ApiTimeout.MEDIUM,
    });
    if (resp?.ok) {
      if (Array.isArray(resp.jobs)) jobsCatalog.value = resp.jobs;
      if (Array.isArray(resp.registeredItems)) registeredItems.value = resp.registeredItems;
    }
  }

  async function fetchWatchlist() {
    const resp = await callApi<any>({
      method: 'GET',
      path: '/blAdmin/watchlist',
    });
    if (resp?.ok && Array.isArray(resp.list)) {
      watchlist.value = resp.list;
    }
  }

  async function setWatchlist(params: { serverId?: number; discordId?: string; enabled: boolean; reason?: string }) {
    const resp = await callApi<any>({
      method: 'POST',
      path: '/blAdmin/watchlist/set',
      data: params,
      toastLoadingMessage: params.enabled ? 'Dodawanie do obserwacji...' : 'Usuwanie z obserwacji...',
      toastSuccessMessage: params.enabled ? 'Oznaczono do obserwacji.' : 'Usunięto z obserwacji.',
    });
    if (resp?.ok && Array.isArray(resp.list)) {
      watchlist.value = resp.list;
    }
    return resp;
  }

  async function fetchTelemetry(targetId: number) {
    const resp = await callApi<any>({
      method: 'GET',
      path: '/blAdmin/telemetry',
      queryParams: { targetId },
    });
    return resp?.ok ? (resp.telemetry as BlAdminPlayerTelemetry) : null;
  }

  async function captureScreenshot(targetId: number, quality = 0.75) {
    const resp = await callApi<any>({
      method: 'POST',
      path: '/blAdmin/surveillance/screenshot',
      data: { targetId, quality },
      timeout: ApiTimeout.LONG,
      toastLoadingMessage: `Wykonywanie zrzutu ekranu #${targetId}...`,
      toastSuccessMessage: 'Zrzut ekranu zapisany na R2 i w galerii.',
    });
    if (resp?.ok && resp.url) {
      if (!evidence.value.some((e) => e.url === resp.url)) {
        evidence.value.unshift({
          id: `${Date.now()}`,
          kind: 'screenshot',
          url: resp.url,
          targetId,
          targetName: resp.targetName || `#${targetId}`,
          discordId: resp.discordId,
          capturedBy: state.authData.value?.name || 'Admin',
          capturedAt: resp.capturedAt || Date.now(),
        });
      }
    }
    return resp;
  }

  async function captureVideo(targetId: number, duration = 10) {
    const resp = await callApi<any>({
      method: 'POST',
      path: '/blAdmin/surveillance/video',
      data: { targetId, duration },
      timeout: (duration + 25) * 1000,
      toastLoadingMessage: `Nagrywanie ${duration}s klipu z ekranu #${targetId}...`,
      toastSuccessMessage: 'Nagranie wideo zapisane na R2 i w galerii.',
    });
    if (resp?.ok && resp.url) {
      if (!evidence.value.some((e) => e.url === resp.url)) {
        evidence.value.unshift({
          id: `${Date.now()}`,
          kind: 'video',
          url: resp.url,
          targetId,
          targetName: resp.targetName || `#${targetId}`,
          discordId: resp.discordId,
          capturedBy: state.authData.value?.name || 'Admin',
          capturedAt: resp.capturedAt || Date.now(),
          duration,
        });
      }
    }
    return resp;
  }

  async function runAction(action: string, data: Record<string, any> = {}, customToast?: string) {
    const resp = await callApi<any>({
      method: 'POST',
      path: '/blAdmin/action',
      data: { action, ...data },
      toastLoadingMessage: customToast || `Wykonywanie: ${action}...`,
    });
    if (resp?.ok) {
      state.addToast({ type: 'success', message: resp.message || `Wykonano akcję ${action}.` });
    } else {
      state.addToast({ type: 'error', message: resp?.error || resp?.message || `Błąd akcji ${action}.` });
    }
    return resp;
  }

  async function claimReport(reportId: number) {
    const resp = await callApi<any>({
      method: 'POST',
      path: '/blAdmin/reports/action',
      data: { action: 'claim', reportId },
      toastSuccessMessage: `Przejęto zgłoszenie #${reportId}.`,
    });
    if (Array.isArray(resp?.reports)) reports.value = resp.reports;
    return resp;
  }

  async function resolveReport(reportId: number) {
    const resp = await callApi<any>({
      method: 'POST',
      path: '/blAdmin/reports/action',
      data: { action: 'resolve', reportId },
      toastSuccessMessage: `Zamknięto zgłoszenie #${reportId}.`,
    });
    if (Array.isArray(resp?.reports)) reports.value = resp.reports;
    return resp;
  }

  function cleanupPeer() {
    stopLocalRecording(false);
    if (statsTimer) {
      clearInterval(statsTimer);
      statsTimer = null;
    }
    if (telemetryTimer) {
      clearInterval(telemetryTimer);
      telemetryTimer = null;
    }
    if (pc) {
      try {
        pc.close();
      } catch {}
      pc = null;
    }
    liveMediaStream.value = null;
    prevBytesReceived = 0;
    prevBytesTs = 0;
  }

  async function startLiveStream(targetId: number, targetName = '', openModal = true) {
    await stopLiveStream(false);

    const sid = `txweb:${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    if (openModal) {
      liveModalOpen.value = true;
    }
    liveTargetId.value = targetId;
    liveTargetName.value = targetName || `#${targetId}`;
    liveSessionId.value = sid;
    liveStatus.value = 'requesting';
    liveConnectionType.value = 'Inicjowanie WebRTC...';
    liveError.value = '';
    liveStats.value = { fps: 0, bitrateKbps: 0, width: 0, height: 0 };

    // Immediately pull live telemetry
    fetchTelemetry(targetId).then((t) => {
      if (t && liveTargetId.value === targetId) liveTelemetry.value = t;
    });
    telemetryTimer = setInterval(async () => {
      if (!liveModalOpen.value || liveTargetId.value !== targetId) return;
      const t = await fetchTelemetry(targetId);
      if (t && liveTargetId.value === targetId) liveTelemetry.value = t;
    }, 2500);

    const resp = await callApi<any>({
      method: 'POST',
      path: '/blAdmin/surveillance/live/start',
      data: { targetId, sessionId: sid },
      timeout: ApiTimeout.MEDIUM,
    });

    if (!resp || resp.ok === false) {
      liveStatus.value = 'error';
      liveError.value = resp?.error || resp?.message || 'Nie udało się uruchomić transmisji Live.';
      return false;
    }

    liveStatus.value = 'connecting';
    liveConnectionType.value = 'Oczekiwanie na ofertę SDP...';
    return true;
  }

  async function stopLiveStream(closeModal = true) {
    const sid = liveSessionId.value;
    const tid = liveTargetId.value;
    cleanupPeer();
    liveSessionId.value = null;
    liveStatus.value = 'idle';
    if (closeModal) {
      liveModalOpen.value = false;
      liveTargetId.value = null;
      liveTelemetry.value = null;
    }
    if (sid && tid) {
      await callApi({
        method: 'POST',
        path: '/blAdmin/surveillance/live/signal',
        data: { signalType: 'stopStream', sessionId: sid, targetId: tid },
      });
    }
  }

  async function handleLiveOffer(payload: { sessionId: string; targetId: number; sdp: RTCSessionDescriptionInit; iceServers?: RTCIceServer[] }) {
    if (!liveSessionId.value || payload.sessionId !== liveSessionId.value) return;

    cleanupPeer();
    liveStatus.value = 'connecting';
    liveConnectionType.value = 'Negocjacja ICE/SDP...';

    const iceServers =
      Array.isArray(payload.iceServers) && payload.iceServers.length > 0
        ? payload.iceServers
        : [{ urls: 'stun:stun.l.google.com:19302' }];

    pc = new RTCPeerConnection({ iceServers });

    pc.onicecandidate = (e) => {
      if (e.candidate && liveSessionId.value && liveTargetId.value) {
        callApi({
          method: 'POST',
          path: '/blAdmin/surveillance/live/signal',
          data: {
            signalType: 'iceCandidate',
            sessionId: liveSessionId.value,
            targetId: liveTargetId.value,
            payload: e.candidate,
          },
        });
      }
    };

    pc.ontrack = (e) => {
      if (e.streams && e.streams[0]) {
        liveMediaStream.value = e.streams[0];
        liveStatus.value = 'connected';
      }
    };

    pc.onconnectionstatechange = () => {
      if (!pc) return;
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        liveConnectionType.value = 'Rozłączono';
      }
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await callApi({
        method: 'POST',
        path: '/blAdmin/surveillance/live/signal',
        data: {
          signalType: 'answer',
          sessionId: liveSessionId.value,
          targetId: payload.targetId,
          payload: answer,
        },
      });

      statsTimer = setInterval(async () => {
        if (!pc) return;
        try {
          const stats = await pc.getStats();
          let isRelay = false;
          let isConnected = false;
          let fps = 0;
          let width = 0;
          let height = 0;
          let bytesReceived = 0;

          stats.forEach((report: any) => {
            if (report.type === 'candidate-pair' && report.state === 'succeeded') {
              isConnected = true;
              const local = stats.get(report.localCandidateId) as any;
              const remote = stats.get(report.remoteCandidateId) as any;
              if (local?.candidateType === 'relay' || remote?.candidateType === 'relay') {
                isRelay = true;
              }
            }
            if (report.type === 'inbound-rtp' && report.kind === 'video') {
              fps = Math.round(report.framesPerSecond || 0);
              width = report.frameWidth || 0;
              height = report.frameHeight || 0;
              bytesReceived = report.bytesReceived || 0;
            }
          });

          const now = Date.now();
          let bitrateKbps = liveStats.value.bitrateKbps;
          if (prevBytesTs > 0 && bytesReceived >= prevBytesReceived) {
            const dt = (now - prevBytesTs) / 1000;
            if (dt > 0.2) {
              bitrateKbps = Math.round(((bytesReceived - prevBytesReceived) * 8) / dt / 1000);
            }
          }
          prevBytesReceived = bytesReceived;
          prevBytesTs = now;

          if (isConnected) {
            liveStatus.value = 'connected';
            liveConnectionType.value = isRelay ? 'TURN Relay' : 'P2P Direct';
          }
          liveStats.value = { fps, bitrateKbps, width, height };
        } catch {}
      }, 2000);
    } catch (err: any) {
      liveStatus.value = 'error';
      liveError.value = err?.message || 'Błąd połączenia WebRTC.';
    }
  }

  async function handleLiveIce(payload: { sessionId: string; fromId: number; candidate: RTCIceCandidateInit }) {
    if (!pc || !liveSessionId.value || payload.sessionId !== liveSessionId.value) return;
    try {
      await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
    } catch {}
  }

  function startLocalRecording() {
    if (!liveMediaStream.value || isRecordingLocal.value) return false;
    try {
      recordedChunks = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      localRecorder = new MediaRecorder(liveMediaStream.value, { mimeType });
      localRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
      };
      localRecorder.onstop = () => {
        if (recordedChunks.length > 0) {
          const blob = new Blob(recordedChunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const safeName = (liveTargetName.value || 'player').replace(/[^a-zA-Z0-9_-]/g, '_');
          a.download = `BetterLife_Live_${safeName}_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          state.addToast({ type: 'success', message: 'Zapisano nagranie WebM na dysk.' });
        }
        recordedChunks = [];
      };
      localRecorder.start(500);
      isRecordingLocal.value = true;
      localRecordingSeconds.value = 0;
      localRecordInterval = setInterval(() => {
        localRecordingSeconds.value += 1;
      }, 1000);
      return true;
    } catch (err: any) {
      state.addToast({ type: 'error', message: err?.message || 'Przeglądarka nie wspiera nagrywania tego strumienia.' });
      return false;
    }
  }

  function stopLocalRecording(download = true) {
    if (localRecordInterval) {
      clearInterval(localRecordInterval);
      localRecordInterval = null;
    }
    if (localRecorder && localRecorder.state !== 'inactive') {
      if (!download) {
        localRecorder.onstop = null;
      }
      try {
        localRecorder.stop();
      } catch {}
    }
    localRecorder = null;
    isRecordingLocal.value = false;
    localRecordingSeconds.value = 0;
  }

  function handleSocketEvent(msg: { event: string; data: any }) {
    if (!msg || typeof msg.event !== 'string') return;
    if (msg.event === 'liveOffer') {
      handleLiveOffer(msg.data);
    } else if (msg.event === 'liveIceCandidate') {
      handleLiveIce(msg.data);
    } else if (msg.event === 'liveEnded') {
      if (msg.data?.sessionId === liveSessionId.value) {
        cleanupPeer();
        liveStatus.value = 'ended';
        liveConnectionType.value = 'Gracz rozłączył się';
      }
    } else if (msg.event === 'watchlistUpdated') {
      fetchWatchlist();
    } else if (msg.event === 'reportsUpdated') {
      if (Array.isArray(msg.data?.reports)) {
        reports.value = msg.data.reports;
      }
    } else if (msg.event === 'evidenceAdded' && msg.data?.url) {
      if (!evidence.value.some((e) => e.id === msg.data.id || e.url === msg.data.url)) {
        evidence.value.unshift(msg.data);
      }
    }
  }

  return {
    watchlist,
    reports,
    onlineTelemetry,
    evidence,
    worldState,
    jobsCatalog,
    registeredItems,
    isOverviewLoading,
    bridgeError,
    watchedDiscordSet,
    watchedServerIds,
    liveModalOpen,
    liveTargetId,
    liveTargetName,
    liveSessionId,
    liveStatus,
    liveConnectionType,
    liveError,
    liveStats,
    liveMediaStream,
    liveTelemetry,
    isRecordingLocal,
    localRecordingSeconds,
    fetchOverview,
    ensureCatalogs,
    fetchWatchlist,
    setWatchlist,
    fetchTelemetry,
    captureScreenshot,
    captureVideo,
    runAction,
    claimReport,
    resolveReport,
    startLiveStream,
    stopLiveStream,
    startLocalRecording,
    stopLocalRecording,
    handleSocketEvent,
  };
}
