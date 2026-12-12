"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_REPORT_MEDIA_BYTES } from "@/modules/work-reports/media";

type Media = { id: string; kind: string; filename: string; mime_type: string; created_at: string };
type Pending = { id: string; file: File };

export function ReportMedia({ reportId, media, canModify, canLinkCustomer, canLinkProperty }: {
  reportId: string;
  media: Media[];
  canModify: boolean;
  canLinkCustomer: boolean;
  canLinkProperty: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending[]>([]);
  const [customer, setCustomer] = useState(false);
  const [property, setProperty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [message, setMessage] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const recordedBytes = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function choose(files: FileList | null) {
    if (!files) return;
    setPending((current) => [...current, ...Array.from(files, (file) => ({ id: crypto.randomUUID(), file }))]);
    setMessage("");
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMessage("Dieser Browser unterstützt keine Sprachaufnahme. Verwende einen aktuellen Browser und HTTPS.");
      return;
    }
    setBusy(true);
    try {
      const microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        microphone.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = microphone;
      const preferred = ["audio/mp4", "audio/webm;codecs=opus", "audio/ogg;codecs=opus"].find((type) => MediaRecorder.isTypeSupported(type));
      const next = preferred ? new MediaRecorder(microphone, { mimeType: preferred }) : new MediaRecorder(microphone);
      recorder.current = next;
      chunks.current = [];
      recordedBytes.current = 0;
      next.ondataavailable = (event) => {
        if (event.data.size) {
          chunks.current.push(event.data);
          recordedBytes.current += event.data.size;
          if (recordedBytes.current > MAX_REPORT_MEDIA_BYTES && next.state !== "inactive") {
            setMessage("Die Aufnahme wurde gestoppt, weil sie größer als 15 MB ist. Bitte kürzer erneut aufnehmen.");
            next.stop();
          }
        }
      };
      next.onerror = () => { if (mounted.current) setMessage("Die Aufnahme ist fehlgeschlagen."); };
      next.onstop = () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        microphone.getTracks().forEach((track) => track.stop());
        stream.current = null;
        if (!mounted.current) return;
        const blob = new Blob(chunks.current, { type: next.mimeType || "audio/webm" });
        if (blob.size) setPending((current) => [...current, { id: crypto.randomUUID(), file: new File([blob], "sprachnotiz", { type: blob.type }) }]);
        else setMessage("Die Aufnahme ist leer und wurde nicht gespeichert.");
        setRecording(false);
      };
      next.start(1000);
      timer.current = setTimeout(() => {
        if (next.state !== "inactive") {
          setMessage("Die Aufnahme wurde nach fünf Minuten beendet.");
          next.stop();
        }
      }, 5 * 60 * 1000);
      setRecording(true);
      setMessage("Aufnahme läuft.");
    } catch (error) {
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      setMessage(error instanceof DOMException && error.name === "NotAllowedError"
        ? "Der Mikrofonzugriff wurde verweigert. Erlaube ihn in den Browsereinstellungen."
        : "Das Mikrofon konnte nicht gestartet werden. Prüfe HTTPS und die Browserberechtigung.");
    } finally { if (mounted.current) setBusy(false); }
  }

  async function upload() {
    setBusy(true);
    setMessage("");
    let remaining = [...pending];
    for (const item of pending) {
      if (item.file.size > MAX_REPORT_MEDIA_BYTES || item.file.size === 0) {
        setMessage(`${item.file.name}: Die Datei muss zwischen 1 Byte und 15 MB groß sein.`);
        break;
      }
      const form = new FormData();
      const kind = item.file.type.startsWith("audio/") || item.file.name === "sprachnotiz" ? "audio" : "photo";
      form.set("id", item.id);
      form.set("file", item.file);
      form.set("kind", kind);
      if (kind === "photo") {
        form.set("customer", String(customer));
        form.set("property", String(property));
      }
      try {
        const response = await fetch(`/api/work-reports/${reportId}/media`, { method: "POST", body: form });
        if (response.redirected || !response.headers.get("content-type")?.includes("application/json")) {
          setMessage(`${item.file.name}: Die Sitzung oder der Uploadstatus konnte nicht geprüft werden. Bitte erneut anmelden und den Bericht prüfen.`);
          break;
        }
        if (!response.ok) {
          const result = await response.json() as { error?: string };
          setMessage(`${item.file.name}: ${result.error ?? "Upload fehlgeschlagen."}`);
          break;
        }
        const result = await response.json() as { id?: string };
        if (result.id !== item.id) {
          setMessage(`${item.file.name}: Der Uploadstatus ist unklar. Bitte prüfe den Bericht.`);
          break;
        }
        remaining = remaining.filter((entry) => entry.id !== item.id);
        setPending(remaining);
      } catch {
        setMessage(`${item.file.name}: Netzwerkfehler. Prüfe den Bericht vor einem erneuten Versuch.`);
        break;
      }
    }
    setBusy(false);
    router.refresh();
    if (!remaining.length) setMessage("Dateien gespeichert.");
  }

  async function remove(id: string) {
    if (!window.confirm("Diese Originaldatei dauerhaft löschen?")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/work-reports/${reportId}/media/${id}`, { method: "DELETE" });
      if (response.status !== 204 || response.redirected) {
        const result = response.headers.get("content-type")?.includes("application/json")
          ? await response.json() as { error?: string }
          : null;
        setMessage(result?.error ?? "Löschen konnte nicht bestätigt werden. Bitte Sitzung und Bericht prüfen.");
      } else {
        setMessage("Datei gelöscht.");
        router.refresh();
      }
    } catch {
      setMessage("Netzwerkfehler beim Löschen. Bitte prüfe den Bericht erneut.");
    } finally { setBusy(false); }
  }

  return <section className="mx-auto mt-5 max-w-4xl rounded-xl border border-slate-200 bg-white p-5 print:hidden">
    <h2 className="font-semibold">Fotos und Sprachnotizen</h2>
    <p className="mt-1 text-sm text-slate-600">Private Originaldateien, maximal 15 MB pro Datei und fünf Minuten pro Aufnahme. Es erfolgt keine automatische Transkription.</p>
    {media.length > 0 && <ul className="mt-4 grid gap-4 sm:grid-cols-2">{media.map((item) => {
      const url = `/api/work-reports/${reportId}/media/${item.id}`;
      return <li key={item.id} className="min-w-0 rounded-lg border border-slate-200 p-3">
        <p className="break-all text-sm font-medium">{item.filename}</p>
        {item.kind === "audio" ? <audio className="mt-2 w-full" controls preload="metadata" src={url}>Dein Browser unterstützt keine Audiowiedergabe.</audio>
          : item.mime_type !== "image/heic" ? (
            // Protected images must be requested with the user's own session, not the Next image optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={item.filename} className="mt-2 max-h-60 w-full rounded object-contain" />
          ) : <p className="mt-2 text-sm">HEIC-Originaldatei</p>}
        <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-block min-h-11 py-2 text-sm underline">Original öffnen</a>
        {canModify && <button type="button" disabled={busy} onClick={() => remove(item.id)} className="ml-4 min-h-11 text-sm text-red-700 underline">Löschen</button>}
      </li>;
    })}</ul>}
    {canModify && <div className="mt-5 space-y-4">
      <div className="flex flex-wrap gap-3">
        <label className="min-h-12 cursor-pointer rounded-lg border border-slate-300 px-4 py-3 text-sm font-medium">Fotos auswählen<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple className="sr-only" onChange={(event) => { choose(event.target.files); event.target.value = ""; }} /></label>
        <label className="min-h-12 cursor-pointer rounded-lg border border-slate-300 px-4 py-3 text-sm font-medium">Kamera öffnen<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => { choose(event.target.files); event.target.value = ""; }} /></label>
        <button type="button" disabled={busy} onClick={() => recording ? recorder.current?.stop() : void startRecording()} className="min-h-12 rounded-lg border border-slate-300 px-4 text-sm font-medium">{recording ? "Aufnahme stoppen" : "Sprachnotiz aufnehmen"}</button>
      </div>
      {(canLinkCustomer || canLinkProperty) && <fieldset className="space-y-2 text-sm"><legend className="font-medium">Fotos zusätzlich zuordnen</legend>
        {canLinkCustomer && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={customer} onChange={(event) => setCustomer(event.target.checked)} /> Kunde des Auftrags</label>}
        {canLinkProperty && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={property} onChange={(event) => setProperty(event.target.checked)} /> Einsatzort des Auftrags</label>}
      </fieldset>}
      {pending.length > 0 && <div><p className="mb-2 text-sm text-slate-600">Die ausgewählten Dateien sind noch nicht gespeichert. Speichere sie, bevor du diese Seite verlässt.</p><ul className="space-y-2 text-sm">{pending.map((item) => <li key={item.id} className="flex items-center justify-between gap-2"><span className="min-w-0 break-all">{item.file.name} ({Math.ceil(item.file.size / 1024)} KB)</span><button type="button" disabled={busy} className="min-h-11 underline" onClick={() => setPending((current) => current.filter((entry) => entry.id !== item.id))}>Entfernen</button></li>)}</ul>
        <button type="button" disabled={busy || recording} onClick={() => void upload()} className="mt-3 min-h-12 rounded-lg bg-slate-900 px-4 font-medium text-white disabled:opacity-50">{busy ? "Speichern ..." : "Dateien speichern"}</button></div>}
    </div>}
    {message && <p role="status" className="mt-3 text-sm text-slate-700">{message}</p>}
  </section>;
}
