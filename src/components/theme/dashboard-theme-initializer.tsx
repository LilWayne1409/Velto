"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import {
  applyDashboardTheme,
  resolveInitialTheme,
  THEME_STORAGE_KEY,
} from "@/lib/theme";

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function isStorageAvailable() {
  try {
    localStorage.getItem(THEME_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function DashboardThemeInitializer() {
  const storageAvailable = useSyncExternalStore(subscribeToStorage, isStorageAvailable, () => true);

  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-dashboard-theme]");
    if (!root) return;

    try {
      applyDashboardTheme(root, resolveInitialTheme(localStorage.getItem(THEME_STORAGE_KEY)));
      delete root.dataset.themeStorageUnavailable;
    } catch {
      root.dataset.themeStorageUnavailable = "true";
    }

    function syncTheme(event: StorageEvent) {
      if (event.key === THEME_STORAGE_KEY || event.key === null) {
        if (root) applyDashboardTheme(root, resolveInitialTheme(event.newValue));
      }
    }
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);

  return !storageAvailable ? (
    <p role="alert" className="bg-amber-50 px-4 py-2 text-sm text-amber-900">
      Die gespeicherte Designauswahl konnte nicht geladen werden. Prüfe die Browsereinstellungen.
    </p>
  ) : null;
}
