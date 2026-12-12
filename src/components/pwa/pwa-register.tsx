"use client";

import { useEffect } from "react";
import { offlineModeEnabled } from "@/lib/offline-mode";

export function ServiceWorkerController() {
  useEffect(() => {
    async function clearOfflineSupport() {
      if ("serviceWorker" in navigator) {
        const serviceWorkerUrl = new URL("/sw.js", window.location.origin).href;
        const registrations = await navigator.serviceWorker.getRegistrations();

        await Promise.all(
          registrations
            .filter((registration) =>
              [
                registration.active,
                registration.waiting,
                registration.installing,
              ].some((worker) => worker?.scriptURL === serviceWorkerUrl),
            )
            .map((registration) => registration.unregister()),
        );
      }

      if ("caches" in window) {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames
            .filter((name) => name.startsWith("velto-static-"))
            .map((name) => caches.delete(name)),
        );
      }
    }

    if (offlineModeEnabled) {
      if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
        void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
          console.error("Could not register the offline fallback service worker", error);
        });
      }
      return;
    }

    void clearOfflineSupport().catch((error: unknown) => {
      console.error("Could not disable offline support", error);
    });
  }, []);

  return null;
}
