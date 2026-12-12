import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/landing/public.module.css";

export const metadata: Metadata = {
  title: "Datenschutz | Velto Scope",
  description: "Technisch vorbereiteter Datenschutz-Entwurf und noch offene Angaben zu Velto Scope.",
  robots: { index: false, follow: true },
};

const services = [
  {
    title: "Hosting und Serverprotokolle",
    text: "Beim Aufruf der Website und der Anwendung werden technisch Anfragen an den Hosting-Dienst übertragen. Dabei können insbesondere IP-Adresse, Anfragezeitpunkt und angeforderte Ressourcen in Serverprotokollen verarbeitet werden.",
    open: "Hosting-Anbieter, tatsächliche Protokollinhalte, Standort, Rechtsgrundlage, Aufbewahrung, Unterauftragnehmer und mögliche Drittlandtransfers sind noch zu ermitteln.",
  },
  {
    title: "Supabase: Konten, Datenbank und Storage",
    text: "Die Anwendung verwendet Supabase für Anmeldung, Datenbank und Dateiablage. Bei Registrierung und Anmeldung werden Kontodaten und Sitzungsinformationen verarbeitet. Unternehmen können Kunden-, Einsatzort-, Auftrags-, Mitarbeiter- und Berichtsdaten sowie Dokumente und Medien hinterlegen.",
    open: "Vertragspartner und eingesetztes Projekt, Region, Unterauftragnehmer, Rechtsgrundlagen, Lösch- und Backupfristen, Auftragsverarbeitung und mögliche Drittlandtransfers sind für den tatsächlichen Betrieb zu prüfen.",
  },
  {
    title: "E-Mail-Eingang und Microsoft 365",
    text: "Für den E-Mail-Eingang ist eine optionale Postmark-Anbindung implementiert. Optional kann ein Microsoft-365-Postfach über Microsoft Graph verbunden werden; beim manuellen Abruf werden Nachrichten und gegebenenfalls Anhänge verarbeitet. Die Verbindung verwendet Zugriffsdaten, die serverseitig verschlüsselt gespeichert werden. Ob und welche Integration betrieben wird, hängt von der Konfiguration ab.",
    open: "Tatsächlich genutzte Anbieter und Konten, Datenumfang, Speicherorte, Bedingungen, Löschfristen, Rechtsgrundlagen, Auftragsverarbeitungsverträge und mögliche Drittlandtransfers sind vor Aktivierung zu prüfen.",
  },
  {
    title: "Externe KI-Unterstützung",
    text: "Die optionale KI-Anbindung verwendet OpenRouter. Bei aktivierter Serverkonfiguration und Organisationsfreigabe können Absenderadresse, Betreff und E-Mail-Text zur Analyse übertragen werden; Anhänge werden dafür nicht übertragen. Für Arbeitsberichte ist eine separate Organisationsfreigabe und eine ausdrückliche Bestätigung bei jedem Aufruf erforderlich; übermittelt werden eingegebene Textnotizen, nicht Fotos oder Audio. Ergebnisse sind prüfpflichtige Vorschläge.",
    open: "Tatsächliches Modell und dessen Anbieter, Datenverwendung, Speicherbedingungen, Unterauftragnehmer, Rechtsgrundlagen, Verträge und mögliche Drittlandtransfers einschließlich erforderlicher Schutzmaßnahmen sind vor Aktivierung zu prüfen.",
  },
];

export default function PrivacyPage() {
  return <div className={styles.subpage}><div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 md:py-24">
    <p className={styles.eyebrow}>Rechtliche Informationen</p>
    <h1 className="mt-3 text-4xl font-semibold">Datenschutz</h1>
    <p className={`${styles.muted} mt-5 text-lg leading-8`}>Dieser Entwurf beschreibt erkennbare technische Datenverarbeitungen und benennt offene Angaben zum tatsächlichen Betrieb.</p>
    <div className={`${styles.card} mt-8 border-l-4 border-l-[#087f82] p-6`}>
      <h2 className="font-semibold">Unvollständiger Entwurf – vor Produktivbetrieb prüfen</h2>
      <p className={`${styles.muted} mt-3 leading-7`}>Verantwortlicher, Kontakt, Rechtsgrundlagen, Anbieterbedingungen und weitere Angaben stehen noch aus. Dieser Text ist keine abschließend geprüfte Datenschutzerklärung und muss vor dem öffentlichen Produktivbetrieb vervollständigt und rechtlich geprüft werden.</p>
    </div>

    <section className="mt-12">
      <h2 className={`${styles.sectionTitle} text-2xl font-semibold`}>Verantwortlicher und Kontakt</h2>
      <p className={`${styles.muted} mt-4 leading-7`}>Name beziehungsweise Unternehmensname, Anschrift und Kontakt des Verantwortlichen sowie gegebenenfalls ein Datenschutzkontakt sind noch zu ergänzen. Auch die datenschutzrechtlichen Rollen zwischen Velto und den Unternehmen, die Kundendaten in der Anwendung verarbeiten, sind für den tatsächlichen Betrieb zu klären.</p>
      <Link href="/impressum" className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">Zum Impressum</Link>
    </section>

    <section className="mt-12">
      <h2 className={`${styles.sectionTitle} text-2xl font-semibold`}>Verarbeitung und eingesetzte Dienste</h2>
      <p className={`${styles.muted} mt-4 leading-7`}>Die folgenden Angaben beruhen auf der Implementierung; sie bestätigen nicht, dass optionale Dienste bereits produktiv aktiviert sind. Zwecke, Rechtsgrundlagen, Empfänger und Bedingungen müssen für die konkrete Nutzung ergänzt werden.</p>
      <div className="mt-6 space-y-4">{services.map((service) => <section key={service.title} className={`${styles.card} p-6`}>
        <h3 className="text-lg font-semibold">{service.title}</h3>
        <p className={`${styles.muted} mt-3 leading-7`}>{service.text}</p>
        <p className={`${styles.muted} mt-3 text-sm leading-6`}><strong className={styles.sectionTitle}>Noch zu klären:</strong> {service.open}</p>
      </section>)}</div>
    </section>

    <section className="mt-12">
      <h2 className={`${styles.sectionTitle} text-2xl font-semibold`}>Dokumentation und Medien</h2>
      <p className={`${styles.muted} mt-4 leading-7`}>In Arbeitsberichten können Angaben zu Arbeiten und Zeiten sowie Fotos und Sprachnotizen gespeichert werden. Dokumente und Berichtsmedien werden in privaten Storage-Bereichen abgelegt. Eine automatische Transkription oder externe KI-Verarbeitung der Berichtsmedien ist derzeit nicht implementiert. Kategorien, Zwecke, Rechtsgrundlagen und Löschfristen sind für den konkreten Betrieb noch zu ergänzen.</p>
    </section>
    <section className="mt-12">
      <h2 className={`${styles.sectionTitle} text-2xl font-semibold`}>Cookies und lokale Speicherung</h2>
      <p className={`${styles.muted} mt-4 leading-7`}>Für die Anmeldung werden Sitzungsinformationen im Browser verwendet. Die Anwendung nutzt außerdem lokale Speicherung für Einstellungen; ältere Offline-Entwürfe können in IndexedDB verbleiben. Der Offline-Modus für neue Entwürfe ist derzeit deaktiviert. Welche Cookies und Speicherungen in der produktiven Konfiguration tatsächlich eingesetzt werden, zu welchem Zweck und wie lange, ist noch zu prüfen und zu dokumentieren.</p>
    </section>
    <section className="mt-12">
      <h2 className={`${styles.sectionTitle} text-2xl font-semibold`}>Kontakt und Sicherheitsmeldungen</h2>
      <p className={`${styles.muted} mt-4 leading-7`}>Ein allgemeiner Kontaktweg und die zugehörige Datenverarbeitung sind noch festzulegen. Die Meldestelle für Sicherheitsprobleme ist derzeit nicht eingerichtet; über die Meldeseite können noch keine Meldungen entgegengenommen werden.</p>
      <Link href="/sicherheit/melden" className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">Zum Stand der Sicherheitsmeldestelle</Link>
    </section>
    <section className="mt-12">
      <h2 className={`${styles.sectionTitle} text-2xl font-semibold`}>Speicherdauer und Löschung</h2>
      <p className={`${styles.muted} mt-4 leading-7`}>Konkrete Speicher-, Lösch- und Backupfristen sowie gesetzliche Aufbewahrungspflichten sind für die jeweiligen Datenkategorien und Dienste noch festzulegen. Angaben zu Verfahren und Zuständigkeiten für Löschanfragen müssen ergänzt werden.</p>
    </section>
    <section className="mt-12">
      <h2 className={`${styles.sectionTitle} text-2xl font-semibold`}>Deine Rechte</h2>
      <p className={`${styles.muted} mt-4 leading-7`}>Betroffene können nach Maßgabe der gesetzlichen Voraussetzungen insbesondere Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit verlangen sowie einer Verarbeitung widersprechen. Eine erteilte Einwilligung kann mit Wirkung für die Zukunft widerrufen werden. Außerdem besteht das Recht, sich bei einer Datenschutzaufsichtsbehörde zu beschweren.</p>
      <p className={`${styles.muted} mt-3 leading-7`}>Der Kontakt zur Ausübung dieser Rechte und gegebenenfalls die zuständige Aufsichtsbehörde sind noch zu ergänzen.</p>
    </section>
  </div></div>;
}
