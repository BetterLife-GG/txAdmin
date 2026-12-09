import type { RoomType } from "../webSocket";

export const createBlAdminRoom = (): RoomType => ({
    permission: true,
    eventName: 'blAdminEvent',
    cumulativeBuffer: false,
    outBuffer: null,
    initialData: () => null,
});

export default createBlAdminRoom();
