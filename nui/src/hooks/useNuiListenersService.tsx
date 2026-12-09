import { useNuiEvent } from "./useNuiEvent";
import { ServerCtx, useSetServerCtx } from "../state/server.state";

export const useNuiListenerService = () => {
  const setServerCtxState = useSetServerCtx();

  useNuiEvent<boolean>("setDebugMode", (debugMode) => {
    (window as any).__MenuDebugMode = debugMode;
  });
  useNuiEvent<ServerCtx>("setServerCtx", setServerCtxState);
};
