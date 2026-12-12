import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { isOrderCurrencyDefaultAvailable } from "@/lib/region";
import { isValidTimezone, supportedCurrencies, supportedTimezones } from "@/lib/region-schema";
import { updateOrganizationRegion } from "@/lib/region-update";
import { createAdminClient } from "@/lib/supabase/admin";
import { MicrosoftMailboxControls } from "@/components/email/microsoft-mailbox-controls";
import { AccountEmailForm } from "@/components/settings/account-email-form";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { isMicrosoftMailboxConfigured } from "@/modules/email/microsoft-mailbox-security";

async function saveRegion(formData: FormData) {
  "use server";

  const { supabase, organizationId, role } = await requireOrganization();
  let result: Awaited<ReturnType<typeof updateOrganizationRegion>>;
  try {
    result = await updateOrganizationRegion(
      role,
      organizationId,
      { currency: formData.get("currency"), timezone: formData.get("timezone") },
      {
        async getCurrency(id) {
          const { data, error } = await supabase.from("organizations")
            .select("currency").eq("id", id).maybeSingle();
          if (error) console.error("Could not load organization currency", { code: error.code });
          return error ? null : data?.currency ?? null;
        },
        isCurrencyDefaultReady: () => isOrderCurrencyDefaultAvailable(supabase),
        async update(id, values) {
          const { data, error } = await supabase.from("organizations")
            .update(values).eq("id", id).select("id").maybeSingle();
          if (error) console.error("Could not save organization region", { code: error.code });
          return !error && Boolean(data);
        },
      },
    );
  } catch {
    console.error("Could not save organization region configuration");
    result = "error";
  }
  if (result === "saved") revalidatePath("/", "layout");
  redirect(`/settings?region=${result}#region`);
}

async function saveInboundAddress(formData: FormData) {
  "use server";

  const rawAddress = String(formData.get("inbound_email_address") ?? "")
    .trim()
    .toLowerCase();
  const { supabase, organizationId, role } = await requireOrganization();

  if (role !== "owner") {
    redirect("/settings?inbound=forbidden");
  }

  if (rawAddress) {
    const parsedAddress = z.string().email().max(320).safeParse(rawAddress);
    if (!parsedAddress.success) {
      redirect("/settings?inbound=invalid");
    }
  }

  const { error } = await supabase
    .from("organizations")
    .update({ inbound_email_address: rawAddress || null })
    .eq("id", organizationId);

  if (error?.code === "23505") {
    redirect("/settings?inbound=exists");
  }
  if (error) {
    throw new Error(
      `Empfangsadresse konnte nicht gespeichert werden (${error.code}).`,
    );
  }

  revalidatePath("/settings");
  redirect("/settings?inbound=saved");
}

async function saveExternalAiConsent(formData: FormData) {
  "use server";

  const { supabase, organizationId, role } = await requireOrganization();
  if (role !== "owner") {
    redirect("/settings?ai=forbidden");
  }

  const enabled = formData.get("external_ai_processing_consent") === "on";
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    redirect("/settings?ai=login");
  }

  const { error } = await supabase
    .from("organizations")
    .update({
      external_ai_processing_consent: enabled,
      external_ai_processing_consent_at: enabled
        ? new Date().toISOString()
        : null,
      external_ai_processing_consent_by: enabled ? user.id : null,
    })
    .eq("id", organizationId);

  if (error?.code === "42703" || error?.code === "PGRST204") {
    redirect("/settings?ai=migration");
  }
  if (error) {
    console.error("Could not save organization AI consent", {
      code: error.code,
    });
    throw new Error("Die KI-Freigabe konnte nicht gespeichert werden.");
  }

  revalidatePath("/settings");
  revalidatePath("/inbox");
  redirect("/settings?ai=saved");
}

async function saveWorkReportAiConsent(formData: FormData) {
  "use server";

  const { supabase, organizationId, role, user } = await requireOrganization();
  if (role !== "owner") redirect("/settings?reportAi=forbidden#report-ai");
  const enabled = formData.get("external_work_report_ai_consent") === "on";
  const { data, error } = await supabase.from("organizations").update({
    external_work_report_ai_consent: enabled,
    external_work_report_ai_consent_at: enabled ? new Date().toISOString() : null,
    external_work_report_ai_consent_by: enabled ? user.id : null,
  }).eq("id", organizationId).select("id").maybeSingle();
  if (error?.code === "42703" || error?.code === "PGRST204") {
    redirect("/settings?reportAi=migration#report-ai");
  }
  if (error || !data) {
    console.error("Could not save work report AI consent", { code: error?.code });
    redirect("/settings?reportAi=error#report-ai");
  }
  revalidatePath("/settings");
  revalidatePath("/work-reports");
  redirect("/settings?reportAi=saved#report-ai");
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ inbound?: string; mailbox?: string; ai?: string; region?: string; reportAi?: string }>;
}) {
  const { supabase, organizationId, role, user } = await requireOrganization();
  const { inbound, mailbox: mailboxStatus, ai, region, reportAi } = await searchParams;
  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select(
      "name,slug,email,phone,address,currency,timezone,inbound_email_address,external_ai_processing_consent,external_ai_processing_consent_at",
    )
    .eq("id", organizationId)
    .maybeSingle();

  if (organizationError) {
    console.error("Could not load organization settings", {
      code: organizationError.code,
    });
    throw new Error(
      organizationError.code === "42703" || organizationError.code === "PGRST204"
        ? "Die KI-Freigabe fehlt. Führe zuerst Migration 018_external_ai_consent_and_jobs.sql aus."
        : "Unternehmenseinstellungen konnten nicht geladen werden.",
    );
  }
  if (!organization) throw new Error("Die Unternehmenseinstellungen konnten nicht geladen werden.");
  const { data: reportAiConsent, error: reportAiError } = await supabase.from("organizations")
    .select("external_work_report_ai_consent,external_work_report_ai_consent_at")
    .eq("id", organizationId).maybeSingle();
  const reportAiMigrationMissing = reportAiError?.code === "42703" || reportAiError?.code === "PGRST204";
  const reportAiLookupFailed = Boolean((reportAiError && !reportAiMigrationMissing) || (!reportAiError && !reportAiConsent));
  if (reportAiLookupFailed) {
    console.error("Could not load work report AI consent", { code: reportAiError?.code });
  }
  const validTimezone = isValidTimezone(organization.timezone);
  const timezone = validTimezone ? organization.timezone : "UTC";
  const currencyDefaultReady = await isOrderCurrencyDefaultAvailable(supabase);

  const canManageMailbox = ["owner", "admin"].includes(role);
  const mailboxReady = canManageMailbox && isMicrosoftMailboxConfigured();
  let mailboxes: Array<{
    id: string;
    mailbox_email: string;
    last_synced_at: string | null;
    auto_sync_enabled: boolean;
    last_sync_error: string | null;
  }> = [];
  let mailboxSetupError = "";
  if (mailboxReady) {
    const { data: mailboxRows, error } = await createAdminClient()
      .from("email_mailboxes")
      .select("id,mailbox_email,last_synced_at,auto_sync_enabled,last_sync_error")
      .eq("organization_id", organizationId)
      .eq("provider", "microsoft_graph")
      .is("disconnected_at", null)
      .order("created_at");
    if (["42P01", "PGRST205", "42703", "PGRST204"].includes(error?.code ?? "")) {
      mailboxSetupError =
        "Führe zuerst die Postfachmigrationen 012 bis 040 in Supabase aus.";
    } else if (error) {
      console.error("Could not load Microsoft mailbox status", {
        code: error.code,
      });
      throw new Error("Der Microsoft-Postfachstatus konnte nicht geladen werden.");
    } else {
      mailboxes = mailboxRows ?? [];
    }
  }

  const mailboxMessages: Record<string, string> = {
    connected: "Microsoft-Postfach wurde verbunden.",
    configuration:
      "Die Microsoft-Postfachfunktion ist nicht vollständig konfiguriert.",
    forbidden: "Nur Owner und Admins dürfen ein Postfach verbinden.",
    login: "Bitte melde dich erneut an, um das Postfach zu verbinden.",
    consent_denied: "Die Microsoft-Zustimmung wurde abgebrochen.",
    state_error: "Die OAuth-Prüfung ist abgelaufen. Bitte starte erneut.",
    oauth_error:
      "Microsoft konnte das Postfach nicht autorisieren. Prüfe App-Registrierung und Berechtigungen.",
    database_error:
      "Die Verbindung konnte nicht gespeichert werden. Prüfe Migration 012.",
  };

  return (
    <div className="p-5 md:p-8">
      <h1 className="text-2xl font-semibold">Einstellungen</h1>
      <p className="mt-2 text-sm text-slate-500">Konto, Unternehmen und Integrationen verwalten.</p>
      <nav aria-label="Einstellungskategorien" className="mt-5 flex max-w-4xl flex-wrap gap-2">
        {[
          ["account", "Konto"], ["security", "Sicherheit"], ["appearance", "Darstellung"],
          ["region", "Region"], ["company", "Unternehmen"], ["external-ai", "E-Mail-KI"],
          ["report-ai", "Berichts-KI"], ["inbound", "E-Mail-Eingang"], ["mailbox", "Microsoft-Postfach"],
        ].map(([id, label]) => <a key={id} href={`#${id}`} className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">{label}</a>)}
      </nav>
      {!validTimezone && (
        <p role="alert" className="mt-4 max-w-2xl rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Die gespeicherte Zeitzone ist ungültig. Zeitangaben werden hier vorübergehend in UTC angezeigt; bitte korrigiere die Regionseinstellungen.
        </p>
      )}
      <section id="account" className="mt-7 max-w-2xl rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Konto</h2>
        <p className="mt-3 text-sm text-slate-700">Aktuelle E-Mail-Adresse: {user.email ?? "Nicht verfügbar"}</p>
        {user.new_email && (
          <p className="mt-2 text-sm text-amber-800">E-Mail-Änderung zu {user.new_email} wartet auf Bestätigung.</p>
        )}
        {user.email && !user.is_anonymous && <AccountEmailForm currentEmail={user.email} />}
        <p className="mt-5 text-sm text-slate-500">
          Das Passwort wird über einen bestätigten E-Mail-Link geändert.
        </p>
        <Link href="/forgot-password" className="mt-2 inline-block text-sm font-medium text-slate-700 underline">
          Passwort ändern
        </Link>
      </section>
      <section id="security" className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Sicherheit und Sitzungen</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div><dt className="text-slate-500">Aktuelle Sitzung</dt><dd>Angemeldet</dd></div>
          <div><dt className="text-slate-500">Letzte Kontoanmeldung</dt><dd>{formatDateTime(user.last_sign_in_at, timezone)}</dd></div>
          <div><dt className="text-slate-500">E-Mail-Bestätigung</dt><dd>{user.email_confirmed_at ? "Bestätigt" : "Nicht bestätigt"}</dd></div>
        </dl>
        <p className="mt-4 text-sm text-slate-500">
          Eine Übersicht weiterer aktiver Sitzungen ist über die vorhandene Supabase-Client-API nicht verfügbar.
          API-Schlüsselverwaltung ist nicht eingerichtet.
        </p>
      </section>
      <section id="appearance" className="mt-7 max-w-2xl rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Darstellung</h2>
        <p className="mt-2 text-sm text-slate-500">
          Schalte zwischen hellem und dunklem Dashboard um. Die Auswahl wird in diesem Browser gespeichert.
        </p>
        <div className="mt-4"><ThemeToggle /></div>
      </section>
      <section id="region" className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Region</h2>
        <p className="mt-2 text-sm text-slate-500">
          Diese Einstellungen gelten für das Unternehmen. Die Währung gilt für neue Aufträge;
          bestehende Aufträge und Rechnungen werden nicht umgerechnet oder geändert. Die Zeitzone betrifft nur die Anzeige.
        </p>
        {!currencyDefaultReady && (
          <p role="status" className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Für eine neue Unternehmenswährung außer EUR muss Migration 025_organization_order_currency.sql
            zunächst auf der verwendeten Datenbank ausgeführt werden. Bis dahin verwenden neue Aufträge weiterhin EUR.
          </p>
        )}
        {region === "saved" && <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Regionseinstellungen gespeichert.</p>}
        {region === "invalid" && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Bitte wähle eine unterstützte Währung und Zeitzone.</p>}
        {region === "forbidden" && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Nur der Owner darf die Regionseinstellungen ändern.</p>}
        {region === "migration" && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Die Währung wurde nicht geändert. Migration 025 muss zuerst ausgeführt werden.</p>}
        {region === "error" && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Die Regionseinstellungen konnten nicht gespeichert werden.</p>}
        {role === "owner" ? (
          <form action={saveRegion} className="mt-4 space-y-4">
            <label className="block text-sm font-medium">
              Unternehmenswährung
              <select name="currency" defaultValue={organization.currency} className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3">
                {!supportedCurrencies.some((currency) => currency === organization.currency) && <option value={organization.currency} disabled>{organization.currency} (nicht unterstützt)</option>}
                {supportedCurrencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Zeitzone für die Anzeige
              <select name="timezone" defaultValue={organization.timezone} className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3">
                {!supportedTimezones.some((zone) => zone === organization.timezone) && <option value={organization.timezone} disabled>{organization.timezone} (nicht unterstützt)</option>}
                {supportedTimezones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
              </select>
            </label>
            <button type="submit" className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800">Region speichern</button>
          </form>
        ) : (
          <p className="mt-4 text-sm text-slate-500">Währung: {organization.currency} · Zeitzone: {organization.timezone}. Nur der Owner kann diese Einstellungen ändern.</p>
        )}
      </section>
      <section id="company" className="mt-7 max-w-2xl rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Unternehmen</h2>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Name</dt>
            <dd className="mt-1">{organization?.name ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Schlüssel</dt>
            <dd className="mt-1">{organization?.slug ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Währung</dt>
            <dd className="mt-1">{organization?.currency ?? "EUR"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Zeitzone</dt>
            <dd className="mt-1">{organization?.timezone ?? "Europe/Berlin"}</dd>
          </div>
        </dl>
        {role !== "owner" && (
          <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
            Unternehmensdaten können nur durch den Owner geändert werden.
          </p>
        )}
      </section>

      <section id="external-ai" className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Externe KI-Analyse</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Bei aktivierter Freigabe übermittelt Velto neu eingehende E-Mail-
          Absenderadresse, Betreff und Klartext an OpenRouter zur Analyse.
          HTML-Nachrichten werden dazu in Text umgewandelt; Nachrichten über
          10.000 Zeichen werden nicht übertragen und als fehlgeschlagen angezeigt.
          Anhänge sowie Kunden- und Einsatzortdaten werden nicht übertragen.
          Aufträge und Antworten werden niemals automatisch freigegeben,
          angelegt oder versendet. Die Freigabe ist standardmäßig deaktiviert.
        </p>
        {ai === "saved" && (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            KI-Freigabe wurde aktualisiert.
          </p>
        )}
        {ai === "forbidden" && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Nur der Owner darf die externe KI-Freigabe ändern.
          </p>
        )}
        {ai === "login" && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Bitte melde dich erneut an, um die Freigabe zu ändern.
          </p>
        )}
        {ai === "migration" && (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Führe zuerst Migration 018_external_ai_consent_and_jobs.sql aus.
          </p>
        )}
        {role === "owner" ? (
          <form action={saveExternalAiConsent} className="mt-5 space-y-3">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="external_ai_processing_consent"
                defaultChecked={organization?.external_ai_processing_consent ?? false}
                className="mt-1"
              />
              <span>
                Ich erteile als Owner die Organisationsfreigabe zur Übermittlung
                der genannten E-Mail-Daten an OpenRouter. Ich kann diese Freigabe
                jederzeit widerrufen.
              </span>
            </label>
            {organization?.external_ai_processing_consent_at && (
              <p className="text-xs text-slate-500">
                Zuletzt aktiviert:{" "}
                {formatDateTime(organization.external_ai_processing_consent_at, timezone)}
              </p>
            )}
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
            >
              KI-Freigabe speichern
            </button>
          </form>
        ) : (
          <p className="mt-4 text-sm text-slate-500">
            Status:{" "}
            {organization?.external_ai_processing_consent
              ? "Für dieses Unternehmen freigegeben."
              : "Nicht freigegeben."}{" "}
            Nur der Owner kann diese Einstellung ändern.
          </p>
        )}
      </section>

      <section id="report-ai" className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">KI für Arbeitsbericht-Notizen</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Getrennte Freigabe für die manuelle Übermittlung eingegebener Berichtsnotizen an OpenRouter.
          Notizen können Kundendaten enthalten. Fotos, Sprachnachrichten und bestehende Akten werden nicht übertragen.
          Vor der Freigabe bitte Anbieter, Rechtsgrundlage und Verträge prüfen. Vorschläge müssen geprüft werden und werden nicht automatisch gespeichert.
        </p>
        {reportAiMigrationMissing || reportAi === "migration" ? (
          <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Für diese Funktion muss Migration 030_work_report_ai_consent.sql manuell angewendet werden.</p>
        ) : reportAiLookupFailed ? (
          <p role="alert" className="mt-4 text-sm text-red-700">Die KI-Freigabe für Arbeitsberichte konnte nicht geladen werden.</p>
        ) : role === "owner" ? (
          <form action={saveWorkReportAiConsent} className="mt-4 space-y-3">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="external_work_report_ai_consent" defaultChecked={reportAiConsent?.external_work_report_ai_consent ?? false} className="mt-1" />
              <span>Ich erteile die Organisationsfreigabe für die ausdrücklich angeforderten Berichtsnotizen. Ich kann sie jederzeit widerrufen.</span>
            </label>
            {reportAiConsent?.external_work_report_ai_consent_at && <p className="text-xs text-slate-500">Zuletzt aktiviert: {formatDateTime(reportAiConsent.external_work_report_ai_consent_at, timezone)}</p>}
            <button type="submit" className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white">Berichts-KI-Freigabe speichern</button>
          </form>
        ) : <p className="mt-4 text-sm text-slate-500">Status: {reportAiConsent?.external_work_report_ai_consent ? "Freigegeben" : "Nicht freigegeben"}. Nur der Owner kann die Freigabe ändern.</p>}
        {reportAi === "saved" && <p role="status" className="mt-3 text-sm text-emerald-700">Die Freigabe wurde gespeichert.</p>}
        {(reportAi === "error" || reportAi === "forbidden") && <p role="alert" className="mt-3 text-sm text-red-700">Die Freigabe konnte nicht gespeichert werden. Nur Owner dürfen sie ändern.</p>}
      </section>

      <section id="inbound" className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">E-Mail-Eingang</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Trage die eindeutige Empfangsadresse ein, die du im Postmark-Inbound-
          Server auf dieses Unternehmen routest. Eine Adresse hier einzutragen
          richtet DNS oder Postmark nicht automatisch ein.
        </p>
        {inbound === "saved" && (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            Empfangsadresse gespeichert.
          </p>
        )}
        {inbound === "exists" && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Diese Empfangsadresse ist bereits einem anderen Unternehmen
            zugeordnet.
          </p>
        )}
        {inbound === "invalid" && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Bitte gib eine gültige E-Mail-Adresse ein.
          </p>
        )}
        {inbound === "forbidden" && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Nur der Owner darf die Empfangsadresse ändern.
          </p>
        )}
        {role === "owner" ? (
          <form action={saveInboundAddress} className="mt-5 space-y-3">
            <label className="block text-sm font-medium">
              Empfangsadresse
              <input
                name="inbound_email_address"
                type="email"
                defaultValue={organization?.inbound_email_address ?? ""}
                placeholder="firma@inbox.velto.de"
                className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3"
              />
            </label>
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
            >
              Empfangsadresse speichern
            </button>
          </form>
        ) : (
          <p className="mt-4 text-sm text-slate-500">
            Aktuelle Adresse: {organization?.inbound_email_address ?? "Noch nicht eingerichtet"}
          </p>
        )}
      </section>

      <section id="mailbox" className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">E-Mail-Verbindungen</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Owner und Admins können Microsoft-Postfächer verbinden und den Abruf verwalten.
          Antworten werden nur nach ausdrücklicher Freigabe und Versandbestätigung gesendet.
        </p>
        {mailboxStatus && mailboxMessages[mailboxStatus] && (
          <p className="mt-4 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
            {mailboxMessages[mailboxStatus]}
          </p>
        )}
        {mailboxSetupError ? (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {mailboxSetupError}
          </p>
        ) : (
          canManageMailbox && (mailboxes.length ? (
            <>
              {mailboxes.map((mailbox) => (
                <MicrosoftMailboxControls
                  key={mailbox.id}
                  ready={mailboxReady}
                  mailboxId={mailbox.id}
                  mailboxEmail={mailbox.mailbox_email}
                  lastSyncedAt={mailbox.last_synced_at}
                  autoSyncEnabled={mailbox.auto_sync_enabled}
                  lastSyncError={mailbox.last_sync_error}
                  timezone={timezone}
                />
              ))}
              <Link href="/api/mailbox/microsoft/connect" className="mt-5 inline-flex h-10 items-center rounded-lg border border-slate-300 px-4 text-sm font-medium">
                Weiteres Microsoft-Postfach verbinden
              </Link>
            </>
          ) : (
            <MicrosoftMailboxControls
              ready={mailboxReady}
              mailboxId={null}
              mailboxEmail={null}
              lastSyncedAt={null}
              autoSyncEnabled={false}
              lastSyncError={null}
              timezone={timezone}
            />
          ))
        )}
        {!canManageMailbox && (
          <p className="mt-4 text-sm text-slate-500">
            Nur Owner und Admins können ein Microsoft-Postfach verwalten.
          </p>
        )}
      </section>
    </div>
  );
}
