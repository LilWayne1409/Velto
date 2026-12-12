"use client";

import Link from "next/link";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const emailSchema = z.string().trim().email();

export default function ForgotPasswordPage() {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const formData = new FormData(event.currentTarget);
    const parsedEmail = emailSchema.safeParse(formData.get("email"));
    if (!parsedEmail.success) {
      setError("Bitte gib eine gültige E-Mail-Adresse ein.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        parsedEmail.data,
        { redirectTo: `${window.location.origin}/update-password` },
      );

      if (resetError) {
        console.error("Could not request password reset", {
          code: resetError.code,
        });
        setError("Die Anfrage konnte nicht verarbeitet werden. Bitte versuche es später erneut.");
        return;
      }

      setNotice(
        "Wenn ein Konto zu dieser Adresse gehört, erhältst du eine E-Mail mit den nächsten Schritten.",
      );
    } catch (caughtError) {
      console.error("Password reset request failed", {
        message: caughtError instanceof Error ? caughtError.message : "unknown",
      });
      setError("Die Anfrage konnte nicht verarbeitet werden. Bitte versuche es später erneut.");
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
          <h1 className="text-2xl font-semibold text-slate-900">Passwort zurücksetzen</h1>
          <p className="mt-1 text-sm text-slate-500">
            Wir senden dir einen Link, mit dem du ein neues Passwort festlegen kannst.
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
        <label className="block text-sm font-medium text-slate-700">
          E-Mail
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            maxLength={254}
            className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-slate-600"
          />
        </label>
        <Button type="submit" disabled={loading} className="mt-6 w-full">
          {loading ? "Wird angefragt..." : "Reset-Link anfordern"}
        </Button>
        <p className="mt-5 text-center text-sm text-slate-500">
          <Link href="/login" className="font-medium text-slate-900 hover:underline">
            Zurück zur Anmeldung
          </Link>
        </p>
      </form>
    </div>
  );
}
