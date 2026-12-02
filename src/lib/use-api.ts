import { useCallback, useEffect, useRef, useState } from "react";
import { isCancel, toApiError, type ApiError } from "../api/errors";

export interface ApiQuery<T> {
  data: T | undefined;
  error: ApiError | undefined;
  loading: boolean;
  /** Fetch again with the same inputs (the "Try again" button, or after a change). */
  reload: () => void;
}

/**
 * Loads data for a screen or card. Requests are aborted when inputs change or the component
 * unmounts, so a slow old response can never overwrite a newer one. No caching: every screen
 * shows what the server says now. `key` lists every input the request depends on.
 */
export function useApi<T>(load: (signal: AbortSignal) => Promise<T>, key: readonly unknown[], enabled = true): ApiQuery<T> {
  const [state, setState] = useState<{ data?: T; error?: ApiError; loading: boolean }>({ loading: enabled });
  const [nonce, setNonce] = useState(0);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const keyString = JSON.stringify(key);

  useEffect(() => {
    if (!enabled) return;
    const ctl = new AbortController();
    setState((s) => ({ data: s.data, loading: true }));
    loadRef.current(ctl.signal).then(
      (data) => !ctl.signal.aborted && setState({ data, loading: false }),
      (e: unknown) => {
        if (ctl.signal.aborted || isCancel(e)) return;
        setState((s) => ({ data: s.data, error: toApiError(e), loading: false }));
      },
    );
    return () => ctl.abort();
  }, [keyString, nonce, enabled]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data: state.data, error: state.error, loading: state.loading, reload };
}

/**
 * Cursor pagination ("Load more"): first page from `load(undefined)`, then appends pages while
 * `nextCursor` is set. Changing `key` starts over.
 */
export function usePagedApi<T>(
  load: (cursor: string | undefined, signal: AbortSignal) => Promise<{ items: T[]; nextCursor: string | null }>,
  key: readonly unknown[],
) {
  const first = useApi((signal) => load(undefined, signal), key);
  const [extra, setExtra] = useState<{ key: string; items: T[]; cursor: string | null } | null>(null);
  const [moreError, setMoreError] = useState<ApiError>();
  const [loadingMore, setLoadingMore] = useState(false);
  const keyString = JSON.stringify(key);
  const current = extra && extra.key === keyString ? extra : null;

  const items = first.data ? [...first.data.items, ...(current?.items ?? [])] : undefined;
  const nextCursor = current ? current.cursor : (first.data?.nextCursor ?? null);

  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    setMoreError(undefined);
    try {
      const page = await load(nextCursor, new AbortController().signal);
      setExtra((prev) => ({
        key: keyString,
        items: [...(prev && prev.key === keyString ? prev.items : []), ...page.items],
        cursor: page.nextCursor,
      }));
    } catch (e) {
      setMoreError(toApiError(e));
    } finally {
      setLoadingMore(false);
    }
  }, [nextCursor, load, keyString]);

  const reload = useCallback(() => {
    setExtra(null);
    first.reload();
  }, [first]);

  return { items, error: first.error, loading: first.loading, reload, nextCursor, loadMore, loadingMore, moreError };
}
