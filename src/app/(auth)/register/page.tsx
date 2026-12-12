"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordField } from "@/components/auth/password-field";
import styles from "@/components/auth/auth.module.css";
import publicStyles from "@/components/landing/public.module.css";

const organizationSchema = z.object({
  organization: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, "Nur Kleinbuchstaben, Zahlen und Bindestriche"),
  name: z.string().trim().min(2).max(100).optional(),
});

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72),
});

const invitationTokenSchema = z
  .string()
  .min(32)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);

const invitationInfoSchema = z.object({
  email: z.string().email(),
  display_name: z.string(),
  organization_name: z.string(),
  expires_at: z.string(),
});

function invitationErrorMessage(error: { code?: string; message: string }) {
  if (error.code === "PGRST202") {
    return "Die Einladungsfunktion fehlt noch. Führe supabase/migrations/008_employee_invitations.sql in deinem Supabase-Projekt aus.";
  }
  return error.message;
}

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const [sessionState, setSessionState] = useState<
    "checking" | "authenticated" | "anonymous"
  >("checking");
  const [sessionEmail, setSessionEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [invitationInfo, setInvitationInfo] = useState<
    z.infer<typeof invitationInfoSchema> | null
  >(null);

  useEffect(() => {
    let active = true;

    async function checkSessionAndInvitation() {
      try {
        const supabase = createClient();
        const hashToken = new URLSearchParams(
          window.location.hash.slice(1),
        ).get("invite");
        const queryToken = new URLSearchParams(window.location.search).get(
          "invite",
        );
        const token = hashToken ?? queryToken ?? "";
        if (token && active) setInviteToken(token);

        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!active) return;

        if (session) {
          setSessionEmail(session.user.email ?? "");
          setDisplayName(
            typeof session.user.user_metadata.display_name === "string"
              ? session.user.user_metadata.display_name
              : "",
          );
        }

        if (token) {
          const parsedToken = invitationTokenSchema.safeParse(token);
          if (!parsedToken.success) {
            setError("Der Einladungslink ist ungültig oder unvollständig.");
          } else {
            const { data, error: invitationError } = await supabase.rpc(
              "get_employee_invitation",
              { p_invitation_token: parsedToken.data },
            );
            if (!active) return;

            if (invitationError) {
              setError(invitationErrorMessage(invitationError));
            } else {
              const parsedInfo = invitationInfoSchema.safeParse(data?.[0]);
              if (!parsedInfo.success) {
                setError("Der Einladungslink ist ungültig, abgelaufen oder bereits angenommen.");
              } else {
                setInvitationInfo(parsedInfo.data);
              }
            }
          }
        }

        setSessionState(session ? "authenticated" : "anonymous");
      } catch (caughtError) {
        if (!active) return;
        setError(
          caughtError instanceof Error
            ? caughtError.message
            : "Die Anmeldung konnte nicht geprüft werden.",
        );
        setSessionState("anonymous");
      }
    }

    void checkSessionAndInvitation();
    return () => {
      active = false;
    };
  }, []);

  function finishRequest() {
    submitting.current = false;
    setLoading(false);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);

    try {
      const supabase = createClient();
      const {
        data: { session: existingSession },
      } = await supabase.auth.getSession();
      let session = existingSession;

      if (inviteToken) {
        const parsedToken = invitationTokenSchema.safeParse(inviteToken);
        if (!parsedToken.success || !invitationInfo) {
          setError("Der Einladungslink ist ungültig oder abgelaufen.");
          finishRequest();
          return;
        }

        if (!session) {
          const credentials = credentialsSchema.safeParse({
            email: invitationInfo.email,
            password: form.get("password"),
          });
          if (!credentials.success) {
            setError(
              credentials.error.issues[0]?.message ??
                "Bitte gib ein Passwort mit mindestens 8 Zeichen ein.",
            );
            finishRequest();
            return;
          }

          const { data, error: signUpError } = await supabase.auth.signUp({
            email: credentials.data.email,
            password: credentials.data.password,
          });
          if (signUpError || !data.user) {
            setError(signUpError?.message ?? "Registrierung fehlgeschlagen.");
            finishRequest();
            return;
          }

          session = data.session;
          if (!session) {
            setNotice(
              "Dein Konto wurde erstellt. Falls Supabase eine E-Mail-Bestätigung verlangt, bestätige zuerst deine Adresse und melde dich danach über den Einladungslink an.",
            );
            finishRequest();
            return;
          }
        }

        const { error: acceptError } = await supabase.rpc(
          "accept_employee_invitation",
          { p_invitation_token: parsedToken.data },
        );
        if (acceptError) {
          setError(invitationErrorMessage(acceptError));
          finishRequest();
          return;
        }

        router.replace("/dashboard");
        router.refresh();
        return;
      }

      const organizationValues = organizationSchema.safeParse({
        organization: form.get("organization"),
        slug: form.get("slug"),
        name: form.get("name"),
      });

      if (!organizationValues.success) {
        setError(
          organizationValues.error.issues[0]?.message ?? "Ungültige Eingaben.",
        );
        finishRequest();
        return;
      }

      if (!session) {
        const credentials = credentialsSchema.safeParse({
          email: form.get("email"),
          password: form.get("password"),
        });

        if (!credentials.success) {
          setError(
            credentials.error.issues[0]?.message ??
              "Bitte E-Mail und Passwort prüfen.",
          );
          finishRequest();
          return;
        }

        const { data, error: signUpError } = await supabase.auth.signUp({
          email: credentials.data.email,
          password: credentials.data.password,
          options: {
            data: {
              display_name: organizationValues.data.name,
              organization_name: organizationValues.data.organization,
              organization_slug: organizationValues.data.slug,
            },
          },
        });

        if (signUpError || !data.user) {
          setError(signUpError?.message ?? "Registrierung fehlgeschlagen.");
          finishRequest();
          return;
        }

        session = data.session;
        if (!session) {
          const alreadyRegistered = data.user.identities?.length === 0;
          setError(
            alreadyRegistered
              ? "Diese E-Mail ist bereits registriert. Melde dich an und vervollständige anschließend hier die Unternehmensregistrierung."
              : "Dein Konto wurde angelegt. Bitte bestätige zuerst deine E-Mail, melde dich danach an und vervollständige hier die Unternehmensregistrierung.",
          );
          finishRequest();
          return;
        }
      }

      const { error: organizationError } = await supabase.rpc(
        "create_initial_organization",
        {
          organization_name: organizationValues.data.organization,
          organization_slug: organizationValues.data.slug,
          display_name:
            organizationValues.data.name ||
            (typeof session.user.user_metadata.display_name === "string"
              ? session.user.user_metadata.display_name
              : null),
        },
      );

      if (organizationError) {
        if (
          organizationError.code === "P0001" &&
          organizationError.message.includes("bereits eine Organisation")
        ) {
          const { data: membership, error: membershipError } = await supabase
            .from("organization_members")
            .select("organization_id")
            .eq("user_id", session.user.id)
            .eq("is_active", true)
            .limit(1)
            .maybeSingle();

          if (membershipError) {
            setError(
              membershipError.code === "42501"
                ? "Supabase verweigert den Lesenzugriff auf deine Membership. Führe supabase/migrations/003_authenticated_table_grants.sql im SQL Editor aus."
                : `Die vorhandene Unternehmenszuordnung konnte nicht geprüft werden (Fehler ${membershipError.code}).`,
            );
          } else if (membership) {
            router.replace("/dashboard");
            router.refresh();
            return;
          } else {
            setError(
              "Die Datenbank findet bereits eine Unternehmenszuordnung, aber sie ist für dein Konto nicht sichtbar. Bitte prüfe die Membership-RLS-Policy in Supabase.",
            );
          }
          finishRequest();
          return;
        }

        if (
          organizationError.code === "P0001" &&
          organizationError.message.includes("Nicht angemeldet")
        ) {
          setError(
            "Supabase erkennt keine aktive Anmeldung. Bitte melde dich ab und erneut an, bevor du das Unternehmen anlegst.",
          );
          finishRequest();
          return;
        }

        if (organizationError.code === "PGRST202") {
          setError(
            "Die Datenbankfunktion fehlt. Führe zuerst supabase/migrations/001_initial_schema.sql in deinem Supabase-Projekt aus.",
          );
        } else if (organizationError.code === "23505") {
          setError(
            "Dieser Organisations-Schlüssel ist bereits vergeben. Bitte wähle einen anderen.",
          );
        } else {
          setError(
            `Das Unternehmen konnte nicht angelegt werden${organizationError.code ? ` (Fehler ${organizationError.code})` : ""}.`,
          );
        }
        finishRequest();
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Die Registrierung konnte nicht gestartet werden.",
      );
      finishRequest();
    }
  }

  const invitationLoginHref = inviteToken
    ? `/login#invite=${encodeURIComponent(inviteToken)}`
    : "/login";

  return (
    <AuthShell variant="register">
      <form onSubmit={submit}>
        <p className={publicStyles.eyebrow}>Registrierung</p>
        <h1 className={`${publicStyles.sectionTitle} mt-3 text-3xl font-semibold`}>
          {inviteToken
            ? sessionState === "authenticated"
              ? "Einladung annehmen"
              : "Mitarbeiterkonto erstellen"
            : sessionState === "authenticated"
              ? "Unternehmen vervollständigen"
              : "Starte mit mehr Übersicht."}
        </h1>
        <p className={`${publicStyles.muted} mt-3 text-sm leading-6`}>
          {inviteToken
            ? invitationInfo
              ? `Einladung für ${invitationInfo.display_name} zu ${invitationInfo.organization_name} (${invitationInfo.email}).`
              : error ? "Einladung konnte nicht geprüft werden." : "Einladung wird geprüft..."
            : sessionState === "authenticated"
              ? `Dein Konto${sessionEmail ? ` (${sessionEmail})` : ""} ist angemeldet. Lege jetzt das Unternehmen an.`
              : "Erstelle dein Unternehmen und organisiere Kunden, Einsatzorte und Aufträge an einem zentralen Ort. Das erste Konto erhält die Owner-Rolle."}
        </p>
        {error && (
          <p role="alert" className={`${styles.alert} mt-5 text-sm`}>
            {error}
          </p>
        )}
        {notice && (
          <div role="status" className={`${styles.notice} mt-5 text-sm`}>
            <p>{notice}</p>
            <Link
              href={invitationLoginHref}
              className={`${styles.textLink} mt-2 inline-block underline`}
            >
              Zur Anmeldung und Einladung zurückkehren
            </Link>
          </div>
        )}
        {sessionState === "checking" ? (
          <p role="status" className={`${publicStyles.muted} mt-6 text-sm`}>
            Sitzung wird geprüft...
          </p>
        ) : inviteToken ? (
          invitationInfo && (
            <div className="mt-6 space-y-4">
              {sessionState === "authenticated" ? (
                <p className={`${styles.notice} text-sm`}>
                  Angemeldet als {sessionEmail || "unbekanntes Konto"}. Die
                  Einladung ist an {invitationInfo.email} gebunden.
                </p>
              ) : (
                <>
                  <label className={styles.label}>
                    E-Mail-Adresse
                    <input
                      type="email"
                      value={invitationInfo.email}
                      readOnly
                      autoComplete="email"
                      className={styles.input}
                    />
                  </label>
                  <PasswordField id="register-password" autoComplete="new-password" maxLength={72} hint="Mindestens 8, höchstens 72 Zeichen." />
                </>
              )}
            </div>
          )
        ) : (
          <div className="mt-6 space-y-4">
            <label className={styles.label}>
              Firmenname
              <input name="organization" required autoComplete="organization" className={styles.input} />
            </label>
            <label className={styles.label}>
              Organisations-Schlüssel
              <input name="slug" required pattern={"[a-z0-9\\-]+"} placeholder="firma-muster" autoCapitalize="none" spellCheck={false} aria-describedby="slug-hint" className={styles.input} />
              <span id="slug-hint" className={`${publicStyles.muted} mt-2 block text-xs font-normal leading-5`}>Nur Kleinbuchstaben, Zahlen und Bindestriche.</span>
            </label>
            <label className={styles.label}>
              Name
              <input name="name" required defaultValue={displayName} autoComplete="name" className={styles.input} />
            </label>
            {sessionState === "anonymous" && (
              <>
                <label className={styles.label}>
                  E-Mail-Adresse
                  <input name="email" type="email" required autoComplete="email" className={styles.input} />
                </label>
                <PasswordField id="register-password" autoComplete="new-password" maxLength={72} hint="Mindestens 8, höchstens 72 Zeichen." />
              </>
            )}
          </div>
        )}
        {sessionState !== "checking" && (
          <button
            type="submit"
            disabled={
              loading ||
              (Boolean(inviteToken) && !invitationInfo)
            }
            className={`${publicStyles.buttonPrimary} ${styles.submit} mt-6 w-full`}
          >
            {loading
              ? "Wird verarbeitet..."
              : inviteToken
                ? sessionState === "authenticated"
                  ? "Einladung annehmen"
                  : "Konto erstellen und Einladung annehmen"
                : "Unternehmen erstellen"}
          </button>
        )}
        <p className={`${publicStyles.muted} mt-6 text-center text-sm`}>
          Bereits registriert?{" "}
          <Link href={invitationLoginHref} className={styles.textLink}>
            Anmelden
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
