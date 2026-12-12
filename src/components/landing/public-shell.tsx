import Link from "next/link";
import styles from "./public.module.css";

const links = [
  { href: "/", label: "Startseite" },
  { href: "/ueber-velto", label: "Über Velto" },
  { href: "/preise", label: "Preise" },
  { href: "/sicherheit", label: "Sicherheit" },
  { href: "/demo", label: "Demo" },
];

export function PublicFooter() {
  return <footer className={styles.footer}>
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1fr_auto] lg:px-8">
      <div>
        <span className="text-lg font-semibold text-white">Velto Scope</span>
        <p className="mt-2 max-w-xs leading-6">Klarheit für die gemeinsame Arbeit im Büro und vor Ort.</p>
      </div>
      <nav aria-label="Weitere Informationen" className="grid gap-8 text-sm sm:grid-cols-2 sm:gap-16">
        <div>
          <p className="font-semibold text-white">Velto entdecken</p>
          <ul className="mt-4 space-y-3">{links.map((link) => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}</ul>
        </div>
        <div>
          <p className="font-semibold text-white">Informationen</p>
          <ul className="mt-4 space-y-3">
            <li><Link href="/sicherheit/melden">Sicherheitsproblem melden</Link></li>
            <li><Link href="/impressum">Impressum</Link></li>
            <li><Link href="/datenschutz">Datenschutz</Link></li>
          </ul>
        </div>
      </nav>
    </div>
  </footer>;
}

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <nav aria-label="Öffentliche Navigation" className="mx-auto flex min-h-20 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 font-semibold">
            <span className={`${styles.brandMark} grid h-9 w-9 place-items-center rounded-xl text-sm font-bold`}>V</span>
            Velto Scope
          </Link>
          <div className="hidden items-center gap-6 text-sm font-medium lg:flex">
            {links.map((link) => <Link key={link.href} href={link.href} className={styles.navLink}>{link.label}</Link>)}
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/login" className={`${styles.navLink} inline-flex min-h-11 items-center text-sm font-medium`}>Anmelden</Link>
            <Link href="/register" className={`${styles.buttonPrimary} hidden sm:inline-flex`}>Registrieren</Link>
            <details className="relative lg:hidden">
              <summary className={`${styles.buttonSecondary} cursor-pointer`}>Menü</summary>
              <div className="absolute right-0 z-10 mt-2 w-56 rounded-2xl border border-[#d9eae8] bg-white p-2 shadow-xl">
                {links.map((link) => <Link key={link.href} href={link.href} className="block rounded-xl px-3 py-3 text-sm hover:bg-[#e5f5f3]">{link.label}</Link>)}
                <Link href="/register" className="block rounded-xl px-3 py-3 text-sm font-semibold text-[#07696d] hover:bg-[#e5f5f3] sm:hidden">Registrieren</Link>
              </div>
            </details>
          </div>
        </nav>
      </header>
      <main>{children}</main>
      <PublicFooter />
    </div>
  );
}
