import consoleFactory, { processStdioEnsureEol, setTTYTitle } from '@lib/console';
import { getHostData } from '@lib/diagnostics';
import quitProcess from '@lib/quitProcess';
import { txEnv } from './globalData';
import { startReadyWatcher } from './boot/startReadyWatcher';

import AdminStore from '@modules/AdminStore';
import ConfigStore from '@modules/ConfigStore';
import DiscordBot from '@modules/DiscordBot';
import FxRunner from '@modules/FxRunner';
import Logger from '@modules/Logger';
import FxMonitor from '@modules/FxMonitor';
import FxScheduler from '@modules/FxScheduler';
import Metrics from '@modules/Metrics';
import Translator from '@modules/Translator';
import WebServer from '@modules/WebServer';
import FxResources from '@modules/FxResources';
import FxPlayerlist from '@modules/FxPlayerlist';
import Database from '@modules/Database';
import CacheStore from '@modules/CacheStore';
import UpdateChecker from '@modules/UpdateChecker';

import { installGlobalProxies, txGlobal } from './multiServer/context';
import GlobalConfigStore from './multiServer/globalConfig';
import ServerManager from './multiServer/ServerManager';

const console = consoleFactory();

export type TxCoreType = {
    //Storage
    adminStore: AdminStore;
    cacheStore: CacheStore;
    configStore: ConfigStore;
    database: Database;
    logger: Logger;
    metrics: Metrics;

    //FXServer
    fxMonitor: FxMonitor;
    fxPlayerlist: FxPlayerlist;
    fxResources: FxResources;
    fxRunner: FxRunner;
    fxScheduler: FxScheduler;

    //Other
    discordBot: DiscordBot;
    translator: Translator;
    updateChecker: UpdateChecker;
    webServer: WebServer;
};

class GlobalTxManager {
    private readonly moduleShutdownHandlers: (() => void | Promise<void>)[] = [];
    public isShuttingDown = false;

    constructor() {
        process.on('SIGHUP', this.gracefulShutdown.bind(this));
        process.on('SIGINT', this.gracefulShutdown.bind(this));
        process.on('SIGTERM', this.gracefulShutdown.bind(this));

        if (txEnv.setConsoleTitle) {
            setInterval(() => {
                const servers = txGlobal.serverManager?.getAllServers() ?? [];
                const totalPlayers = servers.reduce((sum, srv) => sum + (srv.fxPlayerlist?.onlineCount ?? 0), 0);
                if (servers.length > 1) {
                    setTTYTitle(`(${totalPlayers} players / ${servers.length} servers) - BetterLife`);
                } else {
                    const srvName = servers[0]?.configStore?.active?.general?.serverName ?? 'BetterLife';
                    setTTYTitle(`(${totalPlayers}) ${srvName} - BetterLife`);
                }
            }, 15000);
        }

        setTimeout(() => {
            getHostData().catch(() => { });
        }, 10_000);
    }

    public addShutdownHandler(handler: () => void | Promise<void>) {
        this.moduleShutdownHandlers.push(handler);
    }

    public async gracefulShutdown(signal: NodeJS.Signals) {
        if (this.isShuttingDown) {
            processStdioEnsureEol();
            console.warn(`Got ${signal} while already shutting down.`);
            return;
        }
        console.warn(`Got ${signal}, shutting down...`);
        this.isShuttingDown = true;

        setTimeout(() => {
            console.error(`Graceful shutdown timed out after 5s, forcing exit...`);
            quitProcess(1);
        }, 5000);

        await Promise.allSettled([
            txGlobal.serverManager?.shutdownAll(),
            ...this.moduleShutdownHandlers.map((handler) => handler()),
        ]);
        console.verbose.debug(`All exit handlers finished, shutting down...`);
        quitProcess(0);
    }
}

export default function bootTxAdmin() {
    // Install context-aware txCore / txConfig / txManager Proxies
    installGlobalProxies();

    // Global Config & Manager
    const seedProfilePaths = ServerManager.discoverSeedProfilePaths();
    txGlobal.globalConfig = new GlobalConfigStore(seedProfilePaths);
    txGlobal.globalManager = new GlobalTxManager();

    // Global Modules
    txGlobal.adminStore = new AdminStore();
    txGlobal.globalManager.addShutdownHandler(() => txGlobal.adminStore.handleShutdown?.());

    // Multi-server manager + all configured server instances
    txGlobal.serverManager = new ServerManager();
    txGlobal.serverManager.bootAllServers();

    // Shared UpdateChecker & WebServer (:40120)
    txGlobal.updateChecker = new UpdateChecker();
    txGlobal.webServer = new WebServer();
    txGlobal.globalManager.addShutdownHandler(() => txGlobal.webServer.handleShutdown());

    // Start ready watcher & boot autoStart servers once HTTP & DBs are ready
    startReadyWatcher(() => {
        txGlobal.serverManager.signalAllServersStartReady();
    });
}
