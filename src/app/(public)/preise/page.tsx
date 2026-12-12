import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/landing/public.module.css";

export const metadata: Metadata = {
  title: "Preise | Velto Scope",
  description: "Informationen zu Preisen und Funktionen von Velto Scope.",
};

export default function PricingPage() {
  return <div className={styles.subpage}><div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 md:py-24">
    <p className={styles.eyebrow}>Preise</p>
    <h1 className="mt-3 text-4xl font-semibold tracking-tight">Transparent, sobald die Tarife feststehen.</h1>
    <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600">Ein verbindliches Preismodell und Tarifumfänge sind noch nicht veröffentlicht. Es werden hier keine Preise oder Vertragsbedingungen vorweggenommen.</p>
    <section className={`${styles.card} mt-10 p-7`}>
      <h2 className="text-xl font-semibold">Funktionen im Überblick</h2>
      <p className="mt-3 text-sm leading-6 text-slate-600">Die Anwendung umfasst unter anderem Kunden und Einsatzorte, Aufträge, Arbeitsberichte und eine E-Mail-Inbox. Die Verteilung auf zukünftige Tarife steht noch nicht fest. KI-Funktionen setzen die entsprechende Konfiguration und Freigabe voraus.</p>
      <Link href="/#funktionen" className="mt-5 inline-block text-sm font-semibold underline">Alle Funktionen ansehen</Link>
    </section>
  </div></div>;
}
