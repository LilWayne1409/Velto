"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordField } from "@/components/auth/password-field";
import styles from "@/components/auth/auth.module.css";
import publicStyles from "@/components/landing/public.module.css";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setError("");

    try {
      const form = new FormData(event.currentTarget);
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: String(form.get("email")),
        password: String(form.get("password")),
      });

      if (authError) {
        setError("Anmeldung fehlgeschlagen. Bitte Zugangsdaten prüfen.");
        submitting.current = false;
        setLoading(false);
        return;
      }

      const inviteToken = new URLSearchParams(
        window.location.hash.slice(1),
      ).get("invite");
      router.replace(
        inviteToken
          ? `/register#invite=${encodeURIComponent(inviteToken)}`
          : "/dashboard",
      );
      router.refresh();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Die Anmeldung konnte nicht gestartet werden.",
      );
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <AuthShell variant="login">
      <form onSubmit={submit}>
        <p className={publicStyles.eyebrow}>Anmelden</p>
        <h1 className={`${publicStyles.sectionTitle} mt-3 text-3xl font-semibold`}>Willkommen zurück</h1>
        <p className={`${publicStyles.muted} mt-3 text-sm leading-6`}>Melde dich an und setze deine Arbeit dort fort, wo du aufgehört hast.</p>
        {error && (
          <p role="alert" className={`${styles.alert} mt-5 text-sm`}>
            {error}
          </p>
        )}
        <label className={`${styles.label} mt-7`}>
          E-Mail-Adresse
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className={styles.input}
          />
        </label>
        <div className="mt-4"><PasswordField id="login-password" autoComplete="current-password" /></div>
        <p className="mt-4 text-right text-sm">
          <Link href="/forgot-password" className={styles.textLink}>
            Passwort vergessen?
          </Link>
        </p>
        <button type="submit" disabled={loading} className={`${publicStyles.buttonPrimary} ${styles.submit} mt-6 w-full`}>
          {loading ? "Anmeldung läuft..." : "Anmelden"}
        </button>
        <p className={`${publicStyles.muted} mt-6 text-center text-sm`}>
          Neues Unternehmen?{" "}
          <Link href="/register" className={styles.textLink}>
            Registrieren
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
