export const THEME_STORAGE_KEY = "velto-theme";
export const THEME_CHANGE_EVENT = "velto-theme-change";

export type Theme = "light" | "dark";

export function resolveInitialTheme(stored: string | null): Theme {
  return stored === "dark" ? "dark" : "light";
}

export function applyDashboardTheme(element: HTMLElement, theme: Theme) {
  element.classList.toggle("dark", theme === "dark");
  element.dispatchEvent(new Event(THEME_CHANGE_EVENT, { bubbles: true }));
}

export const THEME_INIT_SCRIPT = `(function(){function apply(){var el=document.querySelector("[data-dashboard-theme]");if(!el)return false;try{el.classList.toggle("dark",localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})==="dark")}catch(e){el.dataset.themeStorageUnavailable="true"}return true}if(!apply()){var observer=new MutationObserver(function(){if(apply())observer.disconnect()});observer.observe(document.documentElement,{childList:true,subtree:true})}})();`;
