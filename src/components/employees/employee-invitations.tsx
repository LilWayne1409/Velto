"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";

export type EmployeeInvitationView = {
  id: string;
  email: string;
  displayName: string;
  expiresAt: string;
  acceptedAt: string | null;
};

export function EmployeeInvitations({
  initialInvitations,
  timezone,
}: {
  initialInvitations: EmployeeInvitationView[];
  timezone: string;
}) {
  const [invitations, setInvitations] = useState(initialInvitations);
  const [invitationLink, setInvitationLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function createInvitation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError(null);
    setNotice(null);
    setInvitationLink("");

    const formData = new FormData(form);
    try {
      const response = await fetch("/api/employee-invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          displayName: formData.get("displayName"),
        }),
      });
      const result = (await response.json()) as {
        id?: string;
        token?: string;
        expiresAt?: string;
        error?: string;
      };
      if (!response.ok || !result.id || !result.token || !result.expiresAt) {
        throw new Error(result.error ?? "Die Einladung konnte nicht erstellt werden.");
      }

      const { id, token, expiresAt } = result;
      const link = new URL(
        `/register#invite=${encodeURIComponent(token)}`,
        window.location.origin,
      ).toString();
      setInvitationLink(link);
      setInvitations((current) => [
        {
          id,
          email: String(formData.get("email")),
          displayName: String(formData.get("displayName")),
          expiresAt,
          acceptedAt: null,
        },
        ...current,
      ]);
      form.reset();
      setNotice("Einladung erstellt. Teile den Link innerhalb von 7 Tagen.");
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Die Einladung konnte nicht erstellt werden.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitationLink() {
    try {
      await navigator.clipboard.writeText(invitationLink);
      setNotice("Einladungslink kopiert.");
    } catch {
      setError(
        "Automatisches Kopieren ist nicht verfügbar. Markiere und kopiere den Link aus dem Feld.",
      );
    }
  }

  async function revokeInvitation(invitationId: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/employee-invitations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invitationId }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Die Einladung konnte nicht widerrufen werden.");
      }
      setInvitations((current) =>
        current.filter((invitation) => invitation.id !== invitationId),
      );
      setNotice("Einladung widerrufen.");
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Die Einladung konnte nicht widerrufen werden.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-7 max-w-3xl rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold">Mitarbeiter einladen</h2>
      <p className="mt-1 text-sm text-slate-600">
        Erstellt einen einmaligen Link für 7 Tage. Den Link teilst du selbst;
        Velto sendet keine E-Mail.
      </p>
      <form
        onSubmit={createInvitation}
        className="mt-5 grid gap-4 sm:grid-cols-2"
      >
        <label className="text-sm font-medium">
          Name *
          <input
            name="displayName"
            required
            minLength={2}
            maxLength={100}
            className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
          />
        </label>
        <label className="text-sm font-medium">
          E-Mail-Adresse *
          <input
            name="email"
            type="email"
            required
            maxLength={254}
            className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
          />
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Wird erstellt..." : "Einladungslink erstellen"}
          </Button>
        </div>
      </form>

      {invitationLink && (
        <div className="mt-4 rounded-lg bg-emerald-50 p-4">
          <label className="block text-sm font-medium text-emerald-950">
            Einladungslink
            <input
              readOnly
              value={invitationLink}
              onFocus={(event) => event.currentTarget.select()}
              className="mt-2 h-10 w-full rounded-lg border border-emerald-200 bg-white px-3 text-sm"
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            className="mt-3"
            onClick={copyInvitationLink}
            disabled={busy}
          >
            Link kopieren
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      {invitations.length > 0 && (
        <div className="mt-6 border-t border-slate-100 pt-4">
          <h3 className="font-medium">Einladungen</h3>
          <ul className="mt-2 divide-y divide-slate-100">
            {invitations.map((invitation) => {
              const accepted = invitation.acceptedAt !== null;
              return (
                <li
                  key={invitation.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">{invitation.displayName}</p>
                    <p className="text-slate-500">{invitation.email}</p>
                    <p className="text-xs text-slate-500">
                      {accepted
                        ? "Angenommen"
                        : `Ausstehend · gültig bis ${formatDate(invitation.expiresAt, timezone)}`}
                    </p>
                  </div>
                  {!accepted && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => revokeInvitation(invitation.id)}
                    >
                      Widerrufen
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
