# Bild- und Screenshotliste für die Velto-Website

Stand: Acht bereitgestellte Screenshots sowie vier Team- und Marketingfotos sind auf der Website eingebunden. Für die Auftragsdetails wird ein rechnungsfreier Ausschnitt verwendet; die Originaldatei bleibt unverändert. Die vorhandenen App-Icons unter `public/icons/` bleiben für die App bestimmt.

## Bereitstellung

- Die unten angegebenen Dateinamen und Ordner exakt verwenden. Die vorhandenen Screenshots liegen als PNG und die Team- und Marketingfotos als JPEG vor.
- Screenshots im hellen Dashboard-Theme aufnehmen. Idealerweise im Desktop-Browser mit 1920 × 1200 Pixeln und sichtbarer Sidebar; bei längeren Seiten darf der Inhalt sinnvoll zugeschnitten oder vor der Aufnahme auf eine Ansicht konzentriert werden.
- Ausschließlich eigene, eigens für die Veröffentlichung freigegebene Testdaten zeigen. Keine echten Kundendaten, E-Mail-Adressen, Telefonnummern, Zugangsdaten, Benutzer-IDs oder vertraulichen Dokumente veröffentlichen. Die öffentliche interaktive Demo ist kein Ersatz für echte Screenshots.
- Fotos nur mit geklärten Nutzungsrechten und gegebenenfalls Einwilligungen abgebildeter Personen verwenden. Authentische Situationen und eine zusammenpassende, natürliche Bildsprache bevorzugen.
- Nach Hinzufügen oder Austausch von Dateien die Anwendung neu bauen und neu deployen. Die öffentliche Seite prüft beim Rendern bzw. Build, ob eine Datei existiert. Die Bildoptimierung kann alte Versionen zwischenspeichern; nach Austausch gegebenenfalls den `version`-Wert der Bildreferenz und die entsprechende Freigabe in `next.config.ts` ändern oder den Cache des Deployments leeren.
- Die Vorlagen auf der Website verlinken nicht auf fehlende Dateien. Sobald eine korrekt benannte Datei beim Build vorliegt, wird sie im jeweiligen Bereich angezeigt. Bitte Lesbarkeit und Zuschnitt auf Desktop und Smartphone prüfen.

## Echte Screenshots

Die folgenden vorhandenen PNG-Dateien werden in ihrem jeweiligen Originalseitenverhältnis angezeigt. Bei den aus der Demo stammenden Aufnahmen weist die Website auf Beispieldaten hin. Die weiteren Produktansichten wechseln automatisch in einem gleichbleibend hohen Bildbereich und können über Punkte oder die seitlichen Bilder ausgewählt und vergrößert werden. Der automatische Wechsel pausiert bei Interaktion und ist bei reduzierter Bewegung deaktiviert.

| Dateiname und Speicherort | Verwendung | Aufnahmeinhalt |
|---|---|---|
| `public/images/website/screenshots/Dashboard.png` | Produktvorschau auf der Startseite | Demo-Dashboard mit Kennzahlen und Aktivitäten. |
| `public/images/website/screenshots/Analytics.png` | Analytics-Bereich der Startseite | Auftragsentwicklung und Status. |
| `public/images/website/screenshots/KI Email Erfassung.png` | KI-Anfrageerfassung der Startseite | Analyse und Auftragsvorschlag. |
| `public/images/website/screenshots/Auftragsübersicht.png` | Weitere Produktansichten | Demo-Auftragsübersicht. |
| `public/images/website/screenshots/auftragsverwaltung-ausschnitt.png` | Auftragsverwaltung der Startseite | Rechnungsfreier Ausschnitt aus `Auftragsverwaltung und Status.png`; Original bleibt erhalten. |
| `public/images/website/screenshots/Kundenakte.png` | Weitere Produktansichten | Demo-Kundenübersicht. |
| `public/images/website/screenshots/Einsatzorte.png` | Weitere Produktansichten | Demo-Einsatzortübersicht. |
| `public/images/website/screenshots/Arbeitsbericht (2).png` | Arbeitsberichte der Startseite | Arbeitsbericht mit KI-Unterstützung vorbereiten. |

## Unternehmens- und Mitarbeiterfotos

Die vorhandenen Fotos werden im Seitenverhältnis **3:2** angezeigt und bei Bedarf zugeschnitten.

| Dateiname und Speicherort | Verwendung | Motiv |
|---|---|---|
| `public/images/website/team/pexels-yankrukov-7793727.jpg` | Team-Bereich der Startseite | Zusammenarbeit im Team. |
| `public/images/website/team/pexels-a-darmel-7642130.jpg` | Team-Bereich der Startseite | Besprechung im Büro. |
| `public/images/website/marketing/Vor ort.jpg` | Einsatz-Bereich der Startseite | Service vor Ort. |
| `public/images/website/marketing/Handy.jpg` | Einsatz-Bereich der Startseite | Smartphone-Nutzung. |

## Beispielfoto für die Demo

| Dateiname und Speicherort | Verwendung | Motiv und Format |
|---|---|---|
| `public/images/demo/bericht-leuchte.webp` | Fotodokumentation im Demo-Arbeitsbericht B-002 | Selbst aufgenommenes oder für öffentliche Nutzung freigegebenes Foto einer Leuchte; WebP, 3:2, empfohlen 1200 × 800 px. Fehlt und muss bereitgestellt werden. |

Die Demo enthält ausschließlich lokale Beispieldaten. Bis zur Bereitstellung zeigt ihre Fotodokumentation einen Leerzustand, kein als echt ausgegebenes Foto. Für den zweiten Demo-Bericht ist kein Foto vorgesehen.
