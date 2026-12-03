import type { RoomType } from "../webSocket";
import { DashboardDataEventType } from "@shared/socketioTypes";


const getInitialData = (): DashboardDataEventType => {
    const svRuntimeStats = txCore.metrics.svRuntime.getRecentStats();

    return {
        playerDrop: {
            summaryLast6h: txCore.metrics.playerDrop.getRecentDropTally(6),
        },
        svRuntime: {
            fxsMemory: svRuntimeStats.fxsMemory,
            nodeMemory: svRuntimeStats.nodeMemory,
            perfBoundaries: svRuntimeStats.perfBoundaries,
            perfBucketCounts: svRuntimeStats.perfBucketCounts,
        },
    };
};


export const createDashboardRoom = (): RoomType => ({
    permission: true,
    eventName: 'dashboard',
    cumulativeBuffer: false,
    outBuffer: null,
    initialData: () => getInitialData(),
});

export default createDashboardRoom();
