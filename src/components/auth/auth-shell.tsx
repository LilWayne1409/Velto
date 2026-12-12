import Link from "next/link";
import { ArrowLeft, BriefcaseBusiness, ClipboardCheck, UsersRound } from "lucide-react";
import publicStyles from "@/components/landing/public.module.css";
import styles from "./auth.module.css";

export function AuthShell({ children, variant }: { children: React.ReactNode; variant: "login" | "register" }) {
  return <div className={`${publicStyles.shell} ${publicStyles.hero} ${styles.page}`}>
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between gap-4 py-6">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 font-semibold">
          <span className={`${publicStyles.brandMark} grid h-10 w-10 place-items-center rounded-xl text-sm font-bold`}>V</span>
          Velto Scope
        </Link>
        <Link href="/" className={`${styles.textLink} inline-flex min-h-11 items-center gap-2 text-sm`}><ArrowLeft size={16} aria-hidden="true" /> Zur Website</Link>
      </header>
      <main className="grid flex-1 items-center gap-8 pb-12 pt-4 lg:grid-cols-[1fr_0.9fr] lg:gap-20 lg:py-12">
        <div className="max-w-xl">
          <p className={publicStyles.eyebrow}>Für kleine Dienstleistungsteams</p>
          <p className={`${publicStyles.heroTitle} mt-3 text-3xl font-semibold leading-tight sm:text-4xl lg:text-5xl`}>
            {variant === "login" ? "Dein gemeinsamer Arbeitsplatz." : "Mehr Überblick für dein Team."}
          </p>
          <p className={`${publicStyles.muted} mt-4 max-w-lg leading-7`}>
            Kunden, Anfragen, Einsatzorte, Aufträge und Arbeitsberichte – übersichtlich verbunden für die Arbeit im Büro und vor Ort.
          </p>
          <div className={`${styles.preview} mt-9 hidden rounded-3xl p-6 lg:block`} aria-hidden="true">
            <div className="flex items-center gap-3">
              <span className={styles.previewIcon}><BriefcaseBusiness size={19} /></span>
              <div><p className="font-semibold">Alles im Zusammenhang</p><p className={`${publicStyles.muted} mt-1 text-sm`}>Von der Anfrage bis zum Arbeitsbericht</p></div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className={styles.previewItem}><UsersRound size={18} /><span>Kunden &amp; Einsatzorte</span></div>
              <div className={styles.previewItem}><ClipboardCheck size={18} /><span>Aufträge &amp; Berichte</span></div>
            </div>
          </div>
        </div>
        <div className={`${styles.formCard} w-full lg:ml-auto`}>{children}</div>
      </main>
    </div>
  </div>;
}
