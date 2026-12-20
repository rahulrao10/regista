import React, { useEffect, useState } from "react";

/** "America/New_York" as "America/New York". */
export const zoneName = (timeZone: string) => timeZone.replace(/_/g, " ");

/** Someone's current time. Filled in by the browser, so the server's clock never causes a mismatch. */
export function LocalTime({ timeZone }: { timeZone: string }) {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const show = () => {
      try {
        setNow(new Date().toLocaleTimeString(undefined, { timeZone, hour: "numeric", minute: "2-digit" }));
      } catch {
        setNow(null); // This browser doesn't know the timezone.
      }
    };
    show();
    const timer = window.setInterval(show, 15_000);
    return () => window.clearInterval(timer);
  }, [timeZone]);
  return <span className="tabular-nums">{now ? `${now} local time` : zoneName(timeZone)}</span>;
}
