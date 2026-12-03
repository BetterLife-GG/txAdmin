import type { RoomType } from "../webSocket";


export const createStatusRoom = (): RoomType => ({
    permission: true,
    eventName: 'status',
    cumulativeBuffer: false,
    outBuffer: null,
    initialData: () => {
        return txManager.globalStatus;
    },
});

export default createStatusRoom();
