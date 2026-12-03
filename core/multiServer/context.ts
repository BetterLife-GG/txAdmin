import { AsyncLocalStorage } from 'node:async_hooks';
import type AdminStore from '@modules/AdminStore';
import type WebServer from '@modules/WebServer';
import type UpdateChecker from '@modules/UpdateChecker';
import type Database from '@modules/Database';
import type GlobalConfigStore from './globalConfig';
import type ServerManager from './ServerManager';
import type ServerInstance from './ServerInstance';

export const serverContextStorage = new AsyncLocalStorage<ServerInstance>();

export interface GlobalManagerInterface {
    isShuttingDown: boolean;
    gracefulShutdown: (signal: NodeJS.Signals) => Promise<void>;
    addShutdownHandler: (handler: () => void) => void;
}

export type TxGlobalRegistry = {
    adminStore: AdminStore;
    webServer: WebServer;
    updateChecker: UpdateChecker;
    sharedDatabase: Database | null;
    globalConfig: GlobalConfigStore;
    serverManager: ServerManager;
    globalManager: GlobalManagerInterface;
};

export const txGlobal = {} as TxGlobalRegistry;

const GLOBAL_CORE_KEYS = new Set<string>(['adminStore', 'webServer', 'updateChecker']);
const GLOBAL_MANAGER_KEYS = new Set<string>(['isShuttingDown', 'gracefulShutdown', 'addShutdownHandler']);

/**
 * Returns the active ServerInstance from AsyncLocalStorage, falling back to default server.
 */
export function getActiveServer(): ServerInstance {
    const fromAls = serverContextStorage.getStore();
    if (fromAls) return fromAls;
    const defaultSrv = txGlobal.serverManager?.getDefaultServer();
    if (!defaultSrv) {
        throw new Error('No active or default server available in txServerManager.');
    }
    return defaultSrv;
}

/**
 * Returns the active ServerInstance if inside a server context or if a default exists, otherwise null.
 */
export function getActiveServerOrNull(): ServerInstance | null {
    return serverContextStorage.getStore() ?? txGlobal.serverManager?.getDefaultServer() ?? null;
}

/**
 * Runs a function inside the given server's AsyncLocalStorage context.
 */
export function runWithServer<T>(server: ServerInstance, fn: () => T): T {
    return serverContextStorage.run(server, fn);
}

/**
 * Installs global context-aware Proxies for txCore, txConfig, and txManager.
 */
export function installGlobalProxies() {
    const coreProxy = new Proxy({} as any, {
        get(_target, prop) {
            if (typeof prop === 'symbol') return undefined;
            if (GLOBAL_CORE_KEYS.has(prop)) {
                return (txGlobal as any)[prop];
            }
            const srv = getActiveServerOrNull();
            if (!srv) {
                throw new Error(`Accessed txCore.${String(prop)} before any ServerInstance was initialized.`);
            }
            return (srv as any)[prop];
        },
        set(_target, prop, value) {
            if (typeof prop === 'symbol') return false;
            if (GLOBAL_CORE_KEYS.has(prop)) {
                (txGlobal as any)[prop] = value;
                return true;
            }
            const srv = getActiveServer();
            (srv as any)[prop] = value;
            return true;
        },
        has(_target, prop) {
            if (typeof prop === 'symbol') return false;
            if (GLOBAL_CORE_KEYS.has(prop)) return prop in txGlobal;
            const srv = getActiveServerOrNull();
            return srv ? prop in srv : false;
        },
    });

    const configProxy = new Proxy({} as any, {
        get(_target, prop) {
            if (typeof prop === 'symbol') return undefined;
            const srv = getActiveServerOrNull();
            const active = srv?.configStore?.active as any;

            if (prop === 'discordBot') {
                const base = active?.discordBot ?? {};
                const globalOAuth = txGlobal.globalConfig?.data?.discordOAuth;
                return new Proxy(base, {
                    get(t, k) {
                        if (k === 'oauthClientId') {
                            return globalOAuth?.clientId ?? t.oauthClientId ?? null;
                        }
                        if (k === 'oauthClientSecret') {
                            return globalOAuth?.clientSecret ?? t.oauthClientSecret ?? null;
                        }
                        return (t as any)[k];
                    },
                });
            }

            if (prop === 'webServer') {
                const base = active?.webServer ?? {};
                const globalWs = txGlobal.globalConfig?.data?.webServer;
                if (globalWs) {
                    return { ...base, ...globalWs };
                }
                return base;
            }

            if (!active) {
                throw new Error(`Accessed txConfig.${String(prop)} before any ServerInstance config was loaded.`);
            }
            return active[prop];
        },
        ownKeys() {
            const srv = getActiveServerOrNull();
            return srv?.configStore?.active ? Reflect.ownKeys(srv.configStore.active) : [];
        },
        getOwnPropertyDescriptor(_target, prop) {
            const srv = getActiveServerOrNull();
            if (!srv?.configStore?.active) return undefined;
            return Object.getOwnPropertyDescriptor(srv.configStore.active, prop);
        },
    });

    const managerProxy = new Proxy({} as any, {
        get(_target, prop) {
            if (typeof prop === 'symbol') return undefined;
            if (GLOBAL_MANAGER_KEYS.has(prop)) {
                const val = (txGlobal.globalManager as any)?.[prop];
                return typeof val === 'function' ? val.bind(txGlobal.globalManager) : val;
            }
            const srv = getActiveServer();
            const val = (srv.manager as any)[prop];
            return typeof val === 'function' ? val.bind(srv.manager) : val;
        },
        set(_target, prop, value) {
            if (typeof prop === 'symbol') return false;
            if (GLOBAL_MANAGER_KEYS.has(prop)) {
                (txGlobal.globalManager as any)[prop] = value;
                return true;
            }
            const srv = getActiveServer();
            (srv.manager as any)[prop] = value;
            return true;
        },
    });

    (globalThis as any).__txMultiServerInstalled = true;
    (globalThis as any).txCore = coreProxy;
    (globalThis as any).txConfig = configProxy;
    (globalThis as any).txManager = managerProxy;
    (globalThis as any).txGlobal = txGlobal;
}
