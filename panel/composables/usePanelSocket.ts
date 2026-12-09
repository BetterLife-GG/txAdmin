import { io, type Socket } from 'socket.io-client';
import type { GlobalStatusType, PlayerlistEventType } from '@shared/socketioTypes';
import type { ReactAuthDataType } from '@shared/authApiTypes';
import type { ServerSummaryType } from '@shared/multiServerTypes';
import { FxMonitorHealth } from '@shared/enums';
import { getActiveServerSlugSync, usePanelState } from './usePanelState';
import { useBlAdmin } from './useBlAdmin';
import { LogoutReasonHash } from '../utils/navigation';

export function createPanelSocket(rooms: string[] | string): Socket {
  const isWeb = window.txConsts?.isWebInterface ?? true;
  const socketOpts = {
    transports: ['polling'],
    upgrade: false,
    query: {
      rooms,
      uiVersion: window.txConsts?.txaVersion ?? '0.0.0',
      ...(isWeb ? { server: getActiveServerSlugSync() } : {}),
    },
  };

  return isWeb
    ? io({ ...socketOpts, path: '/socket.io' })
    : io('https://monitor', { ...socketOpts, path: '/WebPipe/socket.io' });
}

export function useMainSocketWatcher() {
  const state = usePanelState();
  let socket: Socket | null = null;
  let disconnectTimer: ReturnType<typeof setTimeout> | null = null;

  function updateFaviconAndTitle(status: GlobalStatusType | null) {
    if (typeof document === 'undefined') return;
    const favicon = document.getElementById('favicon') as HTMLLinkElement | null;
    if (!status) {
      if (favicon) favicon.href = './favicon_default.svg';
      return;
    }
    const health = status.server.health;
    if (favicon) {
      if (health === FxMonitorHealth.ONLINE) favicon.href = './favicon_online.svg';
      else if (health === FxMonitorHealth.PARTIAL) favicon.href = './favicon_partial.svg';
      else favicon.href = './favicon_offline.svg';
    }
  }

  function processPlayerlist(events: PlayerlistEventType[]) {
    const fullIdx = events.findIndex((e) => e.type === 'fullPlayerlist');
    const slice = fullIdx > 0 ? events.slice(fullIdx) : events;
    for (const ev of slice) {
      if (ev.type === 'fullPlayerlist') {
        state.playersList.value = ev.playerlist;
        state.serverMutex.value = ev.mutex;
      } else if (ev.type === 'playerJoining') {
        state.playersList.value = [...state.playersList.value, ev];
      } else if (ev.type === 'playerDropped') {
        state.playersList.value = state.playersList.value.filter((p) => p.netid !== ev.netid);
        if (ev.reasonCategory && state.dashPlayerDrop.value) {
          const cloned = state.dashPlayerDrop.value.summaryLast6h.map((x) => [...x] as [string, number]);
          const found = cloned.find((x) => x[0] === ev.reasonCategory);
          if (found) found[1] += 1;
          else cloned.push([ev.reasonCategory, 1]);
          state.dashPlayerDrop.value = { summaryLast6h: cloned };
        }
      }
    }
  }

  function connect() {
    disconnect();
    const isWeb = window.txConsts?.isWebInterface ?? true;
    const rooms = isWeb ? ['status', 'playerlist', 'bladmin'] : ['status', 'bladmin'];
    socket = createPanelSocket(rooms);

    socket.on('connect', () => {
      if (disconnectTimer) {
        clearTimeout(disconnectTimer);
        disconnectTimer = null;
      }
      state.isSocketOffline.value = false;
    });

    socket.on('disconnect', () => {
      disconnectTimer = setTimeout(() => {
        state.isSocketOffline.value = true;
      }, 500);
    });

    socket.on('logout', (reason: string) => {
      state.expireSession('main socketio', reason);
    });
    socket.on('refreshToUpdate', () => {
      state.expireSession('main socketio', 'refreshToUpdate', LogoutReasonHash.UPDATED);
    });
    socket.on('txAdminShuttingDown', () => {
      state.expireSession('main socketio', 'txAdminShuttingDown', LogoutReasonHash.SHUTDOWN);
    });
    socket.on('status', (status: GlobalStatusType) => {
      state.globalStatus.value = status;
      updateFaviconAndTitle(status);
    });
    socket.on('playerlist', (events: PlayerlistEventType[]) => {
      if (!isWeb) return;
      processPlayerlist(events);
    });
    socket.on('updateAuthData', (auth: ReactAuthDataType) => {
      state.authData.value = auth;
    });
    socket.on('serverList', (servers: ServerSummaryType[]) => {
      state.serversList.value = servers;
    });
    socket.on('blAdminEvent', (payload: any) => {
      if (payload) {
        useBlAdmin().handleSocketEvent(payload);
      }
    });
  }

  function disconnect() {
    if (disconnectTimer) {
      clearTimeout(disconnectTimer);
      disconnectTimer = null;
    }
    if (socket) {
      socket.removeAllListeners();
      socket.disconnect();
      socket = null;
    }
    state.globalStatus.value = null;
    updateFaviconAndTitle(null);
  }

  return { connect, disconnect };
}
