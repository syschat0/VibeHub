import { useEffect, useRef, useState, useCallback } from 'react';

/** 주기적으로 fetcher를 호출해 데이터를 갱신한다. refresh()로 수동 갱신. */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    // 응답이 폴링 주기보다 느릴 때 요청이 쌓이지 않도록 한다.
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const d = await fetcherRef.current();
      setData(d);
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    refresh();
    const t = setInterval(refresh, intervalMs);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, refresh };
}
