"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";

type Counts = { all: number; email: number; order: number; workReport: number };
type CountsState = { counts: Counts | null; error: boolean };
const CountsContext = createContext<CountsState>({ counts: null, error: false });

export function refreshNotificationCounts() {
  window.dispatchEvent(new Event("velto:notification-counts-changed"));
}

function isCounts(data: unknown): data is Counts {
  if (!data || typeof data !== "object" || !("all" in data) || !("email" in data) || !("order" in data) || !("workReport" in data)) return false;
  return [data.all, data.email, data.order, data.workReport].every(
    (value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0,
  );
}

export function NotificationCountsProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<CountsState>({ counts: null, error: false });

  useEffect(() => {
    let active = true;
    let controller: AbortController | undefined;
    async function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const response = await fetch("/api/notification-counts", {
          cache: "no-store",
          signal: request.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: unknown = await response.json();
        if (!isCounts(data)) throw new Error("Ungültige Benachrichtigungszahlen");
        if (active && !request.signal.aborted) {
          setState({ counts: data, error: false });
        }
      } catch (error) {
        if (active && !request.signal.aborted) {
          console.error("Benachrichtigungszahlen konnten nicht geladen werden", error);
          setState({ counts: null, error: true });
        }
      }
    }
    function refreshWhenVisible() {
      if (document.visibilityState === "visible") void refresh();
    }
    void refresh();
    const timer = window.setInterval(refreshWhenVisible, 15_000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("velto:notification-counts-changed", refreshWhenVisible);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("velto:notification-counts-changed", refreshWhenVisible);
    };
  }, [pathname]);

  return <CountsContext.Provider value={state}>{children}</CountsContext.Provider>;
}

export function NotificationBadge({ kind }: { kind: keyof Counts }) {
  const { counts, error } = useContext(CountsContext);
  if (error) {
    return <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900" title="Benachrichtigungszahlen konnten nicht geladen werden"><span aria-hidden="true">!</span><span className="sr-only">Benachrichtigungszahlen konnten nicht geladen werden</span></span>;
  }
  const count = counts?.[kind];
  if (!count) return null;
  const label = kind === "email" ? "neue oder zu prüfende E-Mails" : kind === "order" ? "neue Aufträge" : kind === "workReport" ? "ungelesene Arbeitsbericht-Benachrichtigungen" : "ungelesene Benachrichtigungen";
  return (
    <span className="ml-auto inline-flex min-w-6 justify-center rounded-full bg-teal-700 px-2 py-0.5 text-xs font-semibold text-white">
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">, {count} {label}</span>
    </span>
  );
}
