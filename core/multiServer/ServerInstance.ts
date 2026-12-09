const modulename = 'ServerInstance';
import path from 'node:path';
import { nanoid } from 'nanoid';
import ConfigStore from '@modules/ConfigStore';
import CacheStore from '@modules/CacheStore';
import Database from '@modules/Database';
import Logger from '@modules/Logger';
import Metrics from '@modules/Metrics';
import Translator from '@modules/Translator';
import FxMonitor from '@modules/FxMonitor';
import FxScheduler from '@modules/FxScheduler';
import FxResources from '@modules/FxResources';
import FxPlayerlist from '@modules/FxPlayerlist';
import FxRunner from '@modules/FxRunner';
import FxBridge from '@modules/FxBridge';
import DiscordBot from '@modules/DiscordBot';
import { Deployer } from '@core/deployer';
import { isNumber, isString } from '@modules/CacheStore';
import { TxConfigState } from '@shared/enums';
import type { GlobalStatusType } from '@shared/socketioTypes';
import type { ServerDbMode, ServerSummaryType } from '@shared/multiServerTypes';
import consoleFactory from '@lib/console';
import { runWithServer, txGlobal } from './context';

const console = consoleFactory(modulename);

export type ServerInstanceInit = {
    slug: string;
    name: string;
    profileName: string;
    profilePath: string;
    dbMode: ServerDbMode;
    customFxsPath?: string;
    luaComToken?: string;
    autoStart?: boolean;
    order: number;
    createdAt: number;
    sharedDatabase: Database | null;
};

export class ServerTxManager {
    public deployer: Deployer | null = null;
    private readonly server: ServerInstance;

    constructor(server: ServerInstance) {
        this.server = server;
    }

    startDeployer(
        recipeText: string | false,
        deploymentID: string,
        targetPath: string,
        isTrustedSource: boolean,
        customMetaData: Record<string, string> = {},
    ) {
        return runWithServer(this.server, () => {
            if (this.deployer) {
                throw new Error('Deployer is already running');
            }
            this.deployer = new Deployer(recipeText, deploymentID, targetPath, isTrustedSource, customMetaData);
        });
    }

    get configState(): TxConfigState {
        if (!this.server.isBooted) {
            return TxConfigState.Unkown;
        } else if (this.deployer) {
            return TxConfigState.Deployer;
        } else if (!this.server.fxRunner.isConfigured) {
            return TxConfigState.Setup;
        } else {
            return TxConfigState.Ready;
        }
    }

    get hostStatus() {
        const srv = this.server;
        const serverPaths = srv.fxRunner.serverPaths;
        const cfxId = srv.cacheStore.getTyped('fxsRuntime:cfxId', isString) ?? null;
        const isGameName = (val: any): val is 'fivem' | 'redm' => val === 'fivem' || val === 'redm';
        return {
            isConfigured: this.configState === TxConfigState.Ready,
            dataPath: serverPaths?.dataPath ?? null,
            cfgPath: serverPaths?.cfgPath ?? null,
            playerCount: srv.fxPlayerlist.onlineCount,
            status: srv.fxMonitor.status.health,
            cfxId,
            gameName: srv.cacheStore.getTyped('fxsRuntime:gameName', isGameName) ?? null,
            joinDeepLink: cfxId ? `fivem://connect/cfx.re/join/${cfxId}` : null,
            joinLink: cfxId ? `https://cfx.re/join/${cfxId}` : null,
            playerSlots: srv.cacheStore.getTyped('fxsRuntime:maxClients', isNumber) ?? null,
            projectName: srv.cacheStore.getTyped('fxsRuntime:projectName', isString) ?? null,
            projectDesc: srv.cacheStore.getTyped('fxsRuntime:projectDesc', isString) ?? null,
        };
    }

    get globalStatus(): GlobalStatusType {
        const srv = this.server;
        const fxMonitorStatus = srv.fxMonitor.status;
        return {
            configState: this.configState,
            discord: srv.discordBot.status,
            runner: {
                isIdle: srv.fxRunner.isIdle,
                isChildAlive: srv.fxRunner.child?.isAlive ?? false,
            },
            server: {
                name: srv.configStore.active.general.serverName,
                uptime: fxMonitorStatus.uptime,
                health: fxMonitorStatus.health,
                healthReason: fxMonitorStatus.healthReason,
                whitelist: srv.configStore.active.whitelist.mode,
            },
            scheduler: srv.fxScheduler.getStatus(),
        };
    }
}

export default class ServerInstance {
    public slug: string;
    public name: string;
    public readonly profileName: string;
    public readonly profilePath: string;
    public dbMode: ServerDbMode;
    public customFxsPath?: string;
    public luaComToken: string;
    public autoStartOverride?: boolean;
    public order: number;
    public readonly createdAt: number;
    public isBooted = false;

    public configStore!: ConfigStore;
    public cacheStore!: CacheStore;
    public database!: Database;
    public logger!: Logger;
    public metrics!: Metrics;
    public translator!: Translator;
    public fxMonitor!: FxMonitor;
    public fxScheduler!: FxScheduler;
    public fxResources!: FxResources;
    public fxPlayerlist!: FxPlayerlist;
    public fxRunner!: FxRunner;
    public fxBridge!: FxBridge;
    public discordBot!: DiscordBot;
    public manager: ServerTxManager;

    private readonly ownsDatabase: boolean;
    private readonly statusInterval: NodeJS.Timeout;

    constructor(init: ServerInstanceInit) {
        this.slug = init.slug;
        this.name = init.name;
        this.profileName = init.profileName;
        this.profilePath = init.profilePath;
        this.dbMode = init.dbMode;
        this.customFxsPath = init.customFxsPath;
        this.luaComToken = init.luaComToken || nanoid();
        this.autoStartOverride = init.autoStart;
        this.order = init.order;
        this.createdAt = init.createdAt;
        this.ownsDatabase = init.dbMode === 'isolated' || !init.sharedDatabase;
        this.manager = new ServerTxManager(this);

        this.runInContext(() => {
            this.configStore = new ConfigStore(this.profilePath);

            const startPerServerModule = <T>(Class: GenericTxModule<T>, ...args: any[]): T => {
                const instance = new (Class as any)(...args);
                if (Array.isArray(Class.configKeysWatched) && Class.configKeysWatched.length > 0) {
                    if (!('handleConfigUpdate' in instance) || typeof instance?.handleConfigUpdate !== 'function') {
                        throw new Error(`Module '${Class.name}' has configKeysWatched[] but no handleConfigUpdate()`);
                    }
                    this.configStore.registerUpdateCallback(
                        Class.name,
                        Class.configKeysWatched,
                        (updatedConfigs) => this.runInContext(() => instance.handleConfigUpdate(updatedConfigs)),
                    );
                }
                return instance as T;
            };

            if (this.dbMode === 'shared' && init.sharedDatabase) {
                this.database = init.sharedDatabase;
            } else {
                const isolatedDbPath = path.join(this.profilePath, 'data', 'playersDB.json');
                this.database = new Database(isolatedDbPath);
            }

            this.cacheStore = startPerServerModule(CacheStore, this.profilePath);
            this.translator = startPerServerModule(Translator);
            this.logger = startPerServerModule(Logger, this.profilePath);
            this.metrics = startPerServerModule(Metrics, this.profilePath);
            this.fxMonitor = startPerServerModule(FxMonitor);
            this.discordBot = startPerServerModule(DiscordBot);
            this.fxRunner = new FxRunner(this);
            if (FxRunner.configKeysWatched.length > 0) {
                this.configStore.registerUpdateCallback(
                    'FxRunner',
                    FxRunner.configKeysWatched,
                    (updatedConfigs) => this.runInContext(() => this.fxRunner.handleConfigUpdate(updatedConfigs)),
                );
            }
            this.fxScheduler = startPerServerModule(FxScheduler);
            this.fxResources = startPerServerModule(FxResources);
            this.fxPlayerlist = startPerServerModule(FxPlayerlist);
            this.fxBridge = new FxBridge(this);

            this.isBooted = true;
        });

        this.statusInterval = setInterval(() => {
            if (txGlobal.webServer?.webSocket) {
                this.runInContext(() => {
                    txGlobal.webServer.webSocket.pushRefresh('status');
                });
            }
        }, 5000);

        console.ok(`Loaded server instance '${this.slug}' (${this.name}) [${this.dbMode} DB].`);
    }

    public runInContext<T>(fn: () => T): T {
        return runWithServer(this, fn);
    }

    public resetLuaComToken(): string {
        const oldToken = this.luaComToken;
        this.luaComToken = nanoid();
        txGlobal.serverManager?.updateTokenMapping(oldToken, this.luaComToken, this.slug);
        return this.luaComToken;
    }

    public getSummary(): ServerSummaryType {
        const monitorStatus = this.fxMonitor.status;
        return {
            slug: this.slug,
            name: this.name,
            profileName: this.profileName,
            profilePath: this.profilePath,
            dbMode: this.dbMode,
            customFxsPath: this.customFxsPath,
            autoStart: this.autoStartOverride ?? this.configStore.active.server.autoStart,
            order: this.order,
            status: monitorStatus.health,
            configState: this.manager.configState,
            playerCount: this.fxPlayerlist.onlineCount,
            playerSlots: this.cacheStore.getTyped('fxsRuntime:maxClients', isNumber) ?? null,
            isChildAlive: this.fxRunner.child?.isAlive ?? false,
            isIdle: this.fxRunner.isIdle,
            uptime: monitorStatus.uptime,
            serverName: this.configStore.active.general.serverName || this.name,
        };
    }

    public async shutdown(stopChildProcess = true): Promise<void> {
        clearInterval(this.statusInterval);

        const modules: any[] = [
            this.fxMonitor,
            this.fxScheduler,
            this.metrics?.svRuntime,
            this.metrics?.txRuntime,
            this.logger?.fxserver,
            this.logger?.server,
            this.discordBot,
        ];
        for (const mod of modules) {
            if (mod && Array.isArray(mod.timers)) {
                for (const t of mod.timers) {
                    clearInterval(t);
                }
                mod.timers.length = 0;
            }
            if (mod && typeof mod.handleShutdown === 'function') {
                try {
                    await this.runInContext(() => mod.handleShutdown());
                } catch {}
            }
        }

        if (this.ownsDatabase && this.database) {
            try {
                this.database.handleShutdown();
            } catch {}
        }

        if (this.fxBridge) {
            try {
                this.fxBridge.clearPending('Serwer zatrzymany');
            } catch {}
        }

        if (stopChildProcess && this.fxRunner) {
            try {
                await this.runInContext(() => this.fxRunner.handleShutdown());
            } catch {}
        }
    }
}
