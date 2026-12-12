export type DemoStatus = "Neu" | "In Bearbeitung" | "Erledigt";
export type DemoOrder = {
  id: string; title: string; customerId: string; siteId: string; status: DemoStatus;
  priority: "Normal" | "Hoch"; created: string; completed?: string; description: string;
};

export const customers = [
  { id: "c1", name: "Hausverwaltung Beispiel", contact: "Sabine Beispiel", email: "sabine@example.test" },
  { id: "c2", name: "Musterwerk GmbH", contact: "Thomas Mustermann", email: "thomas@example.test" },
  { id: "c3", name: "Parkblick Immobilien", contact: "Anna Beispiel", email: "anna@example.test" },
  { id: "c4", name: "Bürozentrum Muster", contact: "Daniel Beispiel", email: "daniel@example.test" },
  { id: "c5", name: "Sonnenhof Verwaltung", contact: "Julia Beispiel", email: "julia@example.test" },
  { id: "c6", name: "Handelshaus Beispiel", contact: "Martin Beispiel", email: "martin@example.test" },
  { id: "c7", name: "Quartier Süd GmbH", contact: "Laura Beispiel", email: "laura@example.test" },
  { id: "c8", name: "Musterverein e. V.", contact: "Klara Beispiel", email: "klara@example.test" },
  { id: "c9", name: "Beispiel Bürogemeinschaft", contact: "Paul Beispiel", email: "paul@example.test" },
  { id: "c10", name: "Stadtgarten Verwaltung", contact: "Lena Beispiel", email: "lena@example.test" },
];
export const sites = [
  { id: "s1", name: "Hof am Park", address: "Musterstraße 12, 12345 Musterstadt", customerId: "c1" },
  { id: "s2", name: "Werkstatt Nord", address: "Beispielweg 8, 12345 Musterstadt", customerId: "c2" },
  { id: "s3", name: "Wohnanlage Parkblick", address: "Parkweg 3, 12345 Musterstadt", customerId: "c3" },
  { id: "s4", name: "Bürohaus Mitte", address: "Bürostraße 4, 12345 Musterstadt", customerId: "c4" },
  { id: "s5", name: "Sonnenhof", address: "Sonnenweg 5, 12345 Musterstadt", customerId: "c5" },
  { id: "s6", name: "Lagerhalle West", address: "Handelsweg 6, 12345 Musterstadt", customerId: "c6" },
  { id: "s7", name: "Quartier Süd", address: "Südstraße 7, 12345 Musterstadt", customerId: "c7" },
  { id: "s8", name: "Vereinshaus", address: "Vereinsweg 8, 12345 Musterstadt", customerId: "c8" },
  { id: "s9", name: "Bürogemeinschaft Nord", address: "Nordweg 9, 12345 Musterstadt", customerId: "c9" },
  { id: "s10", name: "Stadtgarten", address: "Gartenweg 10, 12345 Musterstadt", customerId: "c10" },
];
export const orders: DemoOrder[] = [
  { id: "AUF-00010", title: "Treppenhaus reinigen", customerId: "c3", siteId: "s3", status: "Neu", priority: "Normal", created: "2026-12-06", description: "Treppenhaus und Eingangsbereich reinigen." },
  { id: "AUF-00005", title: "Beleuchtung am Eingang prüfen", customerId: "c1", siteId: "s1", status: "Neu", priority: "Hoch", created: "2026-12-05", description: "Bewegungsmelder und Beleuchtung am Eingang prüfen." },
  { id: "AUF-00009", title: "Besprechungsräume vorbereiten", customerId: "c4", siteId: "s4", status: "In Bearbeitung", priority: "Normal", created: "2026-12-04", description: "Besprechungsräume für die nächste Veranstaltung vorbereiten." },
  { id: "AUF-00004", title: "Türschließer einstellen", customerId: "c1", siteId: "s1", status: "In Bearbeitung", priority: "Normal", created: "2026-12-02", description: "Tür schließt nicht vollständig. Einstellung kontrollieren." },
  { id: "AUF-00008", title: "Außenflächen kontrollieren", customerId: "c5", siteId: "s5", status: "Neu", priority: "Normal", created: "2026-11-29", description: "Wege und Eingangsbereich auf Verschmutzungen kontrollieren." },
  { id: "AUF-00003", title: "Lüftungsanlage warten", customerId: "c2", siteId: "s2", status: "In Bearbeitung", priority: "Normal", created: "2026-11-25", description: "Regelmäßige Sichtprüfung und Wartung der Lüftungsanlage." },
  { id: "AUF-00007", title: "Lagerbereich reinigen", customerId: "c6", siteId: "s6", status: "Erledigt", priority: "Normal", created: "2026-11-22", completed: "2026-11-26", description: "Lagerbereich und Zugänge reinigen." },
  { id: "AUF-00002", title: "Leuchte austauschen", customerId: "c1", siteId: "s1", status: "Erledigt", priority: "Normal", created: "2026-11-20", completed: "2026-11-23", description: "Defekte Leuchte im Flur austauschen." },
  { id: "AUF-00006", title: "Eingangsbereich kontrollieren", customerId: "c7", siteId: "s7", status: "Erledigt", priority: "Hoch", created: "2026-11-10", completed: "2026-11-12", description: "Eingangsbereich und Beschilderung kontrollieren." },
  { id: "AUF-00001", title: "Armatur instand setzen", customerId: "c2", siteId: "s2", status: "Erledigt", priority: "Normal", created: "2026-10-12", completed: "2026-10-14", description: "Undichte Armatur prüfen und instand setzen." },
];
export const reports = [
  { id: "B-002", orderId: "AUF-00002", employee: "Max Beispiel", date: "2026-11-23", findings: "Die Leuchte im Flur war defekt.", work: "Leuchte ausgetauscht und Funktion geprüft.", material: "Eine LED-Leuchte" },
  { id: "B-001", orderId: "AUF-00001", employee: "Thomas Mustermann", date: "2026-10-14", findings: "Die Armatur war undicht.", work: "Dichtung ausgetauscht und Dichtheit geprüft.", material: "Eine Dichtung" },
];
export const emails = [
  { id: "e1", date: "2026-12-06", from: "Sabine Beispiel", address: "sabine@example.test", subject: "Beleuchtung am Hintereingang", body: "Guten Tag, am Hintereingang im Hof am Park bleibt das Licht seit gestern aus. Können Sie bitte den Bewegungsmelder prüfen? Ein Termin wäre nächste Woche möglich. Viele Grüße, Sabine Beispiel", customerId: "c1", siteId: "s1", initiallyAnalyzed: false },
  { id: "e2", date: "2026-11-27", from: "Thomas Mustermann", address: "thomas@example.test", subject: "Wartung der Lüftung", body: "Guten Tag, bitte planen Sie die Wartung der Lüftungsanlage in der Werkstatt Nord ein. Vielen Dank.", customerId: "c2", siteId: "s2", initiallyAnalyzed: true },
  { id: "e3", date: "2026-10-10", from: "Thomas Mustermann", address: "thomas@example.test", subject: "Undichte Armatur", body: "Die Armatur in unserer Werkstatt ist undicht. Bitte prüfen Sie das.", customerId: "c2", siteId: "s2", initiallyAnalyzed: true },
];
export type DemoPeriod = "7" | "30" | "180" | "365" | "all";
export const periodLabels: Record<DemoPeriod, string> = { "7": "7 Tage", "30": "30 Tage", "180": "6 Monate", "365": "1 Jahr", all: "Gesamt" };
const end = Date.parse("2026-12-07T00:00:00Z");

export function inPeriod(date: string, period: DemoPeriod): boolean {
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  return timestamp < end && (period === "all" || timestamp >= end - Number(period) * 86_400_000);
}

export function demoMetrics(period: DemoPeriod, analyzedIds: readonly string[]) {
  const periodOrders = orders.filter((order) => inPeriod(order.created, period));
  const completed = orders.filter((order) => order.completed && inPeriod(order.completed, period));
  const periodEmails = emails.filter((email) => inPeriod(email.date, period));
  const analyzed = periodEmails.filter((email) => analyzedIds.includes(email.id)).length;
  return {
    periodOrders, completed, periodEmails, analyzed,
    reports: reports.filter((report) => inPeriod(report.date, period)).length,
    savedMinutes: analyzed * 10,
  };
}

export function demoTrend(period: DemoPeriod) {
  const start = period === "all" ? Date.parse("2026-10-12T00:00:00Z") : end - Number(period) * 86_400_000;
  const days = Math.ceil((end - start) / 86_400_000);
  const buckets = Math.min(days, 4);
  return Array.from({ length: buckets }, (_, index) => {
    const from = start + Math.floor(index * days / buckets) * 86_400_000;
    const to = start + Math.floor((index + 1) * days / buckets) * 86_400_000;
    const inBucket = (value: string) => {
      const timestamp = Date.parse(`${value}T00:00:00Z`);
      return timestamp >= from && timestamp < to;
    };
    const labelDate = (timestamp: number) => new Date(timestamp).toISOString().slice(5, 10).split("-").reverse().join(".");
    return {
      label: `${labelDate(from)}–${labelDate(to - 86_400_000)}`,
      created: orders.filter((order) => inBucket(order.created)).length,
      completed: orders.filter((order) => order.completed && inBucket(order.completed)).length,
    };
  });
}

export function customerName(id: string) { return customers.find((customer) => customer.id === id)?.name ?? "Unbekannt"; }
export function siteName(id: string) { return sites.find((site) => site.id === id)?.name ?? "Unbekannt"; }
