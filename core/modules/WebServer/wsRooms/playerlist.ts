import type { RoomType } from "../webSocket";
import { FullPlayerlistEventType } from "@shared/socketioTypes";


export const createPlayerlistRoom = (): RoomType => ({
    permission: true,
    eventName: 'playerlist',
    cumulativeBuffer: true,
    outBuffer: [],
    initialData: () => {
        return [{
            mutex: txCore.fxRunner.child?.mutex ?? null,
            type: 'fullPlayerlist',
            playerlist: txCore.fxPlayerlist.getPlayerList(),
        } satisfies FullPlayerlistEventType];
    },
});

export default createPlayerlistRoom();
