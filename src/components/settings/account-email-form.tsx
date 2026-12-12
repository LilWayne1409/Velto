"use client";

import { useState } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";

const emailSchema = z.string().trim().email().max(254);

export function AccountEmailForm({ currentEmail }: { currentEmail: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const parsed = emailSchema.safeParse(new FormData(form).get("email"));
    if (!parsed.success) {
      setError("Bitte gib eine gültige neue E-Mail-Adresse ein.");
      return;
    }
    if (parsed.data.toLowerCase() === currentEmail?.toLowerCase()) {
      setError("Die neue E-Mail-Adresse entspricht der bisherigen Adresse.");
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user || userData.user.is_anonymous) {
        setError("Bitte melde dich erneut mit einem regulären Konto an.");
        return;
      }
      const { data, error: updateError } = await supabase.auth.updateUser(
        { email: parsed.data },
        { emailRedirectTo: `${window.location.origin}/email-confirm` },
      );
      if (updateError) {
        setError(
          updateError.code === "email_exists"
            ? "Diese E-Mail-Adresse wird bereits verwendet."
            : "Die Änderung konnte nicht angefordert werden. Prüfe deine Sitzung und versuche es erneut.",
        );
        return;
      }
      if (data.user?.new_email?.toLowerCase() !== parsed.data.toLowerCase()) {
        setError("Der ausstehende Bestätigungsvorgang konnte nicht geprüft werden. Prüfe dein Konto, bevor du es erneut versuchst.");
        return;
      }
      form.reset();
      setNotice("Die Änderung wurde angefordert. Bestätige den Link an der neuen Adresse und, falls angefordert, auch an der bisherigen Adresse.");
    } catch {
      setError("Die Änderung konnte nicht angefordert werden. Prüfe deine Verbindung und versuche es erneut.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      <label className="block text-sm font-medium">
        Neue E-Mail-Adresse
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
        />
      </label>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
      <button type="submit" disabled={busy} className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">
        {busy ? "Wird angefordert..." : "E-Mail-Änderung anfordern"}
      </button>
    </form>
  );
}
