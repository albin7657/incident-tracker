import { useEffect, useState } from "react";

// Loads data for `key` and ignores outdated answers:
// - changing the key aborts the request still in flight;
// - a result is stored with the key it was requested for and only returned while that key
//   is still current, which also covers an answer that lands just before the abort.
// `loading` is derived (no stored key matches yet) rather than set inside the effect.
// `load(signal)` must be stable for a given key (wrap it in useCallback with the same inputs).
export function useKeyedRequest(key, load) {
  const [result, setResult] = useState({ key: undefined, data: undefined, error: undefined });

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => setResult({ key, data, error: undefined }),
      (error) => {
        if (error?.name === "AbortError") return;
        setResult({ key, data: undefined, error });
      }
    );
    return () => controller.abort();
  }, [key, load]);

  const current = result.key === key;
  return {
    loading: !current,
    data: current ? result.data : undefined,
    error: current ? result.error : undefined,
    // The last data loaded, possibly for an earlier key. Only for showing the same thing
    // while it refreshes (e.g. one incident being reloaded); never for a different filter.
    previousData: result.data,
  };
}
