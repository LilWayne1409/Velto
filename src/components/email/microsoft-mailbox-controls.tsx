"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDateTime } from "@/lib/format";
import { refreshNotificationCounts } from "@/components/layout/notification-counts";

type ApiResult = {
  error?: string;
  imported?: number;
  duplicates?: number;
  hasMore?: boolean;
};

function isApiResult(value: unknown): value is ApiResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return (
    (result.error === undefined || typeof result.error === "string") &&
    (result.imported === undefined || typeof result.imported === "number") &&
    (result.duplicates === undefined || typeof result.duplicates === "number") &&
    (result.hasMore === undefined || typeof result.hasMore === "boolean")
  );
}

export function MicrosoftMailboxControls({
  ready,
  mailboxId,
  mailboxEmail,
  lastSyncedAt,
  autoSyncEnabled,
  lastSyncError,
  timezone,
}: {
  ready: boolean;
  mailboxId: string | null;
  mailboxEmail: string | null;
  lastSyncedAt: string | null;
  autoSyncEnabled: boolean;
  lastSyncError: string | null;
  timezone: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function runAction(path: string, successMessage: string, payload?: object) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mailboxId, ...payload }),
        cache: "no-store",
      });
      const body: unknown = await response.json();
      if (!isApiResult(body)) {
        throw new Error("Unerwartete Antwort vom Server.");
      }
      if (!response.ok) {
        throw new Error(body.error ?? "Aktion konnte nicht abgeschlossen werden.");
      }
      setMessage(path.endsWith("/sync")
        ? `${body.imported ?? 0} neue E-Mails importiert, ${body.duplicates ?? 0} bereits vorhanden.${body.hasMore ? " Weitere Nachrichten sind vorhanden; bitte erneut synchronisieren." : ""}`
        : successMessage);
      if (path.endsWith("/sync")) refreshNotificationCounts();
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Aktion konnte nicht abgeschlossen werden.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
        Die Microsoft-Postfachfunktion ist noch nicht konfiguriert. Erforderlich
        sind eine Azure-App-Registrierung, die OAuth-Umgebungsvariablen und
        Migrationen 012 bis 040.
      </p>
    );
  }

  return (
    <div className="mt-4">
      {mailboxEmail ? (
        <>
          <p className="text-sm text-slate-700">
            Verbunden: <span className="font-medium">{mailboxEmail}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Letzte Synchronisierung:{" "}
            {lastSyncedAt
              ? formatDateTime(lastSyncedAt, timezone)
              : "Noch nicht synchronisiert"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Automatischer Abruf: {autoSyncEnabled ? "aktiviert" : "deaktiviert"}; der Postfach-Worker muss laufen.
          </p>
          {lastSyncError && (
            <p role="alert" className="mt-2 text-sm text-amber-800">
              {lastSyncError === "reauthorization_required"
                ? "Der Microsoft-Zugriff ist abgelaufen oder entzogen. Bitte verbinde das Postfach erneut."
                : "Der automatische Abruf ist fehlgeschlagen. Prüfe Verbindung, Anhänge und Worker."}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!autoSyncEnabled && !window.confirm(
                  "Automatischen Abruf aktivieren? Auch ältere Nachrichten werden importiert und bei aktivierter KI-Freigabe gegebenenfalls extern analysiert. Der Postfach-Worker muss laufen.",
                )) return;
                void runAction(
                  "/api/mailbox/microsoft/auto-sync",
                  autoSyncEnabled ? "Automatischer Abruf deaktiviert." : "Automatischer Abruf aktiviert.",
                  { enabled: !autoSyncEnabled },
                );
              }}
              className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {autoSyncEnabled ? "Automatischen Abruf deaktivieren" : "Automatischen Abruf aktivieren"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction("/api/mailbox/microsoft/test", "Verbindung und Leserecht erfolgreich geprüft.")}
              className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Verbindung prüfen
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!lastSyncedAt && !window.confirm(
                  "Beim ersten Abruf werden auch ältere E-Mails importiert. Bei aktivierter KI-Freigabe können sie automatisch extern analysiert werden. Jetzt fortfahren?",
                )) return;
                void runAction("/api/mailbox/microsoft/sync", "");
              }}
              className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Jetzt synchronisieren
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Microsoft-Postfach wirklich trennen?")) {
                  void runAction(
                    "/api/mailbox/microsoft/disconnect",
                    "Postfach getrennt. Um den Zugriff vollständig zu widerrufen, entferne Velto Scope zusätzlich in deinem Microsoft-Konto.",
                  );
                }
              }}
              className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Postfach trennen
            </button>
          </div>
        </>
      ) : (
        <Link
          href="/api/mailbox/microsoft/connect"
          className="mt-4 inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
        >
          Microsoft-Postfach verbinden
        </Link>
      )}
      {message && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700"
        >
          {message}
        </p>
      )}
    </div>
  );
}
