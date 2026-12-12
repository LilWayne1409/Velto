export function orderEditErrorMessage(error: { code: string; message: string }) {
  if (error.code === "40001") return "Der Auftrag wurde zwischenzeitlich geändert. Bitte kopiere deine Eingaben, lade die Seite neu und prüfe sie erneut.";
  if (error.code === "23503") return "Der Kunde kann nicht geändert werden, solange eine Rechnung mit diesem Auftrag und Kunden verknüpft ist.";
  if (error.code === "22023") return "Kunde, Einsatzort oder Mitarbeitende sind nicht mehr gültig. Bitte prüfe die Auswahl und lade die Seite bei Bedarf neu.";
  if (error.code === "PGRST202") return "Für die Bearbeitung fehlt Migration 031_order_detail_editing.sql.";
  if (error.code === "42P01" && error.message.includes('missing FROM-clause entry for table "edit_order_details"')) {
    return "Die Auftragsbearbeitung benötigt die Korrektur aus Migration 032_fix_order_detail_editing.sql.";
  }
  const code = /^[A-Z0-9]{5,10}$/.test(error.code) ? ` (Fehlercode ${error.code})` : "";
  return `Die Änderungen konnten nicht gespeichert werden${code}. Bitte versuche es erneut.`;
}
