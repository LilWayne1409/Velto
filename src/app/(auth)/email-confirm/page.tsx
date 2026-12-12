"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function EmailConfirmPage() {
  const [status, setStatus] = useState<"checking" | "processed" | "error">("checking");

  useEffect(() => {
    let active = true;
    async function checkConfirmation() {
      const url = new URL(window.location.href);
      const hash = new URLSearchParams(url.hash.slice(1));
      const hasCode = url.searchParams.has("code");
      const hasError = url.searchParams.has("error") || hash.has("error");
      try {
        if (hasError) {
          if (active) setStatus("error");
          return;
        }
        const supabase = createClient();
        const { error } = await supabase.auth.initialize();
        if (active) {
          setStatus(error || (hasCode && new URL(window.location.href).searchParams.has("code")) ? "error" : "processed");
        }
      } catch {
        if (active) setStatus("error");
      } finally {
        window.history.replaceState(window.history.state, "", "/email-confirm");
      }
    }
    void checkConfirmation();
    return () => { active = false; };
  }, []);

  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
        <h1 className="text-2xl font-semibold text-slate-900">E-Mail-Bestätigung</h1>
        {status === "checking" && <p className="mt-4 text-sm text-slate-600">Bestätigung wird geprüft...</p>}
        {status === "processed" && (
          <p role="status" className="mt-4 text-sm text-slate-700">
            Prüfe den Status deiner E-Mail-Adresse in den Einstellungen. Falls du zwei Bestätigungslinks erhalten hast, müssen beide bestätigt werden.
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            Die Bestätigung konnte nicht abgeschlossen werden. Öffne den Link im Browser, in dem du die Änderung angefordert hast, oder fordere sie erneut an.
          </p>
        )}
        <Link href="/settings" className="mt-5 inline-block text-sm font-medium text-slate-900 underline">
          Zu den Einstellungen
        </Link>
      </div>
    </main>
  );
}
