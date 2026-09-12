import { useEffect, useState } from "react";

/* Ticking clock for kitchen timers. Component-local; unmounts clean up.
   1s default keeps mm:ss honest without backend time. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => {
      window.clearInterval(t);
    };
  }, [intervalMs]);
  return now;
}
