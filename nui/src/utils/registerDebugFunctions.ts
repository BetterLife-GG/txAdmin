import { isBrowserEnv } from "./miscUtils";
import { debugData } from "./debugData";
import { LocaleType } from "@shared/localeMap";
import { ServerCtx } from "../state/server.state";
import { AddAnnounceData } from "../hooks/useHudListenersService";

const DebugObject = {
  announceMsg: ({ message, author }: AddAnnounceData) => {
    debugData([
      {
        action: "addAnnounceMessage",
        data: {
          message,
          author,
        },
      },
    ]);
  },
  directMessage: ({ message, author }: AddAnnounceData) => {
    debugData([
      {
        action: "addDirectMessage",
        data: {
          message,
          author,
        },
      },
    ]);
  },
  setCustomLocale: (localeData: LocaleType) => {
    debugData<Partial<ServerCtx>>([
      {
        action: "setServerCtx",
        data: {
          locale: "custom",
          localeData,
        },
      },
    ]);
  },
};

export const registerDebugFunctions = () => {
  if (!isBrowserEnv()) return;
  (window as any).__blNuiDebug = DebugObject;
};
