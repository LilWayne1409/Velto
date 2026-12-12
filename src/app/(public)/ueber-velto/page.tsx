import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, Bot, BriefcaseBusiness, Building2, ClipboardCheck, FileImage, Mail, MapPin, Users } from "lucide-react";
import { WebsiteImage } from "@/components/landing/website-image";
import styles from "@/components/landing/public.module.css";

export const metadata: Metadata = {
  title: "Über Velto | Velto Scope",
  description: "Lerne die Idee hinter Velto Scope kennen: eine gemeinsame Arbeitsoberfläche für kleine Dienstleistungsunternehmen.",
};

const audiences = ["Handwerksbetriebe", "Gebäudeservice", "Hausmeisterdienste", "Gebäudereinigung", "Wartungsunternehmen", "Technische Dienstleister", "Reparaturbetriebe", "Kleine Facility-Management-Unternehmen"];
const features = [
  { icon: Users, title: "Kundenverwaltung", text: "Kontakte und zugehörige Informationen in Kundenakten organisieren." },
  { icon: MapPin, title: "Einsatzorte", text: "Einsatzorte und Adressen den passenden Kunden zuordnen." },
  { icon: BriefcaseBusiness, title: "Auftragsverwaltung", text: "Aufträge mit Status, Zuständigkeit und Verlauf im Blick behalten." },
  { icon: ClipboardCheck, title: "Arbeitsberichte", text: "Arbeiten und Feststellungen zum Einsatz dokumentieren." },
  { icon: FileImage, title: "Dokumente und Fotos", text: "Dokumente bei Kunden und Einsatzorten sowie Medien bei Arbeitsberichten ablegen." },
  { icon: Bot, title: "KI-Unterstützung", text: "Bei entsprechender Konfiguration und Freigabe Vorschläge zu E-Mails und Arbeitsberichten vorbereiten." },
  { icon: BarChart3, title: "Analytics und Auswertungen", text: "Auftragsentwicklung, Status und Aktivitäten für einen Zeitraum betrachten." },
];
const questions = [
  { question: "Für wen ist Velto Scope gedacht?", answer: "Für kleine Dienstleistungsunternehmen, die Kunden, Einsatzorte und Aufträge gemeinsam organisieren möchten – zum Beispiel im Handwerk, Gebäudeservice oder in der Reinigung." },
  { question: "Kann ich Velto auf dem Smartphone nutzen?", answer: "Velto ist eine browserbasierte Anwendung mit einer mobilen Oberfläche." },
  { question: "Was macht die KI?", answer: "Bei entsprechender Konfiguration und Freigabe unterstützt sie bei der E-Mail-Analyse und beim Vorbereiten von Arbeitsberichten. Vorschläge müssen von Menschen geprüft werden." },
  { question: "Wie melde ich mich an?", answer: "Über die Registrierung kann ein Unternehmen angelegt werden. Mitarbeitende können über eine Einladung dem Unternehmen beitreten." },
];

export default function AboutPage() {
  return <>
    <section className={styles.hero}>
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-2 lg:px-8">
        <div>
          <p className={styles.eyebrow}>Über Velto</p>
          <h1 className={`${styles.heroTitle} mt-5 text-4xl font-semibold leading-tight sm:text-5xl`}>Mehr Klarheit für die tägliche Arbeit.</h1>
          <p className={`${styles.muted} mt-6 max-w-xl text-lg leading-8`}>Velto Scope bringt Kunden, Anfragen, Aufträge, Einsatzorte und Arbeitsberichte in einer gemeinsamen Arbeitsoberfläche zusammen – für kleine Teams im Büro und vor Ort.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/demo" className={styles.buttonPrimary}>Demo entdecken <ArrowRight size={17} aria-hidden="true" /></Link>
            <Link href="/register" className={styles.buttonSecondary}>Konto erstellen</Link>
          </div>
        </div>
        <div className={styles.heroPreview}>
          <WebsiteImage category="screenshots" file="Dashboard.png" width={1451} height={920} label="Velto Scope im Überblick" />
          <p className={`${styles.muted} mt-3 text-xs`}>Die Produktvorschau zeigt Beispieldaten.</p>
        </div>
      </div>
      <svg className={styles.wave} viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true"><path fill="#f7fafa" d="M0 24C320 56 800 -8 1440 26V48H0Z" /></svg>
    </section>

    <section className={`${styles.reveal} mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:px-8`}>
      <div>
        <p className={styles.eyebrow}>Warum Velto?</p>
        <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Zusammenführen, was im Alltag zusammengehört.</h2>
        <p className={`${styles.muted} mt-5 leading-7`}>Informationen liegen häufig an verschiedenen Orten: E-Mail-Verläufe, Aufträge und Dokumentationen lassen sich nicht immer leicht zusammenführen. Die Suche kostet Aufmerksamkeit, während Büro und Außendienst einen gemeinsamen Informationsstand brauchen.</p>
      </div>
      <div className={`${styles.card} p-7 sm:p-9`}>
        <span className={styles.iconBox}><Mail className="h-6 w-6" aria-hidden="true" /></span>
        <h3 className="mt-5 text-xl font-semibold">Ein gemeinsamer Arbeitsplatz</h3>
        <p className={`${styles.muted} mt-3 leading-7`}>Velto Scope verbindet diese Abläufe in einer Oberfläche – von der Anfrage über den Einsatzort und Auftrag bis zum Arbeitsbericht.</p>
      </div>
    </section>

    <section className={styles.darkSection}>
      <div className={`${styles.reveal} mx-auto grid max-w-7xl gap-8 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:px-8`}>
        <div><p className={styles.eyebrow}>Unsere Vision</p><h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Eine Plattform, die mit dem Alltag wächst.</h2></div>
        <div className={`${styles.muted} space-y-4 leading-7`}>
          <p>Velto soll eine flexible Arbeitsplattform für kleine Dienstleistungsunternehmen werden, die ihre täglichen Geschäftsabläufe einfacher organisieren möchten.</p>
          <p>Kunden, Einsatzorte, Aufträge, Kommunikation und Dokumentation sollen sinnvoll miteinander verbunden sein. Die Plattform wächst schrittweise und soll unterschiedliche Branchen unterstützen.</p>
        </div>
      </div>
    </section>

    <section className={`${styles.softSection} py-20`}>
      <div className={`${styles.reveal} mx-auto max-w-7xl px-4 sm:px-6 lg:px-8`}>
        <p className={styles.eyebrow}>Für unterschiedliche Teams</p>
        <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Für wen ist Velto gedacht?</h2>
        <p className={`${styles.muted} mt-4 max-w-2xl leading-7`}>Für Unternehmen mit unterschiedlichen Dienstleistungen und einem gemeinsamen Bedarf: Informationen im Team zugänglich organisieren.</p>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {audiences.map((audience) => <li key={audience} className={`${styles.card} flex items-center gap-3 p-5 text-sm font-semibold`}><Building2 size={20} className="shrink-0 text-[#087f82]" aria-hidden="true" />{audience}</li>)}
        </ul>
      </div>
    </section>

    <section className={`${styles.reveal} mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8`}>
      <p className={styles.eyebrow}>Die Funktionen</p>
      <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Was Velto verbindet</h2>
      <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((feature) => <article key={feature.title} className={`${styles.card} p-6`}>
          <span className={styles.iconBox}><feature.icon className="h-6 w-6" aria-hidden="true" /></span>
          <h3 className="mt-5 text-lg font-semibold">{feature.title}</h3>
          <p className={`${styles.muted} mt-3 text-sm leading-6`}>{feature.text}</p>
        </article>)}
      </div>
    </section>

    <section className={styles.darkSection}>
      <div className={`${styles.reveal} mx-auto grid max-w-7xl gap-8 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:px-8`}>
        <div><p className={styles.eyebrow}>Mensch und KI</p><h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Unterstützung, keine Entscheidung an deiner Stelle.</h2></div>
        <div>
          <p className={`${styles.muted} leading-7`}>Bei entsprechender Konfiguration und Freigabe kann KI E-Mails analysieren, Antwortvorschläge vorbereiten, Auftragsinformationen strukturieren und Arbeitsberichte aus Notizen vorbereiten. Ergebnisse sind Vorschläge: Prüfung und Freigabe bleiben bei den Menschen im Unternehmen.</p>
          <Link href="/sicherheit" className={`${styles.buttonLight} mt-6`}>Mehr zur Sicherheit</Link>
        </div>
      </div>
    </section>

    <section className={`${styles.reveal} mx-auto max-w-4xl px-4 py-20 sm:px-6`}>
      <h2 className={`${styles.sectionTitle} text-3xl font-semibold`}>Häufige Fragen</h2>
      <div className="mt-6 space-y-3">{questions.map((item) => <details key={item.question} className={`${styles.card} p-5`}>
        <summary className="cursor-pointer font-semibold">{item.question}</summary>
        <p className={`${styles.muted} mt-3 text-sm leading-6`}>{item.answer}</p>
      </details>)}</div>
    </section>
    <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
      <div className={`${styles.darkSection} ${styles.reveal} rounded-3xl px-6 py-16 text-center sm:px-12`}>
        <h2 className="text-3xl font-semibold sm:text-4xl">Velto Scope kennenlernen</h2>
        <p className={`${styles.muted} mx-auto mt-4 max-w-xl leading-7`}>Entdecke die Anwendung in der interaktiven Demo oder erstelle ein Konto.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3"><Link href="/demo" className={styles.buttonLight}>Demo entdecken</Link><Link href="/register" className={styles.buttonPrimary}>Konto erstellen</Link></div>
      </div>
    </section>
  </>;
}
