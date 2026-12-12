import Link from "next/link";
import { ArrowRight, Building2, BriefcaseBusiness, ClipboardCheck, Mail, ShieldCheck } from "lucide-react";
import { PublicShell } from "./public-shell";
import { ProductImageViewer } from "./product-image-viewer";
import { ProductSlideshow } from "./product-slideshow";
import { WebsiteImage } from "./website-image";
import styles from "./public.module.css";

const features = [
  { icon: Mail, title: "Anfragen im Blick", text: "E-Mails erfassen und bei entsprechender Freigabe mit KI-Unterstützung prüfen." },
  { icon: BriefcaseBusiness, title: "Aufträge organisieren", text: "Aufträge, Status, Zuständigkeiten und Verlauf an einem Ort verwalten." },
  { icon: Building2, title: "Kunden und Einsatzorte", text: "Kontakte und Einsatzorte mit den zugehörigen Aufträgen verbinden." },
  { icon: ClipboardCheck, title: "Arbeitsberichte", text: "Arbeiten dokumentieren und Fotos oder Sprachaufnahmen zuordnen." },
  { icon: ShieldCheck, title: "Zugriff nach Rolle", text: "Mitglieder arbeiten innerhalb ihres Unternehmens und ihrer Berechtigungen." },
];

export default function Landing() {
  return (
    <PublicShell>
      <section className={styles.hero}>
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-14 pt-16 sm:px-6 md:pb-20 md:pt-24 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8 lg:pb-24">
          <div>
            <p className={styles.eyebrow}>Für kleine Dienstleistungsunternehmen</p>
            <h1 className={`${styles.heroTitle} mt-5 max-w-3xl break-words text-4xl font-semibold leading-[1.08] [hyphens:auto] sm:text-5xl xl:text-6xl`}>Weniger Verwaltungsaufwand. Mehr Überblick.</h1>
            <p className={`${styles.muted} mt-6 max-w-xl text-base leading-7 sm:text-lg`}>Velto Scope bringt Kunden, Anfragen, Einsatzorte, Aufträge und Arbeitsberichte in einer gemeinsamen Arbeitsoberfläche zusammen.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className={styles.buttonPrimary}>Konto erstellen <ArrowRight size={17} aria-hidden="true" /></Link>
              <Link href="/demo" className={styles.buttonSecondary}>Velto live erleben</Link>
              <Link href="#funktionen" className={`${styles.navLink} inline-flex min-h-11 items-center px-2 text-sm font-semibold underline underline-offset-4`}>Funktionen entdecken</Link>
            </div>
          </div>
          <div className={styles.heroPreview}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
              <span>Der Arbeitsplatz für dein Team</span>
              <Link href="/demo" className={`${styles.navLink} underline underline-offset-4`}>Interaktive Demo öffnen</Link>
            </div>
            <WebsiteImage category="screenshots" file="Dashboard.png" width={1451} height={920} label="Dashboard: Kennzahlen und aktuelle Aktivitäten" />
            <p className={`${styles.muted} mt-2 text-xs`}>Die Produktvorschau zeigt Beispieldaten.</p>
          </div>
        </div>
        <svg className={styles.wave} viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path fill="#e5f5f3" d="M0 24C320 56 800 -8 1440 26V48H0Z" /></svg>
      </section>

      <section id="funktionen" className={styles.softSection}>
        <div className={`${styles.reveal} mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 md:pb-24 lg:px-8`}>
          <p className={styles.eyebrow}>Ein gemeinsamer Überblick</p>
          <h2 className={`${styles.sectionTitle} mt-3 max-w-2xl text-3xl font-semibold sm:text-4xl`}>Vom Eingang bis zum Arbeitsbericht</h2>
          <p className={`${styles.muted} mt-4 max-w-2xl leading-7`}>Die wichtigsten Informationen bleiben dort, wo dein Team sie braucht.</p>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <article key={feature.title} className={`${styles.card} p-6 sm:p-7`}>
                <span className={styles.iconBox}><feature.icon className="h-6 w-6" aria-hidden="true" /></span>
                <h3 className="mt-5 text-lg font-semibold">{feature.title}</h3>
                <p className={`${styles.muted} mt-3 text-sm leading-6`}>{feature.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.darkSection}>
        <div className={`${styles.reveal} mx-auto grid max-w-7xl items-center gap-10 px-4 py-20 sm:px-6 md:py-24 lg:grid-cols-2 lg:gap-20 lg:px-8`}>
          <div>
            <p className={styles.eyebrow}>Einblicke in die Anwendung</p>
            <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Vom Posteingang bis zum Einsatz</h2>
            <p className={`${styles.muted} mt-5 max-w-lg leading-7`}>E-Mails erfassen und bei entsprechender Freigabe mit KI-Unterstützung prüfen. Vorschläge bleiben jederzeit überprüfbar.</p>
            <Link href="/demo" className={`${styles.buttonLight} mt-7`}>Interaktive Demo öffnen <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
          <div className="mx-auto w-full max-w-lg"><WebsiteImage category="screenshots" file="KI Email Erfassung.png" width={683} height={979} label="KI-gestützte Anfrageerfassung" /></div>
        </div>
      </section>

      <section className={`${styles.reveal} mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-24 lg:px-8`}>
        <p className={styles.eyebrow}>Velto im Überblick</p>
        <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Informationen, die zusammengehören</h2>
        <p className={`${styles.muted} mt-3 text-sm`}>Bilder anklicken, um sie mit weiteren Informationen zu vergrößern.</p>
        <div className="mt-9 grid items-start gap-6 md:grid-cols-2">
          <ProductImageViewer title="Analytics: Auftragsentwicklung und Status" description="Die Analytics-Ansicht zeigt die Entwicklung und Verteilung der Aufträge sowie weitere Aktivitäten für den ausgewählten Zeitraum." image={<WebsiteImage category="screenshots" file="Analytics.png" width={1572} height={824} sizes="(max-width: 900px) 900px, 100vw" label="Analytics: Auftragsentwicklung und Status" />} />
          <ProductImageViewer title="Auftragsverwaltung und Status" description="In der Auftragsverwaltung findest du die wichtigsten Informationen zum Auftrag, seinen Status und die zugehörigen Aktivitäten." image={<WebsiteImage category="screenshots" file="auftragsverwaltung-ausschnitt.png" width={1244} height={553} sizes="(max-width: 900px) 900px, 100vw" label="Auftragsverwaltung und Status" />} />
        </div>
      </section>

      <section className={styles.darkSection}>
        <div className={`${styles.reveal} mx-auto grid max-w-7xl items-center gap-10 px-4 py-20 sm:px-6 md:py-24 lg:grid-cols-2 lg:gap-20 lg:px-8`}>
          <div>
            <p className={styles.eyebrow}>Arbeitsberichte</p>
            <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Arbeitsbericht mit KI-Unterstützung vorbereiten</h2>
            <p className={`${styles.muted} mt-5 max-w-lg leading-7`}>Notizen vom Einsatz können mit entsprechender Freigabe zu einem Berichtsvorschlag aufbereitet werden. Der Bericht lässt sich anschließend prüfen und bearbeiten.</p>
            <p className={`${styles.muted} mt-4 text-sm`}>Bild anklicken, um es zu vergrößern.</p>
          </div>
          <div className="mx-auto w-full max-w-lg">
            <ProductImageViewer title="Arbeitsbericht mit KI-Unterstützung vorbereiten" description="Aus eingegebenen Notizen kann die KI einen Vorschlag für die Berichtsfelder vorbereiten. Der Bericht bleibt vor dem Einreichen bearbeitbar." image={<WebsiteImage category="screenshots" file="Arbeitsbericht (2).png" width={826} height={857} sizes="(max-width: 900px) 900px, 100vw" label="Arbeitsbericht mit KI-Unterstützung vorbereiten" />} />
          </div>
        </div>
      </section>

      <div className={`${styles.reveal} mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-24 lg:px-8`}>
        <ProductSlideshow slides={[
          { title: "Auftragsübersicht", description: "Hier siehst du Aufträge mit Kunde, Einsatzort, Priorität und aktuellem Status auf einen Blick.", image: <WebsiteImage category="screenshots" file="Auftragsübersicht.png" version="20261206" width={1562} height={278} sizes="(max-width: 900px) 900px, 100vw" label="Auftragsübersicht" /> },
          { title: "Kundenübersicht", description: "Die Kundenübersicht zeigt Unternehmen und Ansprechpartner und führt zur jeweiligen Kundenakte.", image: <WebsiteImage category="screenshots" file="Kundenakte.png" width={1600} height={242} sizes="(max-width: 900px) 900px, 100vw" label="Kundenübersicht" /> },
          { title: "Einsatzortübersicht", description: "Die Einsatzortübersicht verbindet Einsatzorte und Adressen mit dem zugehörigen Kunden.", image: <WebsiteImage category="screenshots" file="Einsatzorte.png" version="20261206" width={1566} height={233} sizes="(max-width: 900px) 900px, 100vw" label="Einsatzortübersicht" /> },
        ]} />
      </div>

      <section className={styles.softSection}>
        <svg className={styles.wave} viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path fill="#f7fafa" d="M0 0H1440V20C930 54 400 -4 0 30Z" /></svg>
        <div className={`${styles.reveal} mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 md:pb-24 lg:px-8`}>
          <div className="grid gap-8 md:grid-cols-2 md:items-end">
            <div>
              <p className={styles.eyebrow}>Für unterschiedliche Teams</p>
              <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Organisation, die zum Arbeitsalltag passt</h2>
            </div>
            <div>
              <p className={`${styles.muted} leading-7`}>Velto Scope ist für kleine Unternehmen gedacht, die ihre Arbeit gemeinsam organisieren und Dienstleistungen vor Ort anbieten möchten.</p>
              <Link href="/ueber-velto" className="mt-4 inline-block text-sm font-semibold text-[#07696d] underline underline-offset-4">Mehr über Velto</Link>
            </div>
          </div>
          <ul className="mt-7 flex flex-wrap gap-2 text-sm" aria-label="Mögliche Einsatzbereiche">
            {["Gebäudeservice und Hausmeisterdienste", "Gebäudereinigung", "Handwerk", "Technische Dienstleistungen", "Facility Management"].map((area) => (
              <li key={area} className="rounded-full border border-[#c6e4df] bg-white px-4 py-2">{area}</li>
            ))}
          </ul>
          <div className="mt-12">
            <h3 className={`${styles.sectionTitle} text-2xl font-semibold`}>Gemeinsam im Büro und vor Ort</h3>
            <p className={`${styles.muted} mt-2 text-sm`}>Eine Anwendung für Planung, Zusammenarbeit und Dokumentation im Arbeitsalltag.</p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <WebsiteImage category="team" file="pexels-yankrukov-7793727.jpg" label="Team bei der Zusammenarbeit" aspect="3/2" />
              <WebsiteImage category="team" file="pexels-a-darmel-7642130.jpg" label="Planung im Büro" aspect="3/2" />
              <WebsiteImage category="marketing" file="Vor ort.jpg" label="Service vor Ort" aspect="3/2" />
              <WebsiteImage category="marketing" file="Handy.jpg" label="Smartphone im Einsatz" aspect="3/2" />
            </div>
          </div>
        </div>
      </section>
      <section className={`${styles.reveal} mx-auto grid max-w-7xl gap-8 px-4 py-20 sm:px-6 md:grid-cols-2 md:items-center lg:px-8`}>
        <div>
          <p className={styles.eyebrow}>Sicherheit</p>
          <h2 className={`${styles.sectionTitle} mt-3 text-3xl font-semibold sm:text-4xl`}>Datenschutz bewusst gestalten</h2>
        </div>
        <div className={`${styles.card} p-7`}>
          <ShieldCheck className="h-7 w-7 text-[#07696d]" aria-hidden="true" />
          <p className={`${styles.muted} mt-4 leading-7`}>Unternehmenszuordnung, Rollen und Zugriffskontrollen sind Teil der Anwendung. Externe KI-Verarbeitung setzt eine ausdrückliche Freigabe voraus.</p>
          <Link href="/sicherheit" className="mt-5 inline-block text-sm font-semibold text-[#07696d] underline underline-offset-4">Zu den Sicherheitsinformationen</Link>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className={`${styles.darkSection} ${styles.reveal} rounded-3xl px-6 py-16 text-center sm:px-12`}>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Bereit für mehr Überblick?</h2>
          <p className={`${styles.muted} mx-auto mt-4 max-w-xl leading-7`}>Erstelle ein Konto oder melde dich bei deinem Unternehmen an.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/register" className={styles.buttonPrimary}>Registrieren</Link>
            <Link href="/demo" className={styles.buttonLight}>Velto live erleben</Link>
            <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl border border-[#91bdb8] px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10">Anmelden</Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
