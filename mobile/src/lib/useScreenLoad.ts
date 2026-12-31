import { useEffect } from "react";

// Start the asynchronous read after mount. A screen replaced in the same
// turn (including a development Strict Mode remount) needs no request.
export function useScreenLoad(load: () => Promise<void>) {
  useEffect(() => {
    let current = true;
    queueMicrotask(() => {
      if (current) void load();
    });
    return () => { current = false; };
  }, [load]);
}
