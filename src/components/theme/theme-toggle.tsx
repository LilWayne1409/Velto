"use client";

import { Moon, Sun } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { applyDashboardTheme, THEME_CHANGE_EVENT, THEME_STORAGE_KEY } from "@/lib/theme";

function subscribeToTheme(callback: () => void) {
  document.addEventListener(THEME_CHANGE_EVENT, callback);
  return () => document.removeEventListener(THEME_CHANGE_EVENT, callback);
}

function isDarkTheme() {
  return document.querySelector("[data-dashboard-theme]")?.classList.contains("dark") ?? false;
}

export function ThemeToggle() {
  const [storageError, setStorageError] = useState(false);
  const isDark = useSyncExternalStore(subscribeToTheme, isDarkTheme, () => false);

  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const root = event.currentTarget.closest<HTMLElement>("[data-dashboard-theme]");
    if (!root) {
      setStorageError(true);
      return;
    }
    const next = root.classList.contains("dark") ? "light" : "dark";
    applyDashboardTheme(root, next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
      delete root.dataset.themeStorageUnavailable;
      setStorageError(false);
    } catch {
      root.dataset.themeStorageUnavailable = "true";
      setStorageError(true);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-label="Hell- oder Dunkelmodus umschalten"
        aria-pressed={isDark}
        title="Hell- oder Dunkelmodus umschalten"
        className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <Moon className="h-4 w-4 dark:hidden" />
        <Sun className="hidden h-4 w-4 dark:block" />
      </button>
      {storageError && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          Die Designauswahl konnte nicht gespeichert werden. Prüfe die Browsereinstellungen.
        </p>
      )}
    </div>
  );
}
