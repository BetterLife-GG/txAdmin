const modulename = 'FxBridge';
import { nanoid } from 'nanoid';
import consoleFactory from '@lib/console';
import { SYM_SYSTEM_AUTHOR } from '@lib/symbols';
import type ServerInstance from '@core/multiServer/ServerInstance';
import { txGlobal } from '@core/multiServer/context';
import type { BlAdminEvidenceItem } from '@shared/blAdminTypes';

const console = consoleFactory(modulename);

type PendingBridgeReq = {
    resolve: (val: any) => void;
    reject: (err: Error) => void;
    timer: NodeJS.Timeout;
};

export type BridgeAdminContext = {
    adminName: string;
    discordId?: string;
};

export default class FxBridge {
    private readonly server: ServerInstance;
    private readonly pending = new Map<string, PendingBridgeReq>();
    private readonly evidenceStore: BlAdminEvidenceItem[] = [];
    private static readonly MAX_EVIDENCE = 80;

    constructor(server: ServerInstance) {
        this.server = server;
    }

    /**
     * Calls bl-admin's HandleTxAdminBridge export via FXServer stdin command
     * and awaits the intercom HTTP callback from sv_main.lua.
     */
    public callBridge<T = any>(
        method: string,
        params: Record<string, any> = {},
        adminCtx: BridgeAdminContext = { adminName: 'BetterLife Web' },
        timeoutMs = 15000,
    ): Promise<T> {
        if (!this.server.fxRunner?.child?.isAlive) {
            return Promise.reject(new Error('Serwer gry nie jest uruchomiony.'));
        }

        const reqId = nanoid(12);
        const jsonPayload = JSON.stringify({ method, params, adminCtx });
        const hexPayload = Buffer.from(jsonPayload, 'utf8').toString('hex');

        return new Promise<T>((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(reqId);
                reject(new Error(`Przekroczono limit czasu odpowiedzi FXServer (${method}). Sprawdź czy zasób bl-admin jest uruchomiony.`));
            }, timeoutMs);

            this.pending.set(reqId, { resolve, reject, timer });

            const sent = this.server.fxRunner.sendCommand('txaBlBridge', [reqId, hexPayload], SYM_SYSTEM_AUTHOR);
            if (!sent) {
                clearTimeout(timer);
                this.pending.delete(reqId);
                reject(new Error('Nie udało się wysłać komendy do procesu FXServer.'));
            }
        });
    }

    /**
     * Handles HTTP intercom callbacks from FXServer (/intercom/blAdmin).
     */
    public handleBridgeIntercom(body: any) {
        if (!body || typeof body !== 'object') return;

        if (body.kind === 'response' && typeof body.reqId === 'string') {
            const pending = this.pending.get(body.reqId);
            if (!pending) return;
            clearTimeout(pending.timer);
            this.pending.delete(body.reqId);
            if (body.ok) {
                pending.resolve(body.data);
            } else {
                const msg = body.data?.message || body.error || 'Błąd wykonania żądania w bl-admin.';
                pending.reject(new Error(String(msg)));
            }
            return;
        }

        if (body.kind === 'event' && typeof body.event === 'string') {
            if (txGlobal.webServer?.webSocket) {
                txGlobal.webServer.webSocket.emitServerRoomEvent(
                    'bladmin',
                    'blAdminEvent',
                    {
                        event: body.event,
                        data: body.data ?? {},
                    },
                    this.server.slug,
                );
            }
        }
    }

    /**
     * Stores recent screenshot/video captures for quick admin review in Surveillance view.
     */
    public recordEvidence(item: Omit<BlAdminEvidenceItem, 'id'>): BlAdminEvidenceItem {
        const entry: BlAdminEvidenceItem = {
            id: nanoid(10),
            ...item,
        };
        this.evidenceStore.unshift(entry);
        if (this.evidenceStore.length > FxBridge.MAX_EVIDENCE) {
            this.evidenceStore.length = FxBridge.MAX_EVIDENCE;
        }

        if (txGlobal.webServer?.webSocket) {
            txGlobal.webServer.webSocket.emitServerRoomEvent(
                'bladmin',
                'blAdminEvent',
                {
                    event: 'evidenceAdded',
                    data: entry,
                },
                this.server.slug,
            );
        }
        return entry;
    }

    public getEvidenceList(): BlAdminEvidenceItem[] {
        return [...this.evidenceStore];
    }

    public clearPending(reason = 'FXServer zatrzymany') {
        for (const [reqId, item] of this.pending.entries()) {
            clearTimeout(item.timer);
            item.reject(new Error(reason));
            this.pending.delete(reqId);
        }
    }
}
