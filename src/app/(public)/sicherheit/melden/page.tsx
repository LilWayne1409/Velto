import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/landing/public.module.css";

export const metadata: Metadata = {
  title: "Sicherheitsproblem melden | Velto Scope",
  description: "Aktueller Stand der Meldestelle für Sicherheitsprobleme.",
};

export default function SecurityReportPage() {
  return <div className={styles.subpage}><div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 md:py-24">
    <p className={styles.eyebrow}>Sicherheit</p>
    <h1 className="mt-3 text-4xl font-semibold tracking-tight">Sicherheitsproblem melden</h1>
    <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-6">
      <h2 className="font-semibold text-amber-950">Die Meldestelle ist noch nicht eingerichtet.</h2>
      <p className="mt-3 text-sm leading-6 text-amber-900">Derzeit können über diese Website keine Sicherheitsmeldungen entgegengenommen oder dokumentiert werden. Ein vertraulicher Kontaktweg und ein Verfahren zur Bearbeitung müssen noch eingerichtet werden.</p>
    </div>
    <p className="mt-6 text-sm leading-6 text-slate-600">Bitte veröffentliche keine Zugangsdaten, personenbezogenen Daten oder Einzelheiten einer möglichen Schwachstelle öffentlich.</p>
    <Link href="/sicherheit" className="mt-6 inline-block text-sm font-semibold underline">Zurück zu Sicherheit</Link>
  </div></div>;
}
