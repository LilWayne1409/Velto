import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { resolveInitialTheme, THEME_INIT_SCRIPT } from "./theme.ts";

test("stored dark wird als dark erkannt", () => {
  assert.equal(resolveInitialTheme("dark"), "dark");
});

test("null und unbekannte Werte werden als light erkannt", () => {
  assert.equal(resolveInitialTheme(null), "light");
  assert.equal(resolveInitialTheme("blue"), "light");
  assert.equal(resolveInitialTheme(""), "light");
});

test("Initialisierung setzt das gespeicherte Theme nur auf dem Dashboard", () => {
  const classes = new Set<string>();
  const dashboard = {
    classList: {
      toggle(name: string, enabled: boolean) {
        if (enabled) classes.add(name);
        else classes.delete(name);
      },
    },
    dataset: {},
  };
  const document = { querySelector: () => dashboard, documentElement: { classList: new Set<string>() } };
  const localStorage = { getItem: () => "dark" };
  runInNewContext(THEME_INIT_SCRIPT, { document, localStorage });
  assert.equal(classes.has("dark"), true);
  assert.equal(document.documentElement.classList.size, 0);

  localStorage.getItem = () => "light";
  runInNewContext(THEME_INIT_SCRIPT, { document, localStorage });
  assert.equal(classes.has("dark"), false);
});

test("nicht verfügbarer Browserspeicher wird bei der Initialisierung markiert", () => {
  const dashboard = { dataset: {}, classList: { toggle() {} } };
  runInNewContext(THEME_INIT_SCRIPT, {
    document: { querySelector: () => dashboard },
    localStorage: { getItem() { throw new Error("storage unavailable"); } },
  });
  assert.deepEqual(dashboard.dataset, { themeStorageUnavailable: "true" });
});

test("Initialisierung wartet auf das Dashboard bei Navigation von einer öffentlichen Seite", () => {
  let dashboard: { classList: { toggle: (name: string, enabled: boolean) => void }; dataset: object } | null = null;
  let callback = () => {};
  let disconnected = false;
  let isDark = false;
  const document = { querySelector: () => dashboard, documentElement: {} };
  class MutationObserver {
    constructor(onChange: () => void) { callback = onChange; }
    observe() {}
    disconnect() { disconnected = true; }
  }
  runInNewContext(THEME_INIT_SCRIPT, { document, MutationObserver, localStorage: { getItem: () => "dark" } });
  assert.equal(disconnected, false);
  dashboard = { classList: { toggle: (_name, enabled) => { isDark = enabled; } }, dataset: {} };
  callback();
  assert.equal(isDark, true);
  assert.equal(disconnected, true);
});
