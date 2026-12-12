import type { Metadata } from "next";
import Link from "next/link";
import { FileLock2, KeyRound, ListChecks, LockKeyhole, Server, ShieldAlert, ShieldCheck, UsersRound } from "lucide-react";
import styles from "@/components/landing/public.module.css";

export const metadata: Metadata = {
  title: "Sicherheit | Velto Scope",
  description: "Erfahre, wie Velto Scope Organisationszugehörigkeit, Zugriffsrechte, Dokumente und externe KI-Verarbeitung berücksichtigt.",
};

const access = [
  { icon: UsersRound, title: "Organisationsbezogene Daten", text: "Daten sind Organisationen zugeordnet. Die Mitgliedschaft und die jeweiligen Berechtigungen bestimmen, auf welche Daten und Aktionen Benutzer zugreifen können." },
  { icon: ShieldCheck, title: "Datenbank und Anwendung", text: "Supabase Row Level Security wird für Datenbankzugriffe eingesetzt. Serverseitige Prüfungen ergänzen die Zugriffskontrolle. Die tatsächliche Absicherung hängt von den angewendeten Richtlinien und ihrer Prüfung ab." },
  { icon: KeyRound, title: "Anmeldung und Rollen", text: "Für die Anmeldung wird Supabase Auth verwendet. Geschützte Bereiche prüfen die Sitzung; Rollen und Organisationszugehörigkeit begrenzen bestimmte Aktionen." },
  { icon: FileLock2, title: "Dokumente und Medien", text: "Kundendokumente und Arbeitsberichtmedien werden in privaten Storage-Buckets gespeichert. Der Zugriff erfolgt über kontrollierte Anwendungswege und Storage-Regeln, nicht über frei zugängliche öffentliche URLs." },
];
const mechanisms = [
  { icon: KeyRound, title: "Supabase Auth", text: "Verwaltung der Anmeldung und Sitzung." },
  { icon: ShieldCheck, title: "Row Level Security", text: "Datenbankrichtlinien für organisationsbezogene Zugriffe." },
  { icon: LockKeyhole, title: "Private Storage-Buckets", text: "Geschützte Ablage für Dokumente und Arbeitsberichtmedien." },
  { icon: Server, title: "Serverseitige Prüfungen", text: "Sitzungs- und Berechtigungsprüfungen in geschützten Anwendungswegen." },
  { icon: ListChecks, title: "Validierung", text: "Prüfung von Eingaben an den dafür vorgesehenen Stellen." },
];

export default function SecurityPage() {
  return <>
    <section className={styles.hero}>
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.2fr_0.8fr] lg:px-8">
        <div>
          <p className={styles.eyebrow}>Sicherheit bei Velto</p>
          <h1 className={`${styles.heroTitle} mt-5 text-4xl font-semibold leading-tight sm:text-5xl`}>Sicherheit beginnt mit klaren Zugriffsregeln.</h1>
          <p className={`${styles.muted} mt-6 max-w-2xl text-lg leading-8`}>Sicherheit wird bei Entwicklung und Betrieb berücksichtigt. Die tatsächliche Absicherung hängt auch von Konfiguration, angewendeten Datenbankrichtlinien und regelmäßig durchgeführten Prüfungen ab.</p>
          <Link href="#zugriff" className={`${styles.buttonPrimary} mt-8`}>Zugriffsregeln entdecken</Link>
        </div>
        <div className={`${styles.card} p-8 sm:p-10`}>
          <span className={styles.iconBox}><ShieldCheck className="h-6 w-6" aria-hidden="true" /></span>
          <p className={`${styles.sectionTitle} mt-6 text-2xl font-semibold`}>Schutz entsteht im Zusammenspiel.</p>
          <p className={`${styles.muted} mt-4 leading-7`}>Organisationszugehörigkeit, Rollen und technische Regeln greifen ineinander. Ihre korrekte Einrichtung und laufende Überprüfung bleiben wichtig.</p>
        </div>
      </div>
      <svg className={styles.wave} viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true"><path fill="#f7fafa" d="M0 24C320 56 800 -8 1440 26V48H0Z" /></svg>
    </section>

    <section id="zugriff" className={`${styles.reveal} mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8`}>
      <p className={styles.eyebrow}>Zugriff und Daten</p>
      <h2 className={`${styles.sectionTitle} mt-3 max-w-3xl text-3xl font-semibold sm:text-4xl`}>Die richtigen Informationen für die richtigen Personen.</h2>
      <div className="mt-9 grid gap-4 md:grid-cols-2">
        {access.map((item) => <article key={item.title} className={`${styles.card} p-7`}>
          <span className={styles.iconBox}><item.icon className="h-6 w-6" aria-hidden="true" /></span>
          <h3 className="mt-5 text-xl font-semibold">{item.title}</h3>
          <p className={`${styles.muted} mt-3 leading-7`}>{item.text}</p>
        </article>)}
      </div>
    </section>

    <section className={styles.darkSection}>
      <div className={`${styles.reveal} mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:px-8`}>
        <div>
          <p className={styles.eyebrow}>Externe KI-Verarbeitung</p>
          <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Transparent und mit menschlicher Prüfung.</h2>
        </div>
        <div className={`${styles.muted} space-y-4 leading-7`}>
          <p>Externe KI-Verarbeitung hängt von der Konfiguration und den ausdrücklichen Freigaben der jeweiligen Organisation ab. Ist sie aktiviert und freigegeben, können Inhalte an den konfigurierten KI-Anbieter übertragen werden.</p>
          <p>KI-Ergebnisse sind Vorschläge und müssen geprüft werden. E-Mail-Anhänge werden derzeit nicht für die E-Mail-Analyse an die KI übertragen.</p>
          <Link href="/datenschutz" className={styles.buttonLight}>Zum Datenschutz-Entwurf</Link>
        </div>
      </div>
    </section>

    <section className={`${styles.softSection} py-20`}>
      <div className={`${styles.reveal} mx-auto max-w-7xl px-4 sm:px-6 lg:px-8`}>
        <p className={styles.eyebrow}>Technische Transparenz</p>
        <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Mechanismen im Überblick</h2>
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mechanisms.map((item) => <article key={item.title} className={`${styles.card} p-6`}>
            <span className={styles.iconBox}><item.icon className="h-6 w-6" aria-hidden="true" /></span>
            <h3 className="mt-5 text-lg font-semibold">{item.title}</h3>
            <p className={`${styles.muted} mt-3 text-sm leading-6`}>{item.text}</p>
          </article>)}
        </div>
      </div>
    </section>

    <section className={`${styles.reveal} mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8`}>
      <div className={`${styles.card} grid gap-8 p-7 sm:p-10 lg:grid-cols-2`}>
        <div className="min-w-0"><span className={styles.iconBox}><ShieldAlert className="h-6 w-6" aria-hidden="true" /></span><h2 className={`${styles.sectionTitle} mt-5 break-words text-3xl font-semibold [hyphens:auto]`}>Sicherheitsproblem entdeckt?</h2></div>
        <div className="min-w-0">
          <p className={`${styles.muted} leading-7`}>Ein vertraulicher Meldeweg ist noch nicht eingerichtet. Sobald er verfügbar ist, sind eine nachvollziehbare Beschreibung, betroffene Funktionen und Schritte zur Reproduktion hilfreich. Bitte keine Zugangsdaten, personenbezogenen Daten oder Schwachstellendetails öffentlich teilen.</p>
          <Link href="/sicherheit/melden" className={`${styles.buttonSecondary} mt-6`}>Aktuellen Stand der Meldestelle ansehen</Link>
        </div>
      </div>
    </section>
  </>;
}
