"use client";

import { useState } from "react";
import Link from "next/link";
import { refreshNotificationCounts } from "@/components/layout/notification-counts";

type SelectedAttachment = {
  providerAttachmentId: string;
  filename: string;
  mimeType: string;
  byteSize: number;
  contentBase64: string;
};

type SimulationResponse = {
  accepted?: boolean;
  duplicate?: boolean;
  emailId?: string;
  attachmentCount?: number;
  quarantinedAttachmentCount?: number;
  threadMatched?: boolean;
  error?: string;
};

function createId() {
  return globalThis.crypto?.randomUUID() ?? `${Date.now()}-${Math.random()}`;
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)),
    );
  }
  return btoa(binary);
}

export function DevInboundSimulator({
  inboundEmailAddress,
}: {
  inboundEmailAddress: string | null;
}) {
  const [providerMessageId, setProviderMessageId] = useState("");
  const [messageId, setMessageId] = useState("");
  const [inReplyTo, setInReplyTo] = useState("");
  const [sender, setSender] = useState("testkunde@example.test");
  const [recipient, setRecipient] = useState(inboundEmailAddress ?? "");
  const [subject, setSubject] = useState("Lokaler Testauftrag");
  const [text, setText] = useState(
    "Bitte prüfen Sie die Beleuchtung im Treppenhaus.",
  );
  const [attachments, setAttachments] = useState<SelectedAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [lastMessageId, setLastMessageId] = useState("");

  async function loadAttachments(files: FileList | null) {
    if (!files) {
      setAttachments([]);
      return;
    }

    try {
      const selected: SelectedAttachment[] = [];
      let totalBytes = 0;
      for (const [index, file] of Array.from(files).entries()) {
        totalBytes += file.size;
        if (file.size > 20 * 1024 * 1024 || totalBytes > 20 * 1024 * 1024) {
          setMessage("Anhänge dürfen zusammen höchstens 20 MiB groß sein.");
          setAttachments([]);
          return;
        }

        selected.push({
          providerAttachmentId: `mock-file-${index}-${file.name}`,
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          byteSize: file.size,
          contentBase64: toBase64(new Uint8Array(await file.arrayBuffer())),
        });
      }

      setMessage("");
      setAttachments(selected);
    } catch {
      setMessage("Die ausgewählten Anhänge konnten nicht gelesen werden.");
      setAttachments([]);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setResult(null);
    const activeProviderMessageId =
      providerMessageId || `mock-${createId()}`;
    if (!providerMessageId) setProviderMessageId(activeProviderMessageId);
    const activeMessageId = messageId || `<${createId()}@velto.local>`;
    if (!messageId) setMessageId(activeMessageId);

    try {
      const response = await fetch("/api/dev/inbound-email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          providerMessageId: activeProviderMessageId,
          messageId: activeMessageId,
          inReplyTo: inReplyTo || undefined,
          references: inReplyTo ? [inReplyTo] : [],
          from: sender,
          to: [recipient],
          subject,
          text,
          receivedAt: new Date().toISOString(),
          attachments,
        }),
      });

      const data = (await response.json()) as SimulationResponse;
      if (!response.ok) {
        setMessage(data.error ?? "Test-E-Mail konnte nicht verarbeitet werden.");
        return;
      }

      setResult(data);
      refreshNotificationCounts();
      setLastMessageId(activeMessageId);
      setMessage(
        data.duplicate
          ? "Diese Provider-ID war bereits vorhanden: Die Nachricht wurde nicht doppelt angelegt."
          : "Test-E-Mail wurde im Inbox-System verarbeitet.",
      );
    } catch {
      setMessage("Der lokale Mock-Endpunkt ist nicht erreichbar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-6 rounded-xl border border-violet-200 bg-violet-50/60 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
            Nur lokale Entwicklung
          </p>
          <h2 className="mt-1 font-semibold text-slate-900">
            Eingehende Test-E-Mail simulieren
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Kein Postmark-Konto, Domainkauf oder Provider-Secret erforderlich.
            Die Testnachricht durchläuft denselben Routing-, Deduplizierungs-,
            Thread- und Anhangspfad wie echte eingehende E-Mails.
          </p>
        </div>
      </div>

      {!inboundEmailAddress && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Lege zuerst unter Einstellungen eine lokale Empfangsadresse fest
          (beispielsweise `firma@velto.local`).
        </p>
      )}

      <form onSubmit={submit} className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          Provider-Nachrichten-ID (wird beim ersten Senden erzeugt)
          <div className="mt-1 flex gap-2">
            <input
              value={providerMessageId}
              onChange={(event) => setProviderMessageId(event.target.value)}
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3"
            />
            <button
              type="button"
              onClick={() => setProviderMessageId(`mock-${createId()}`)}
              className="rounded-lg border border-slate-300 bg-white px-3 text-xs hover:bg-slate-50"
            >
              Neue ID
            </button>
          </div>
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Empfänger / Routing-Adresse
          <input
            type="email"
            value={recipient}
            onChange={(event) => setRecipient(event.target.value)}
            required
            className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Absender
          <input
            type="email"
            value={sender}
            onChange={(event) => setSender(event.target.value)}
            required
            className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Betreff
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            required
            className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700 md:col-span-2">
          Message-ID
          <div className="mt-1 flex flex-wrap gap-2">
            <input
              value={messageId}
              onChange={(event) => setMessageId(event.target.value)}
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3"
            />
            <button
              type="button"
              onClick={() => setMessageId(`<${createId()}@velto.local>`)}
              className="rounded-lg border border-slate-300 bg-white px-3 text-xs hover:bg-slate-50"
            >
              Neue Message-ID
            </button>
            {lastMessageId && (
              <button
                type="button"
                onClick={() => {
                  setProviderMessageId(`mock-${createId()}`);
                  const replyMessageId = `<${createId()}@velto.local>`;
                  setMessageId(replyMessageId);
                  setInReplyTo(lastMessageId);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 text-xs hover:bg-slate-50"
              >
                Letzte Nachricht zitieren
              </button>
            )}
          </div>
        </label>

        <label className="block text-sm font-medium text-slate-700 md:col-span-2">
          In-Reply-To (optional)
          <input
            value={inReplyTo}
            onChange={(event) => setInReplyTo(event.target.value)}
            placeholder="<message-id@velto.local>"
            className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700 md:col-span-2">
          Nachrichtentext
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={4}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700 md:col-span-2">
          Anhänge (max. 20 MiB gesamt)
          <input
            type="file"
            multiple
            onChange={(event) => void loadAttachments(event.target.files)}
            className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700"
          />
          {attachments.length > 0 && (
            <span className="mt-1 block text-xs text-slate-500">
              {attachments.map((attachment) => attachment.filename).join(", ")}
            </span>
          )}
        </label>

        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <button
            type="submit"
            disabled={busy || !inboundEmailAddress}
            className="inline-flex h-10 items-center rounded-lg bg-violet-700 px-4 text-sm font-medium text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Verarbeite..." : "Test-E-Mail senden"}
          </button>
          {message && (
            <p
              aria-live="polite"
              className={`text-sm ${
                result?.accepted ? "text-emerald-700" : "text-slate-600"
              }`}
            >
              {message}
            </p>
          )}
        </div>

        {result?.emailId && (
          <div className="rounded-lg border border-violet-200 bg-white p-3 text-sm text-slate-600 md:col-span-2">
            <p>
              Routing erfolgreich · {result.attachmentCount} Anhang/Anhänge ·{" "}
              {result.threadMatched ? "Thread erkannt" : "neuer Thread"} ·{" "}
              {result.quarantinedAttachmentCount} quarantänisiert
            </p>
            <Link
              href={`/inbox/${result.emailId}`}
              className="mt-1 inline-block font-medium text-violet-700 hover:underline"
            >
              Nachricht in der Inbox öffnen
            </Link>
          </div>
        )}
      </form>
    </section>
  );
}
