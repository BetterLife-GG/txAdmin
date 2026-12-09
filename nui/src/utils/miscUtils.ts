export const isBrowserEnv = (): boolean => !(window as any).invokeNative;
