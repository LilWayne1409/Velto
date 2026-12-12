"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const passwordSchema = z
  .object({
    password: z.string().min(8).max(72),
    confirmation: z.string(),
  })
  .refine((values) => values.password === values.confirmation, {
    path: ["confirmation"],
    message: "Die Passwörter stimmen nicht überein.",
  });

export default function UpdatePasswordPage() {
  const [checking, setChecking] = useState(true);
  const [ready, setReady] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkRecoverySession() {
      try {
        const supabase = createClient();
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();
        if (!active) return;

        if (sessionError || !session) {
          setError("Der Reset-Link ist ungültig oder abgelaufen. Fordere bitte einen neuen an.");
        } else {
          setReady(true);
        }
      } catch {
        if (active) {
          setError("Der Reset-Link konnte nicht geprüft werden. Fordere bitte einen neuen an.");
        }
      } finally {
        if (active) setChecking(false);
      }
    }

    void checkRecoverySession();
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const formData = new FormData(event.currentTarget);
    const parsed = passwordSchema.safeParse({
      password: formData.get("password"),
      confirmation: formData.get("confirmation"),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Bitte prüfe deine Passworteingabe.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        setReady(false);
        setError("Der Reset-Link ist ungültig oder abgelaufen. Fordere bitte einen neuen an.");
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });
      if (updateError) {
        console.error("Could not update password", { code: updateError.code });
        setError("Das Passwort konnte nicht geändert werden. Prüfe den Reset-Link und versuche es erneut.");
        return;
      }

      setNotice("Dein Passwort wurde erfolgreich geändert.");
      setReady(false);
      setUpdated(true);
    } catch (caughtError) {
      console.error("Password update failed", {
        message: caughtError instanceof Error ? caughtError.message : "unknown",
      });
      setError("Das Passwort konnte nicht geändert werden. Bitte versuche es erneut.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/50"
      >
        <div className="mb-8">
          <div className="mb-5 grid h-11 w-11 place-items-center rounded-xl bg-slate-950 font-bold text-white">
            V
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">Neues Passwort festlegen</h1>
          <p className="mt-1 text-sm text-slate-500">
            Verwende mindestens 8 Zeichen.
          </p>
        </div>
        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {notice}
          </p>
        )}
        {ready && (
          <>
            <label className="block text-sm font-medium text-slate-700">
              Neues Passwort
              <input
                name="password"
                type="password"
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-slate-600"
              />
            </label>
            <label className="mt-4 block text-sm font-medium text-slate-700">
              Passwort wiederholen
              <input
                name="confirmation"
                type="password"
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-slate-600"
              />
            </label>
            <Button type="submit" disabled={loading} className="mt-6 w-full">
              {loading ? "Wird gespeichert..." : "Passwort ändern"}
            </Button>
          </>
        )}
        {checking && <p className="text-sm text-slate-500">Reset-Link wird geprüft...</p>}
        {!checking && !ready && !updated && (
          <Link href="/forgot-password" className="block text-center text-sm font-medium text-slate-900 hover:underline">
            Neuen Reset-Link anfordern
          </Link>
        )}
        {updated && (
          <Link href="/dashboard" className="block text-center text-sm font-medium text-slate-900 hover:underline">
            Zur Übersicht
          </Link>
        )}
        {ready && (
          <p className="mt-5 text-center text-sm text-slate-500">
            <Link href="/login" className="font-medium text-slate-900 hover:underline">
              Zurück zur Anmeldung
            </Link>
          </p>
        )}
      </form>
    </div>
  );
}
