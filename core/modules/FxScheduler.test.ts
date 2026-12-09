import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FxScheduler from './FxScheduler';

describe('FxScheduler duplicate announcement guard', () => {
    let sendEventMock: ReturnType<typeof vi.fn>;
    let discordAnnounceMock: ReturnType<typeof vi.fn>;
    let pushRefreshMock: ReturnType<typeof vi.fn>;
    let restartServerMock: ReturnType<typeof vi.fn>;
    let prevTxCore: any;
    let prevTxConfig: any;
    let scheduler: FxScheduler | undefined;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-07T21:26:40.000Z'));

        sendEventMock = vi.fn();
        discordAnnounceMock = vi.fn();
        pushRefreshMock = vi.fn();
        restartServerMock = vi.fn();

        prevTxCore = (globalThis as any).txCore;
        prevTxConfig = (globalThis as any).txConfig;

        (globalThis as any).txConfig = {
            general: { serverName: 'BetterLife Dev' },
            restarter: { schedule: [], bootGracePeriod: 60 },
        };
        (globalThis as any).txCore = {
            fxRunner: {
                sendEvent: sendEventMock,
                restartServer: restartServerMock,
                isIdle: false,
                child: { isAlive: true, uptime: 120_000 },
            },
            discordBot: { sendAnnouncement: discordAnnounceMock },
            translator: { t: (k: string, d?: any) => `${k}:${d?.smart_count ?? d?.time ?? ''}` },
            logger: { admin: { write: vi.fn() }, fxserver: { logInformational: vi.fn() } },
            webServer: { webSocket: { pushRefresh: pushRefreshMock } },
        };
    });

    afterEach(() => {
        if (scheduler) {
            scheduler.timers.forEach((t) => clearInterval(t));
            scheduler = undefined;
        }
        (globalThis as any).txCore = prevTxCore;
        (globalThis as any).txConfig = prevTxConfig;
        vi.useRealTimers();
    });

    it('emits scheduledRestart only once per (targetMinute, minutesRemaining) even if checkSchedule runs multiple times in the same minute', async () => {
        scheduler = new FxScheduler();
        scheduler.setNextTempSchedule('+2', 'test-admin');

        const scheduledCallsAfterSet = sendEventMock.mock.calls.filter(([evt]) => evt === 'scheduledRestart');
        expect(scheduledCallsAfterSet).toHaveLength(1);
        expect(scheduledCallsAfterSet[0][1].secondsRemaining).toBe(120);
        expect(discordAnnounceMock).toHaveBeenCalledTimes(1);

        // Simulate periodic tick firing 15s later (still inside minute 21:26)
        vi.advanceTimersByTime(15_000);
        await scheduler.checkSchedule();

        const scheduledCallsAfterSameMinute = sendEventMock.mock.calls.filter(([evt]) => evt === 'scheduledRestart');
        expect(scheduledCallsAfterSameMinute).toHaveLength(1);
        expect(discordAnnounceMock).toHaveBeenCalledTimes(1);

        // Advance to minute 21:27 -> 1 minute remaining warning fires once
        vi.setSystemTime(new Date('2026-12-07T21:27:05.000Z'));
        await scheduler.checkSchedule();
        await scheduler.checkSchedule();

        const scheduledCallsAfterOneMin = sendEventMock.mock.calls.filter(([evt]) => evt === 'scheduledRestart');
        expect(scheduledCallsAfterOneMin).toHaveLength(2);
        expect(scheduledCallsAfterOneMin[1][1].secondsRemaining).toBe(60);
    });

    it('triggers scheduled restart at most once within minute 0', async () => {
        scheduler = new FxScheduler();
        scheduler.setNextTempSchedule('+1', 'test-admin');

        vi.setSystemTime(new Date('2026-12-07T21:27:05.000Z'));
        await scheduler.checkSchedule();
        await scheduler.checkSchedule();

        expect(restartServerMock).toHaveBeenCalledTimes(1);
    });
});
