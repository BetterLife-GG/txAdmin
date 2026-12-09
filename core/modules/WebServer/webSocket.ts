const modulename = 'WebSocket';
import { Server as SocketIO } from 'socket.io';
import consoleFactory from '@lib/console';
import { createStatusRoom } from './wsRooms/status';
import { createDashboardRoom } from './wsRooms/dashboard';
import { createPlayerlistRoom } from './wsRooms/playerlist';
import { createLiveconsoleRoom } from './wsRooms/liveconsole';
import { createServerlogRoom } from './wsRooms/serverlog';
import { createBlAdminRoom } from './wsRooms/bladmin';
import { AuthedAdminType, checkRequestAuth } from './authLogic';
import { SocketWithSession } from './ctxTypes';
import { isIpAddressLocal } from '@lib/host/isIpAddressLocal';
import { txEnv } from '@core/globalData';
import { getActiveServerOrNull, runWithServer, txGlobal } from '@core/multiServer/context';

const console = consoleFactory(modulename);

export type RoomCommandHandlerType = {
    permission: string | true;
    handler: (admin: AuthedAdminType, ...args: any) => any;
};

export type RoomType = {
    permission: string | true;
    eventName: string;
    cumulativeBuffer: boolean;
    outBuffer: any;
    commands?: Record<string, RoomCommandHandlerType>;
    initialData: () => any;
};

const VALID_ROOMS = ['status', 'dashboard', 'liveconsole', 'serverlog', 'playerlist', 'bladmin'] as const;
type RoomNames = typeof VALID_ROOMS[number];
type ServerRoomsMap = Record<RoomNames, RoomType>;

const getIP = (socket: SocketWithSession) => {
    return socket?.request?.socket?.remoteAddress ?? 'unknown';
};
const terminateSession = (socket: SocketWithSession, reason: string, shouldLog = true) => {
    try {
        socket.emit('logout', reason);
        socket.disconnect();
        if (shouldLog) {
            console.verbose.warn('SocketIO', 'dropping new connection:', reason);
        }
    } catch {}
};
const forceUiReload = (socket: SocketWithSession) => {
    try {
        socket.emit('refreshToUpdate');
        socket.disconnect();
    } catch {}
};
const sendShutdown = (socket: SocketWithSession) => {
    try {
        socket.emit('txAdminShuttingDown');
        socket.disconnect();
    } catch {}
};

const createRoomsForServer = (): ServerRoomsMap => ({
    status: createStatusRoom(),
    dashboard: createDashboardRoom(),
    playerlist: createPlayerlistRoom(),
    liveconsole: createLiveconsoleRoom(),
    serverlog: createServerlogRoom(),
    bladmin: createBlAdminRoom(),
});

const toSocketRoomKey = (roomName: RoomNames, serverSlug: string) => `${roomName}#${serverSlug}`;

export default class WebSocket {
    readonly #io: SocketIO;
    readonly #serverRooms = new Map<string, ServerRoomsMap>();
    #eventBuffer: { name: string; data: any }[] = [];
    private flushInterval: NodeJS.Timeout;

    constructor(io: SocketIO) {
        this.#io = io;
        this.flushInterval = setInterval(this.flushBuffers.bind(this), 250);
    }

    private getOrCreateServerRooms(serverSlug: string): ServerRoomsMap {
        let rooms = this.#serverRooms.get(serverSlug);
        if (!rooms) {
            rooms = createRoomsForServer();
            this.#serverRooms.set(serverSlug, rooms);
        }
        return rooms;
    }

    public removeServerRooms(serverSlug: string) {
        this.#serverRooms.delete(serverSlug);
    }

    public async handleShutdown() {
        clearInterval(this.flushInterval);
        const sockets = await this.#io.fetchSockets();
        for (const socket of sockets) {
            //@ts-ignore
            sendShutdown(socket);
        }
    }

    /**
     * Refreshes auth & room access for all connected admins
     */
    async reCheckAdminAuths() {
        const sockets = await this.#io.fetchSockets();
        console.verbose.warn(`SocketIO`, `AdminStore changed, refreshing auth for ${sockets.length} sockets.`);
        for (const socket of sockets) {
            const reqIp = getIP(socket as any);
            const authResult = checkRequestAuth(
                socket.handshake.headers,
                reqIp,
                isIpAddressLocal(reqIp),
                //@ts-ignore
                socket.sessTools,
            );
            if (!authResult.success) {
                terminateSession(socket as any, 'session invalidated by websocket.reCheckAdminAuths()', true);
                continue;
            }

            const { admin: authedAdmin } = authResult;
            const serverSlug = (socket.data?.serverSlug as string) || txGlobal.serverManager.getDefaultSlug();
            if (!authedAdmin.hasServerAccess(serverSlug)) {
                terminateSession(socket as any, 'server access revoked', true);
                continue;
            }

            socket.data.admin = authedAdmin;
            socket.emit('updateAuthData', authedAdmin.getAuthData(serverSlug));
            socket.emit('serverList', txGlobal.serverManager.getServerSummaries(authedAdmin));

            const serverRooms = this.getOrCreateServerRooms(serverSlug);
            for (const roomKey of socket.rooms) {
                if (roomKey === socket.id) continue;
                const [roomName] = roomKey.split('#', 2);
                const roomData = serverRooms[roomName as RoomNames];
                if (!roomData) {
                    socket.leave(roomKey);
                    continue;
                }
                if (roomData.permission !== true && !authedAdmin.hasPermission(roomData.permission, serverSlug)) {
                    socket.leave(roomKey);
                }
            }
        }
    }

    /**
     * Pushes serverList event to each authenticated socket filtered by their access
     */
    async pushServerListUpdate() {
        if (!txGlobal.serverManager) return;
        try {
            const sockets = await this.#io.fetchSockets();
            for (const socket of sockets) {
                const admin = socket.data?.admin as AuthedAdminType | undefined;
                if (admin) {
                    socket.emit('serverList', txGlobal.serverManager.getServerSummaries(admin));
                }
            }
        } catch {}
    }

    /**
     * Handles incoming connection requests
     */
    handleConnection(socket: SocketWithSession) {
        if (socket.handshake.query.uiVersion && socket.handshake.query.uiVersion !== txEnv.txaVersion) {
            return forceUiReload(socket);
        }

        try {
            const reqIp = getIP(socket);
            const authResult = checkRequestAuth(
                socket.handshake.headers,
                reqIp,
                isIpAddressLocal(reqIp),
                socket.sessTools,
            );
            if (!authResult.success) {
                return terminateSession(socket, 'invalid session', false);
            }
            const { admin: authedAdmin } = authResult;

            // Resolve requested server slug (or token for NUI, or first accessible server)
            let targetServer = undefined;
            const nuiToken = socket.handshake.headers['x-txadmin-token'];
            if (typeof nuiToken === 'string') {
                targetServer = txGlobal.serverManager.getByToken(nuiToken);
                if (!targetServer) {
                    return terminateSession(socket, 'invalid NUI token', true);
                }
            }
            if (!targetServer && typeof socket.handshake.query.server === 'string' && socket.handshake.query.server.trim()) {
                const requestedSlug = socket.handshake.query.server.trim().toLowerCase();
                targetServer = txGlobal.serverManager.getBySlug(requestedSlug);
                if (!targetServer) {
                    return terminateSession(socket, `unknown server '${requestedSlug}'`, true);
                }
            }
            if (!targetServer) {
                const accessible = txGlobal.serverManager.getServerSummaries(authedAdmin);
                if (accessible.length > 0) {
                    targetServer = txGlobal.serverManager.getBySlug(accessible[0].slug);
                }
            }
            if (!targetServer) {
                return terminateSession(socket, 'no accessible server found', true);
            }
            if (!authedAdmin.hasServerAccess(targetServer.slug)) {
                return terminateSession(socket, `unauthorized server '${targetServer.slug}'`, true);
            }

            if (typeof socket.handshake.query.rooms !== 'string') {
                return terminateSession(socket, 'no query.rooms');
            }

            const requestedRooms = socket.handshake.query.rooms
                .split(',')
                .filter((v, i, arr) => arr.indexOf(v) === i)
                .filter((r) => VALID_ROOMS.includes(r as any)) as RoomNames[];
            if (!requestedRooms.length) {
                return terminateSession(socket, 'no valid room requested');
            }

            socket.data.admin = authedAdmin;
            socket.data.serverSlug = targetServer.slug;

            this.flushBuffers();

            const serverRooms = this.getOrCreateServerRooms(targetServer.slug);
            const boundServer = targetServer;

            boundServer.runInContext(() => {
                // Push updated server list and server-scoped auth data on connect
                if (typeof nuiToken !== 'string') {
                    socket.emit('updateAuthData', authedAdmin.getAuthData(boundServer.slug));
                }
                socket.emit('serverList', txGlobal.serverManager.getServerSummaries(authedAdmin));

                for (const requestedRoomName of requestedRooms) {
                    const room = serverRooms[requestedRoomName];
                    if (room.permission !== true && !authedAdmin.hasPermission(room.permission, boundServer.slug)) {
                        continue;
                    }

                    const roomKey = toSocketRoomKey(requestedRoomName, boundServer.slug);

                    for (const [commandName, commandData] of Object.entries(room.commands ?? [])) {
                        if (commandData.permission === true || authedAdmin.hasPermission(commandData.permission, boundServer.slug)) {
                            socket.on(commandName, (...args) => {
                                if (socket.rooms.has(roomKey)) {
                                    boundServer.runInContext(() => {
                                        commandData.handler(authedAdmin, ...args);
                                    });
                                } else {
                                    console.verbose.debug('SocketIO', `Command '${roomKey}#${commandName}' ignored (not in room).`);
                                }
                            });
                        }
                    }

                    socket.join(roomKey);
                    socket.emit(room.eventName, room.initialData());
                }
            });

            socket.on('disconnect', () => {});
            socket.on('error', (error) => {
                console.verbose.debug('SocketIO', `Socket error with message: ${error.message}`);
            });
        } catch (error) {
            console.error('SocketIO', `Error handling new connection: ${(error as Error).message}`);
            socket.disconnect();
        }
    }

    /**
     * Adds data to a room buffer for the active server context
     */
    buffer<T>(roomName: RoomNames, data: T, serverSlug?: string) {
        const targetSlug = serverSlug ?? getActiveServerOrNull()?.slug;
        if (!targetSlug) return;
        const rooms = this.getOrCreateServerRooms(targetSlug);
        const room = rooms[roomName];
        if (!room) throw new Error('Room not found');

        if (room.cumulativeBuffer) {
            if (Array.isArray(room.outBuffer)) {
                room.outBuffer.push(data);
            } else if (typeof room.outBuffer === 'string') {
                room.outBuffer += data;
            } else {
                throw new Error(`cumulative buffers can only be arrays or strings`);
            }
        } else {
            room.outBuffer = data;
        }
    }

    /**
     * Flushes the data buffers per server
     */
    flushBuffers() {
        for (const [serverSlug, rooms] of this.#serverRooms.entries()) {
            for (const [roomName, room] of Object.entries(rooms) as [RoomNames, RoomType][]) {
                const roomKey = toSocketRoomKey(roomName, serverSlug);
                if (room.cumulativeBuffer && room.outBuffer.length) {
                    this.#io.to(roomKey).emit(room.eventName, room.outBuffer);
                    if (Array.isArray(room.outBuffer)) {
                        room.outBuffer = [];
                    } else if (typeof room.outBuffer === 'string') {
                        room.outBuffer = '';
                    } else {
                        throw new Error(`cumulative buffers can only be arrays or strings`);
                    }
                } else if (!room.cumulativeBuffer && room.outBuffer !== null) {
                    this.#io.to(roomKey).emit(room.eventName, room.outBuffer);
                    room.outBuffer = null;
                }
            }
        }

        for (const event of this.#eventBuffer) {
            this.#io.emit(event.name, event.data);
        }
        this.#eventBuffer = [];
    }

    /**
     * Pushes initial data again for everyone in a server's room
     */
    pushRefresh(roomName: RoomNames, serverSlug?: string) {
        if (!VALID_ROOMS.includes(roomName)) throw new Error(`Invalid room '${roomName}'.`);
        const activeSrv = serverSlug
            ? txGlobal.serverManager?.getBySlug(serverSlug)
            : getActiveServerOrNull();
        if (!activeSrv) return;

        const rooms = this.getOrCreateServerRooms(activeSrv.slug);
        const room = rooms[roomName];
        if (room.cumulativeBuffer) throw new Error(`The room '${roomName}' has a cumulative buffer.`);

        setImmediate(() => {
            activeSrv.runInContext(() => {
                room.outBuffer = room.initialData();
            });
        });
    }

    /**
     * Broadcasts a standalone event to all connected clients
     */
    pushEvent<T>(name: string, data: T) {
        this.#eventBuffer.push({ name, data });
    }

    /**
     * Immediately emits an event to all sockets joined to a specific server room
     */
    emitServerRoomEvent(roomName: RoomNames, eventName: string, data: any, serverSlug?: string) {
        const targetSlug = serverSlug ?? getActiveServerOrNull()?.slug;
        if (!targetSlug) return;
        this.#io.to(toSocketRoomKey(roomName, targetSlug)).emit(eventName, data);
    }
}
