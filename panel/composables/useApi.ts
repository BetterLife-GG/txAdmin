import { getActiveServerSlugSync, usePanelState } from './usePanelState';

const WEBPIPE_PATH = 'https://monitor/WebPipe';

export enum ApiTimeout {
  DEFAULT = 7_500,
  LONG = 15_000,
  REALLY_LONG = 30_000,
  REALLY_REALLY_LONG = 45_000,
}

export class BackendApiError extends Error {
  title: string;
  constructor(title: string, message: string) {
    super(message);
    this.title = title;
  }
}

export async function fetchWithTimeout<Resp = any, Req = any>(
  url: string,
  opts: { method?: 'GET' | 'POST'; body?: Req; timeout?: number } = {}
): Promise<Resp> {
  const method = opts.method ?? 'GET';
  const body = method === 'POST' && opts.body ? JSON.stringify(opts.body) : undefined;
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(opts.timeout ?? ApiTimeout.DEFAULT),
    body,
  });
  return (await response.json()) as Resp;
}

export function useBackendApi() {
  const state = usePanelState();

  async function authedFetch<Resp = any>(
    fetchUrl: string,
    opts: { method?: 'GET' | 'POST'; body?: any; timeout?: number; serverSlug?: string } = {}
  ): Promise<Resp> {
    const csrf = state.csrfToken.value;
    if (!csrf) throw new Error('CSRF token not set');
    if (fetchUrl[0] !== '/' || fetchUrl[1] === '/') {
      throw new Error(`Invalid fetchUrl '${fetchUrl}'`);
    }

    const isWeb = window.txConsts?.isWebInterface ?? true;
    const finalUrl = isWeb ? fetchUrl : WEBPIPE_PATH + fetchUrl;
    const method = opts.method ?? 'GET';
    const targetSlug = opts.serverSlug || getActiveServerSlugSync();

    const resp = await fetch(finalUrl, {
      method,
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        Accept: 'application/json',
        'X-TxAdmin-CsrfToken': csrf,
        ...(isWeb && targetSlug ? { 'X-TxAdmin-Server': targetSlug } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(opts.timeout ?? ApiTimeout.DEFAULT),
    });

    const data = await resp.json();
    if (data?.logout) {
      state.expireSession('authedFetch', data?.reason ?? 'unknown');
      throw new Error('Session expired');
    }
    return data as Resp;
  }

  async function callApi<RespType = any, ReqType = any>(opts: {
    method: 'GET' | 'POST';
    path: string;
    pathParams?: Record<string, string>;
    queryParams?: Record<string, string | number | boolean | undefined>;
    data?: ReqType;
    timeout?: number;
    toastLoadingMessage?: string;
    toastSuccessMessage?: string;
  }): Promise<RespType | undefined> {
    let url = opts.path;
    if (opts.pathParams) {
      for (const [k, v] of Object.entries(opts.pathParams)) {
        url = url.replaceAll(`:${k}`, encodeURIComponent(v));
      }
    }
    if (opts.queryParams) {
      const sp = new URLSearchParams();
      for (const [k, v] of Object.entries(opts.queryParams)) {
        if (v !== undefined) sp.set(k, String(v));
      }
      const qs = sp.toString();
      if (qs) url += (url.includes('?') ? '&' : '?') + qs;
    }

    let toastId: string | undefined;
    if (opts.toastLoadingMessage) {
      toastId = state.addToast({ type: 'loading', message: opts.toastLoadingMessage });
    }

    try {
      const res = await authedFetch<any>(url, {
        method: opts.method,
        body: opts.data,
        timeout: opts.timeout,
      });

      if (res && typeof res === 'object') {
        if ('error' in res && typeof res.error === 'string') {
          if (toastId) state.updateToast(toastId, { type: 'error', message: res.error });
          else state.addToast({ type: 'error', message: res.error });
          return res;
        }
        if ('type' in res && 'msg' in res && ['success', 'info', 'warning', 'error'].includes(res.type)) {
          if (toastId) state.updateToast(toastId, { type: res.type, message: res.msg });
          else state.addToast({ type: res.type, message: res.msg });
          return res;
        }
        if ('success' in res && res.success === true && opts.toastSuccessMessage) {
          if (toastId) state.updateToast(toastId, { type: 'success', message: opts.toastSuccessMessage });
          else state.addToast({ type: 'success', message: opts.toastSuccessMessage });
          return res;
        }
      }

      if (toastId) {
        if (opts.toastSuccessMessage) {
          state.updateToast(toastId, { type: 'success', message: opts.toastSuccessMessage });
        } else {
          state.removeToast(toastId);
        }
      }
      return res;
    } catch (err: any) {
      const msg = err?.name === 'TimeoutError' ? 'Request timed out.' : err?.message || 'Request failed.';
      if (toastId) state.updateToast(toastId, { type: 'error', message: msg });
      else state.addToast({ type: 'error', message: msg });
      return undefined;
    }
  }

  return { authedFetch, callApi };
}
