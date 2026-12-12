import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/landing/public.module.css";

export const metadata: Metadata = {
  title: "Impressum | Velto Scope",
  description: "Anbieterkennzeichnung und offene Angaben für Velto Scope.",
  robots: { index: false, follow: true },
};

// Pflicht und Anwendbarkeit hängen von Rechtsform und tatsächlichem Betrieb ab.
const providerDetails: { label: string; value: string | null; note: string }[] = [
  { label: "Anbieter und Rechtsform", value: null, note: "Vollständiger Name beziehungsweise Unternehmensname und gegebenenfalls Rechtsform ergänzen." },
  { label: "Anschrift", value: null, note: "Ladungsfähige Anschrift ergänzen." },
  { label: "E-Mail und weiterer Kontaktweg", value: null, note: "E-Mail-Adresse und Möglichkeit zur unmittelbaren Kommunikation ergänzen; Telefonnummer, sofern vorgesehen." },
  { label: "Vertretungsberechtigte", value: null, note: "Falls erforderlich, vertretungsberechtigte Personen ergänzen." },
  { label: "Register", value: null, note: "Falls eingetragen und erforderlich, Register und Registernummer ergänzen." },
  { label: "Steueridentifikation", value: null, note: "Falls vorhanden und erforderlich, Umsatzsteuer-ID oder Wirtschafts-Identifikationsnummer ergänzen." },
  { label: "Weitere Angaben", value: null, note: "Erfordernis weiterer Angaben, etwa zu Zulassung, Aufsichtsbehörde oder reglementiertem Beruf, prüfen." },
  { label: "Journalistisch-redaktionelle Inhalte", value: null, note: "Falls erforderlich, verantwortliche Person und Anschrift ergänzen." },
];

export default function ImprintPage() {
  return <div className={styles.subpage}><div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 md:py-24">
    <p className={styles.eyebrow}>Rechtliche Informationen</p>
    <h1 className="mt-3 text-4xl font-semibold">Impressum</h1>
    <div className={`${styles.card} mt-8 border-l-4 border-l-[#087f82] p-6`}>
      <h2 className="font-semibold">Angaben noch nicht vollständig</h2>
      <p className={`${styles.muted} mt-3 leading-7`}>Dieses Impressum ist vorbereitet, aber noch nicht vollständig. Die notwendigen Angaben sind anhand der tatsächlichen Rechtsform und des Betriebs zu ergänzen und vor dem öffentlichen Produktivbetrieb rechtlich zu prüfen.</p>
    </div>
    <section className="mt-12">
      <h2 className={`${styles.sectionTitle} text-2xl font-semibold`}>Anbieterkennzeichnung</h2>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        {providerDetails.map((detail) => <div key={detail.label} className={`${styles.card} p-6`}>
          <dt className="font-semibold">{detail.label}</dt>
          <dd className={`${styles.muted} mt-2 text-sm leading-6`}>{detail.value ?? `Noch zu prüfen beziehungsweise zu ergänzen. ${detail.note}`}</dd>
        </div>)}
      </dl>
    </section>
    <p className={`${styles.muted} mt-8 text-sm leading-6`}>Welche Angaben im konkreten Fall gelten, ist insbesondere nach <a href="https://www.gesetze-im-internet.de/ddg/__5.html" target="_blank" rel="noreferrer">§ 5 DDG</a> und gegebenenfalls weiteren Vorschriften zu prüfen.</p>
    <Link href="/datenschutz" className={`${styles.buttonSecondary} mt-8`}>Zum Datenschutz-Entwurf</Link>
  </div></div>;
}
