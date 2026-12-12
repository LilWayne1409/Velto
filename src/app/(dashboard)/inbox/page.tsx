import Link from "next/link";
import { Mail, Paperclip } from "lucide-react";
import { requireOrganization } from "@/lib/auth";
import { getOrganizationTimezone } from "@/lib/region";
import { formatDate } from "@/lib/format";
import { DevInboundSimulator } from "@/components/email/dev-inbound-simulator";
import { EmailPriorityBadge, EmailStatusBadge } from "@/components/email/email-badges";

const priorityFilters = ["all", "low", "normal", "high", "urgent"] as const;

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ priority?: string }>;
}) {
  const { supabase, organizationId, role } = await requireOrganization();
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  const { priority: requestedPriority } = await searchParams;
  const canReviewAi = ["owner", "admin"].includes(role);
  const priorityFilter = priorityFilters.includes(
    requestedPriority as (typeof priorityFilters)[number],
  )
    ? requestedPriority!
    : "all";
  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("inbound_email_address")
    .eq("id", organizationId)
    .maybeSingle();

  if (organizationError) {
    console.error("Failed to load inbox routing address", {
      code: organizationError.code,
    });
    throw new Error("Die Inbox-Konfiguration konnte nicht geladen werden.");
  }

  const { data: emails, error } = await supabase
    .from("emails")
    .select("id,from_address,subject,text_body,received_at,processing_status,processing_error,classification,email_attachments!email_attachments_organization_email_fkey(count)")
    .eq("organization_id", organizationId)
    .order("received_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Failed to load email inbox", {
  code: error.code,
  message: error.message,
  details: error.details,
  hint: error.hint,
});
    throw new Error(
      "Der E-Mail-Eingang konnte nicht geladen werden. Prüfe, ob die Migration 004_email_inbox.sql ausgeführt wurde.",
    );
  }

  let priorityByEmail = new Map<string, string>();
  if (canReviewAi && emails?.length) {
    const { data: drafts, error: draftError } = await supabase
      .from("order_drafts")
      .select("email_id,priority")
      .eq("organization_id", organizationId)
      .in(
        "email_id",
        emails.map((email) => email.id),
      );
    if (draftError) {
      console.error("Could not load inbox AI priorities", {
        code: draftError.code,
      });
      throw new Error(
        "KI-Prioritäten konnten nicht geladen werden. Prüfe Migration 006_ai_review_workflow.sql.",
      );
    }
    priorityByEmail = new Map(
      drafts.map((draft) => [draft.email_id, draft.priority]),
    );
  }

  const visibleEmails =
    priorityFilter === "all"
      ? emails ?? []
      : (emails ?? []).filter(
          (email) => priorityByEmail.get(email.id) === priorityFilter,
        );

  return (
    <div className="p-5 md:p-8">
      <div className="mb-7">
        <p className="text-sm text-slate-500">Kommunikation</p>
        <h1 className="mt-1 text-2xl font-semibold">E-Mail-Eingang</h1>
      </div>
      {process.env.NODE_ENV === "development" &&
        ["owner", "admin"].includes(role) && (
          <DevInboundSimulator
            inboundEmailAddress={organization?.inbound_email_address ?? null}
          />
        )}
      {canReviewAi && (
        <form
          method="get"
          className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4"
        >
          <label className="text-sm font-medium">
            KI-Priorität
            <select
              name="priority"
              defaultValue={priorityFilter}
              className="mt-1 block h-10 rounded-lg border border-slate-300 bg-white px-3"
            >
              <option value="all">Alle</option>
              <option value="urgent">Kritisch</option>
              <option value="high">Hoch</option>
              <option value="normal">Normal</option>
              <option value="low">Niedrig</option>
            </select>
          </label>
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
          >
            Filtern
          </button>
        </form>
      )}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {!visibleEmails.length ? (
          <div className="px-5 py-14 text-center">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-500">
              <Mail className="h-5 w-5" />
            </div>
            <p className="font-medium text-slate-800">
              {emails?.length
                ? "Keine E-Mails mit dieser Priorität"
                : "Noch keine E-Mails"}
            </p>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">
              Noch sind keine Nachrichten eingegangen. Im lokalen
              Entwicklungsmodus kannst du oben Test-E-Mails erzeugen. Owner
              und Admins können unter Einstellungen ein Microsoft-Postfach
              verbinden oder Postmark-Inbound konfigurieren.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleEmails.map((email) => {
              const attachmentCount =
                email.email_attachments?.[0]?.count ?? 0;
              const priority = priorityByEmail.get(email.id);
              return (
                <Link
                  key={email.id}
                  href={`/inbox/${email.id}`}
                  className="block px-5 py-4 transition hover:bg-slate-50"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {email.subject}
                      </p>
                      <p className="mt-1 truncate text-sm text-slate-500">
                        {email.from_address}
                      </p>
                      {email.text_body && (
                        <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                          {email.text_body}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs text-slate-500">
                        {formatDate(email.received_at, timezone)}
                      </p>
                      <div className="mt-2">
                        <EmailStatusBadge status={email.processing_status} />
                      </div>
                      {email.processing_error && (
                        <span className="mt-2 block max-w-64 text-xs text-amber-800">
                          {email.processing_error}
                        </span>
                      )}
                      {canReviewAi && (
                        <span className="mt-2 block text-xs font-medium text-slate-500">
                          {priority
                            ? <EmailPriorityBadge priority={priority} />
                            : "Noch nicht analysiert"}
                        </span>
                      )}
                      {attachmentCount > 0 && (
                        <p className="mt-2 flex items-center justify-end gap-1 text-xs text-slate-500">
                          <Paperclip className="h-3 w-3" />
                          {attachmentCount}
                        </p>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
