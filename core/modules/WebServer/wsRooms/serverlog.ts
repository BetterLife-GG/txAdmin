import type { RoomType } from "../webSocket";

export const createServerlogRoom = (): RoomType => ({
    permission: 'server.log.view',
    eventName: 'logData',
    cumulativeBuffer: true,
    outBuffer: [],
    initialData: () => txCore.logger.server.getRecentBuffer(500),
    commands: {},
});

export default createServerlogRoom();
