export function attachmentSecurityStatus(scanStatus: string): string {
  switch (scanStatus) {
    case "clean":
      return "Sicherheitsprüfung bestanden";
    case "pending":
      return "Noch nicht geprüft – Download gesperrt";
    case "quarantined":
      return "Nicht zugelassen – unter Quarantäne";
    case "failed":
      return "Sicherheitsprüfung fehlgeschlagen – Download gesperrt";
    default:
      return "Prüfstatus unbekannt – Download gesperrt";
  }
}
