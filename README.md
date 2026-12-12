# Velto Scope

Velto Scope ist eine SaaS-Grundlage für kleine Dienstleistungsunternehmen, etwa im Handwerk, Gebäudeservice, in der Wartung oder im Reparaturbereich. Die Anwendung unterstützt die Organisation von Kunden, Anfragen, Einsatzorten, Aufträgen und Arbeitsberichten.

## Lokaler Start

1. Abhängigkeiten installieren:

```powershell
npm install
```

2. `.env.example` nach `.env.local` kopieren:

```powershell
Copy-Item .env.example .env.local
```

3. Für die App-Authentifizierung und Datenbankverbindung die Supabase-URL und den Publishable/Anon-Key eintragen. Für eine vollständig lokale, kostenlose Umgebung:

```powershell
npx supabase init
npx supabase start
npx supabase status
```

Supabase lokal benötigt Docker Desktop. Die CLI zeigt eine lokale API-URL sowie lokale Publishable/Anon- und Service-Role-Keys an. Übernimm URL und Anon-Key in `.env.local`; für den E-Mail-Mock wird kein Service-Role-Key benötigt. Danach Migrationen mit `npx supabase db reset` auf die lokale Datenbank anwenden. Alternativ kann ein vorhandenes kostenloses Entwicklungsprojekt genutzt werden. Für die E-Mail-Simulation ist kein Mailprovider erforderlich.

Die Werte dürfen nicht aus `.env.example` übernommen werden. Verwende echte Werte:

```env
NEXT_PUBLIC_SUPABASE_URL=https://dein-projekt.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=dein-anon-key
```

Nach Änderungen an `.env.local` den Development-Server neu starten.

4. Bei einer gehosteten Entwicklungsdatenbank die SQL-Dateien in `supabase/migrations/` der Reihe nach über den Supabase SQL Editor ausführen. Für lokale CLI-Nutzung werden sie mit `npx supabase db reset` angewendet.

5. Anwendung starten:

```powershell
npm run dev
```

Die Anwendung ist unter `http://localhost:3000` erreichbar.

## Dashboard-Darstellung

Hell- und Dunkelmodus können im Dashboard über die Navigation oder unter **Einstellungen → Darstellung** umgeschaltet werden. Die Auswahl wird lokal im jeweiligen Browser gespeichert und nach erneutem Anmelden wiederhergestellt; sie wird nicht zwischen Geräten synchronisiert. Öffentliche Seiten bleiben hell. Ist der Browserspeicher blockiert, wird dies im Dashboard angezeigt und die Auswahl kann nicht dauerhaft gespeichert werden.

## Öffentliche Website

Startseite, Über Velto, Preise, Sicherheit und Sicherheitsmeldung sind öffentlich und unabhängig vom Dashboard-Theme erreichbar. Auch angemeldete Nutzer sehen unter `/` die Startseite; das Dashboard bleibt direkt unter `/dashboard` erreichbar und ist weiterhin der PWA-Startpunkt. Die Website enthält keine erfundenen Nutzungszahlen, Tarife oder Sicherheitszertifizierungen. Ein echtes freigegebenes Dashboard-Bild, freigegebene Unternehmens- und Mitarbeiterbilder, verifizierte Statistiken und verbindliche Preisangaben stehen noch aus.

Die Meldeseite nimmt derzeit keine Meldungen entgegen: Ein vertraulicher Kontaktweg und ein dokumentierter Bearbeitungsprozess müssen vor der Veröffentlichung ergänzt werden. `/impressum` und `/datenschutz` sind unvollständige Entwürfe, keine fertigen Rechtstexte. Anbieterangaben stehen in `src/app/(public)/impressum/page.tsx` als offene Felder. Vor öffentlichem Produktivbetrieb müssen die tatsächlich erforderlichen Angaben, Verantwortlichkeiten, eingesetzten Dienste, Rechtsgrundlagen, Verträge, Speicherfristen, Standorte und gegebenenfalls Drittlandtransfers ergänzt und rechtlich geprüft werden.

Die öffentlichen Seiten `/login` und `/register` verwenden ein gemeinsames Velto-Layout. Passwortfelder lassen sich ein- und ausblenden; laufende Anmelde- und Registrierungsanfragen verhindern eine erneute Übermittlung. Einladungslinks, E-Mail-Bestätigung und Passwort-Reset verwenden weiterhin die bestehenden Authentifizierungsabläufe.

Die öffentliche Produktdemo unter `/demo` verwendet ausschließlich fest hinterlegte Beispieldaten und lokale React-Zustände. Sie führt keine produktiven Aktionen oder KI-Aufrufe aus; Änderungen verschwinden beim Neuladen. Die bereitgestellten Screenshots und Fotos sowie ein noch fehlendes Demofoto sind in [WEBSITE-ASSETS.md](WEBSITE-ASSETS.md) aufgeführt. Fehlende Fotos werden als vorbereitete Bildbereiche angezeigt.
Die Demo enthält jeweils zehn Kunden, Einsatzorte und Aufträge; einige Kunden und Einsatzorte haben noch keine Aufträge.

Die öffentlichen Seiten verwenden eigene, auf `PublicShell` begrenzte Design-Tokens und Styles in `src/components/landing/public.module.css`. Sie sind unabhängig vom Dashboard-Theme; Scroll-Animationen werden nur in unterstützten Browsern aktiviert und bei `prefers-reduced-motion` abgeschaltet.

## Konto und Region

- E-Mail-Änderungen werden über Supabase Auth angefordert und müssen über die zugesandten Links bestätigt werden. In Supabase Auth muss die URL `<Anwendungs-URL>/email-confirm` als Redirect-URL zugelassen sein; für die Bestätigung über alte und neue Adresse muss **Secure email change** aktiviert sein. Die Links sollen im Browser geöffnet werden, in dem die Änderung angefordert wurde. Ein funktionierender E-Mail-Versand und passende Supabase-E-Mail-Vorlagen sind erforderlich.
- Die Passwortänderung nutzt den bestehenden E-Mail-Reset. Die Einstellungen zeigen die aktuelle Anmeldung und die letzte Kontoanmeldung; eine Liste anderer Sitzungen und eine API-Schlüsselverwaltung sind nicht implementiert.
- Owner verwalten Währung und Anzeigezeitzone pro Unternehmen. Für neue Aufträge mit einer anderen Währung als EUR muss [Migration 025](supabase/migrations/025_organization_order_currency.sql) nach Prüfung manuell auf der verwendeten Datenbank ausgeführt werden. Bis dahin wird ein entsprechender Währungswechsel gesperrt. Bestehende Aufträge, Rechnungen und Beträge werden nicht geändert oder umgerechnet; neue Rechnungen übernehmen die Währung ihres Auftrags.

## Supabase-Konfiguration

Erforderlich:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Nur für Postmark/Microsoft-Provider, die externe KI-Analyse und deren serverseitige Hintergrundverarbeitung:

- `SUPABASE_SERVICE_ROLE_KEY`

Der Service-Role-Key darf niemals als `NEXT_PUBLIC_*` Variable oder im Browser-Code verwendet werden. Die lokale E-Mail-Simulation zur reinen Inbox-Erfassung benötigt ihn nicht; externe KI-Analyse und automatische Verarbeitung benötigen ihn serverseitig.

Nur wenn Postmark später aktiviert wird:

- `POSTMARK_INBOUND_USERNAME`
- `POSTMARK_INBOUND_PASSWORD`

Diese Zugangsdaten müssen mit der HTTP-Basic-Authentifizierung der Postmark-Webhook-URL übereinstimmen und ausschließlich als Server-Umgebungsvariablen gespeichert werden.

## Qualität

```powershell
npm test
npm run lint
npm run build
```

## Analytics

Owner und Admins können unter **Analytics** die Kennzahlen ihres aktiven Unternehmens für 7 oder 30 Tage, 6 Monate, ein Jahr oder den gesamten Zeitraum anzeigen. Der Vorzeitraum ist gleich lang; für den gesamten Zeitraum gibt es keinen Vorperiodenvergleich. Zeitraumgrenzen sind inklusive Beginn und exklusive Ende; die Anzeige und die Ermittlung überfälliger Aufträge verwenden die Unternehmenszeitzone.

Neue Aufträge zählen nach Erstellungsdatum; Abschlüsse nach dem letzten Abschlussdatum und nur, solange der Auftrag aktuell abgeschlossen ist. Offene und überfällige Aufträge sind aktuelle Bestände, keine historischen Werte. Die durchschnittliche Durchlaufzeit misst Anlage bis Abschluss, nicht die tatsächliche Arbeitszeit. Berichte werden nach Erstellungsdatum gezählt und nur, wenn sie aktuell eingereicht oder freigegeben sind. Auftragseingänge entsprechen E-Mails mit aktueller Klassifikation als neue Auftragsanfrage. Analysierte E-Mails zählen nach Empfangsdatum und mindestens einem erfolgreichen KI-Lauf; Antwortvorschläge zählen erfolgreiche KI-Läufe und können bei wiederholter Analyse mehrfach zählen. Aktivitäten zählen nach Erstellungsdatum. Änderungen und Löschungen können frühere Kennzahlen verändern; die Werte sind keine historischen Momentaufnahmen.

Die Auftragsentwicklung zeigt beide Reihen mit lückenlosen Abschnitten: bei 7 bzw. 30 Tagen jeweils rollierende 24-Stunden-Intervalle, bei längeren Zeiträumen gleich lange monatsskalierte Abschnitte; der Gesamtzeitraum wird auf höchstens 24 Abschnitte verdichtet. Die angezeigten Daten sind keine Kalendertage oder Kalendermonate. Das Statusdiagramm zeigt den heutigen Status der im Zeitraum angelegten, nicht archivierten Aufträge. Überfällige offene oder in Bearbeitung befindliche Aufträge bilden eine eigene Kategorie und werden dort nur einmal gezählt; stornierte Aufträge sind ausgeschlossen. Die separaten Kennzahlen für offene und überfällige Aufträge bleiben zeitfilterunabhängige aktuelle Bestände. Die Aktivitätsgrafik vergleicht verschiedene Ereignistypen, ohne sie zu addieren; insbesondere stehen KI-Läufe nicht für versendete Antworten.

Die geschätzte Zeitersparnis multipliziert die Anzahl unterschiedlicher analysierter E-Mails mit der Differenz zwischen der angenommenen manuellen Bearbeitungszeit und der angenommenen verbleibenden menschlichen Bearbeitungszeit. Beide Werte müssen ausdrücklich eingegeben werden; sie werden nur in der URL für die aktuelle Berechnung gehalten und nicht dauerhaft gespeichert. Tatsächliche menschliche Bearbeitungszeiten werden nicht gemessen. Weitere Einsparungen werden nicht pauschal behauptet.

Die Auswertung benötigt keine neue Migration. Sie führt mehrere genaue Zählabfragen und für die Durchlaufzeit paginierte Abfragen aus; bei vielen Daten kann sie langsam sein. Gleichzeitige Änderungen während der Abfragen können zu vorübergehend uneinheitlichen Werten führen. Umfassende angemeldete Rollen- und Mandantentests sowie eine Prüfung der Zählung bei mehrfach analysierten E-Mails stehen noch aus.

## Globale Suche und persönliche Erinnerungen

Die globale Suche durchsucht im aktiven Unternehmen Kunden (Name, Nummer, Ansprechpartner und E-Mail), Aufträge (Titel, Nummer und Beschreibung), Einsatzorte (Name, Adresse und Ansprechpartner), E-Mails (Betreff und Absender) sowie Arbeitsberichtstexte. Sie verwendet die bestehenden Benutzerberechtigungen und RLS; Mitarbeitende finden nur ihre eigenen Berichte. Die Übersicht zeigt bis zu fünf Treffer pro Bereich, die einzelnen Bereiche sind seitenweise erreichbar. Die Suche verwendet URL-Parameter: Suchbegriffe können deshalb in der Browserhistorie und in Serverzugriffsprotokollen erscheinen. Bei größeren Datenbeständen können die Teilstringsuchen langsam sein; gleichzeitige Änderungen können Ergebnisse zwischen Seiten verschieben.

Persönliche Erinnerungen haben Titel, optional eine Notiz und einen optionalen sichtbaren Auftrag. Das Fälligkeitsdatum wird in der Unternehmenszeitzone eingegeben; ungültige oder mehrdeutige Zeiten bei der Zeitumstellung werden abgelehnt. Offene und erledigte Einträge sind seitenweise erreichbar, fällige Einträge erscheinen im Dashboard. Einträge sind nur für ihre jeweiligen aktiven Organisationsmitglieder sichtbar, auch nicht für andere Owner oder Admins. Es gibt keine Push- oder E-Mail-Erinnerungen. Bei verlorenem Auftragszugriff bleibt die eigene Erinnerung bearbeitbar, ohne den Auftrag zu verlinken.

Für Erinnerungen ist `033_personal_reminders.sql` nach Prüfung manuell anzuwenden; sie wird nicht automatisch ausgeführt. Vorher zeigen Dashboard und Erinnerungsseite einen Hinweis. Die Datenbanktests `supabase/tests/database/personal_reminders_test.sql` sowie angemeldete Rollen-, Mandanten- und Browserprüfungen müssen anschließend in einer geeigneten Testumgebung erfolgen. Die tatsächliche PostgREST-Behandlung besonderer Zeichen in Suchbegriffen ist ebenfalls live zu prüfen.

## Kundenakte

Über die Kundenübersicht lässt sich eine Kundenakte mit Stammdaten, zugeordneten Einsatzorten, Aufträgen, E-Mails und Arbeitsberichten öffnen. Die jeweils berechtigten Daten sind pro Bereich unabhängig seitenweise erreichbar. Arbeitsberichte und Dokumente werden auch über alle zugeordneten Aufträge bzw. Einsatzorte gefunden, unabhängig von deren angezeigter Seite. Owner und Admins sehen interne Notizen und können zugeordnete Dokumente über einen authentifizierten Download aus dem privaten Bucket `velto-documents` herunterladen. Dabei werden aktive Organisation, Rolle, Kundenzuordnung und Speicherpfad geprüft; es werden keine öffentlichen Dateilinks erzeugt. E-Mail-Anhänge bleiben bei der jeweiligen E-Mail und unterliegen ihren bestehenden Prüfungen. E-Mails erscheinen nur bei ausdrücklicher Kundenzuordnung. Die vorhandene Kundenbearbeitung und Archivierung bleiben in der Übersicht.

**Storage-Schutz:** Migration `026_customer_document_storage_access.sql` muss im vorgesehenen Supabase-Projekt manuell angewendet werden. Erst danach dürfen nur aktive Owner und Admins Dateien aus dem eigenen Organisationspfad in `velto-documents` direkt lesen; Mitarbeitende können sie auch bei bekanntem Pfad nicht direkt herunterladen. Die bestehenden Upload-Rechte für aktive Mitglieder und Löschrechte für Owner/Admins bleiben unverändert. Die Migration setzt den Bucket privat; andere Buckets und deren Policies bleiben unverändert. Bis zur Anwendung gilt weiterhin die bisherige Lesepolicy für alle aktiven Organisationsmitglieder. Nach der Anwendung sind bestehende zusätzliche Storage-Policies, Bucket-Einstellungen und Zugriffe mit angemeldeten Testkonten zu prüfen.

Arbeitsberichte erscheinen in der Kundenakte nur, wenn der Bericht **und** der zugehörige Auftrag durch RLS sichtbar sind und der Auftrag diesem Kunden derselben Organisation zugeordnet ist. Owner und Admins sehen die Berichte der Organisation, Mitarbeitende ihre eigenen Berichte zu aktuell zugewiesenen Aufträgen. Eigene Berichte ohne aktuellen Auftragszugriff bleiben grundsätzlich über ihre Berichtsberechtigung zugänglich, ohne nicht mehr berechtigte Auftragsdaten offenzulegen; sie können unter **Arbeitsberichte** erscheinen. Die Seitenabfragen verwenden eine stabile Sortierung; bei gleichzeitigen Änderungen können sich Einträge zwischen Seiten verschieben. Ein erneutes Laden aktualisiert die Ansicht.

## Auftragsdetail und Bearbeitung

Für die Auftragsbearbeitung und eine optionale gewünschte Uhrzeit müssen `031_order_detail_editing.sql` und anschließend `032_fix_order_detail_editing.sql` nach Prüfung manuell angewendet werden. Migration 032 korrigiert einen Fehler in der Speicherfunktion aus 031; bis dahin können Änderungen an Auftragsfeldern fehlschlagen. Details und Statusverwaltung bleiben verfügbar. Die Uhrzeit ist eine lokale Wanduhrzeit in der Unternehmenszeitzone. Eine Auftragsart ist im bestehenden Datenmodell nicht vorhanden. Vorhandene Auftragswährungen und Rechnungen werden nicht verändert; eine Rechnung kann einen Kundenwechsel aufgrund der bestehenden Datenbankbeziehung verhindern.

Owner und Admins können Auftragsdaten und Zuweisungen gemeinsam speichern. Kunde und Einsatzort sowie neu zugewiesene aktive Mitarbeitende werden innerhalb der Datenbanktransaktion auf Organisation und Zugehörigkeit geprüft. Bereits zugewiesene inaktive Mitglieder bleiben erhalten, bis sie ausdrücklich entfernt werden. Bei gleichzeitigen Änderungen wird die Bearbeitung abgelehnt, statt andere Änderungen zu überschreiben. Zugewiesene Mitarbeitende behalten ihren bisherigen Statuswechsel; die Migration verhindert für sie die direkte Änderung der übrigen Auftragsfelder. Statuswechsel und neu gespeicherte Bearbeitungen erscheinen mit den tatsächlich gespeicherten Aktivitäten in der Chronik. Für ältere Änderungen ohne solche Daten gibt es keine rückwirkend erfundene Historie. Berichte, E-Mails und Medien erscheinen nur soweit die jeweilige RLS sie sichtbar macht. Die Auftragsdetail-Abfragen sind nicht paginiert und unterliegen dem konfigurierten Supabase-Zeilenlimit pro Datenquelle.

Die Datenbanktests `supabase/tests/database/order_detail_editing_test.sql` und angemeldete Rollen-, Mandanten- und Browsertests müssen nach Anwendung der Migration in einer geeigneten Testumgebung ausgeführt werden. Die Migration wird nicht automatisch angewendet.

## Einsatzorte

Der Bereich **Einsatzorte** verwendet die bestehenden Objekt-Datensätze und Kundenzuordnungen. Eine Einsatzortakte zeigt Adresse, Ansprechpartner und Kunden sowie unabhängig paginierte Aufträge und Arbeitsberichte. Die Berichts- und Auftragsberechtigungen entsprechen der Kundenakte. Owner und Admins sehen in der Anwendung interne und technische Informationen sowie direkt oder über Aufträge zugeordnete Dokumente und Bilder; Downloads erfolgen authentifiziert aus dem privaten Dokument-Bucket. Die bestehende Tabellen-RLS gewährt Organisationsmitgliedern allerdings weiterhin direkten Lesezugriff auf alle Einsatzort-Felder, einschließlich interner Informationen. Eine getrennte serverseitige Feldberechtigung ist noch nicht umgesetzt. Die bisher optionale Adresse und fehlende Werte bestehender Datensätze bleiben unverändert. Ausdrücklich zugeordnete Berichtsfotos erscheinen zusätzlich für Nutzer mit Zugriff auf Bericht und Auftrag.

## Arbeitsberichte: Vor-Ort-Dokumentation

Nach Anwendung von [Migration 034](supabase/migrations/034_work_report_starts_order.sql) wechselt ein Auftrag beim Einreichen eines Arbeitsberichts automatisch von „Neu“ zu „In Bearbeitung“. Statusverlauf und Aktivität werden in derselben Transaktion gespeichert; andere Auftragsstatus bleiben unverändert. Dies gilt auch für synchronisierte Offline-Berichte. Die Migration muss vor Nutzung im vorgesehenen Supabase-Projekt angewendet werden und wird nicht automatisch ausgeführt.

Für diese Erweiterung muss `027_work_report_findings.sql` im vorgesehenen Supabase-Projekt manuell angewendet werden; bis dahin können die erweiterten Berichtsseiten nicht geladen werden. Aus einem sichtbaren, nicht archivierten und nicht stornierten Auftrag kann direkt ein Bericht begonnen werden. Die Auswahl und Berechtigung werden beim Einreichen erneut geprüft. Feststellungen und Schäden werden getrennt von ausgeführten Arbeiten und weiteren Maßnahmen gespeichert und im Bericht sowie dessen Ausdruck angezeigt. Bestehende Berichte und ihre bisherigen Rohnotizen bleiben unverändert. Kunde und Einsatzort werden weiterhin über die aktuelle Zuordnung des Auftrags ermittelt, nicht als historische Momentaufnahme gespeichert.

Zusätzlich sind die neuen Migrationen `028_work_report_work_times.sql` und `029_work_report_media.sql` in dieser Reihenfolge manuell im vorgesehenen Supabase-Projekt anzuwenden. Sie werden nicht automatisch ausgeführt. Vor Migration 028 können die erweiterten Berichte nicht vollständig geladen bzw. gespeichert werden; vor Migration 029 funktionieren Berichtsfotos, die Berichtsdetailseite und die Fotoabschnitte der Kunden- und Einsatzortakte nicht. Der Server benötigt den bestehenden `SUPABASE_SERVICE_ROLE_KEY`; er darf niemals an den Browser gelangen.

Arbeitsbeginn und Arbeitsende sind unabhängig voneinander optional und können bei der Erfassung oder später ergänzt werden. Im Einreichformular werden je Zeitpunkt Datum und Uhrzeit getrennt mit den nativen Browser-Auswahlfeldern eingegeben; ein Zeitpunkt benötigt beide Angaben. Das weiterhin für Listen und Akten benötigte Berichtsdatum ergibt sich aus dem Beginn, sonst aus dem Ende; ohne beide Zeitpunkte kann ein Arbeitstag separat gewählt werden. Die Darstellung der nativen Auswahl hängt vom Browser und den Geräteeinstellungen ab. Arbeitszeiten werden in der Unternehmenszeitzone eingegeben und als Zeitpunkte gespeichert; ungültige oder mehrdeutige Zeiten bei der Zeitumstellung werden abgelehnt. Es wird keine Dauer aus unvollständigen Angaben berechnet. Der ursprüngliche Erfassungszeitpunkt bleibt unverändert und ist nicht zwingend der Tätigkeitszeitpunkt, insbesondere bei synchronisierten alten Offline-Entwürfen. Mitarbeitende dürfen ihre eigenen nicht freigegebenen Berichte ergänzen; Owner und Admins dürfen auch freigegebene Berichte ergänzen.

Nach dem Einreichen können mehrere Fotos und Sprachnotizen im Bericht hinzugefügt werden. Fotoauswahl erfolgt über Galerie oder Kamera; Aufnahmen erfolgen im Browser über das Mikrofon. Erlaubt sind JPEG, PNG, WebP und HEIC sowie browserabhängig WebM-, Ogg- und MP4-Audio; die Dateisignatur wird serverseitig geprüft. Die Grenze liegt bei 15 MB pro Datei und fünf Minuten pro Aufnahme; Hosting-Plattformen können kleinere Request-Grenzen vorgeben. Die vom Browser bereitgestellten Originalbytes bleiben unverändert; eine Transkription oder externe KI-Verarbeitung findet nicht statt. HEIC-Dateien werden zum Download angeboten, weil ihre direkte Anzeige browserabhängig ist.

Die Medien liegen im separaten privaten Bucket `velto-work-report-media`. Direkte Storage-Zugriffe durch angemeldete und anonyme Nutzer sind gesperrt; ein serverseitiger, authentifizierter Endpunkt prüft aktives Unternehmen, Bericht und Rolle. Es gibt keine öffentlichen oder dauerhaften signierten URLs. Ersteller dürfen Medien eigener nicht freigegebener Berichte hinzufügen und löschen, Owner/Admins auch bei freigegebenen Berichten. Fotos können beim Upload ausdrücklich dem aktuellen Kunden und/oder Einsatzort des Auftrags zugeordnet werden. Die Akten zeigen solche Fotos nur bei Zugriff auf Bericht und Auftrag. Die Zuordnung ist eine Momentaufnahme. Ein Bericht und sein Auftrag können erst gelöscht werden, wenn seine Medien ausdrücklich entfernt wurden; dies verhindert den Verlust der Dateizuordnung. Uploads werden anhand ihrer ID wiederholbar behandelt und identische Inhalte mit gleicher Zuordnung im selben Bericht nicht doppelt gespeichert. Bei nicht eindeutigem Uploadstatus vor erneutem Auswählen den Bericht prüfen. Bei unklarem Uploadstatus oder fehlgeschlagener Storage-Bereinigung kann ein privates, nicht mehr über die Anwendung lesbares Objekt zurückbleiben; der Server protokolliert Bericht und Medien-ID zur administrativen Nachbereinigung.

Die PWA verwendet das bestehende Manifest und Velto-Icons ohne neuen Offline-Modus. Installation und Mikrofon benötigen HTTPS; auf iOS erfolgt die Installation über Safaris Teilen-Menü, während Android-Browser je nach Installationskriterien eine Installationsoption anzeigen. Aufnahme- und Wiedergabeformate sowie Kameraauswahl hängen von Browser und Betriebssystem ab. Eine Prüfung auf echten Geräten sowie die angemeldeten Supabase-/RLS-Tests stehen noch aus. Bestehende Offline-Entwürfe und deren Synchronisierung bleiben unverändert; neue Offline-Erfassung wird nicht eingerichtet.

## Phase 10: KI-Vorschläge für Arbeitsbericht-Notizen

Als erster Schritt können Owner und Admins beim Einreichen eines Arbeitsberichts selbst eingegebene Textnotizen strukturieren lassen. Dafür muss zunächst `030_work_report_ai_consent.sql` manuell im vorgesehenen Supabase-Projekt angewendet werden. Vorher bleiben die vorhandenen Berichte und Einstellungen nutzbar; der Assistent weist auf die fehlende Migration hin. Die neue Freigabe ist standardmäßig ausgeschaltet und unabhängig von der E-Mail-KI-Freigabe. Nur ein Owner kann sie unter **Einstellungen → KI für Arbeitsbericht-Notizen** erteilen oder widerrufen. Der bestehende serverseitige OpenRouter-Schalter und dessen Konfiguration müssen ebenfalls aktiv sein.

Vor jedem Aufruf bestätigt der Benutzer ausdrücklich die Übermittlung. Übertragen werden ausschließlich die eingegebenen Notizen (höchstens 5.000 Zeichen); keine Aufträge, Akten, Fotos oder Sprachaufnahmen. Vor der Freigabe sind Anbieter, Datenschutz/Rechtsgrundlage und Verträge zu prüfen. Vorschläge können Fehler enthalten und müssen geprüft werden. Nach der Generierung werden Vorschläge in leere Berichtsfelder eingefügt und können dort frei bearbeitet werden. Vorhandene Texte bleiben erhalten; für jedes betroffene Feld lässt sich ein Ersatz durch den KI-Vorschlag ausdrücklich bestätigen. Bei zwischenzeitlichen Änderungen muss der Ersatz erneut geprüft werden. Der Assistent speichert und versendet nichts automatisch. Die eingegebenen Rohnotizen bleiben im Formular sichtbar, werden aber nicht selbst gespeichert; wichtige Rohnotizen müssen bei Bedarf manuell in ein Berichtsfeld übernommen werden.

Es gibt keinen lokalen oder simulierten KI-Fallback. Fehler werden angezeigt; echte Anbieteraufrufe und vollständige angemeldete Rollen-/Mandantentests wurden noch nicht durchgeführt. Es gibt noch keine KI-Auswertung von Sprachaufnahmen oder Fotos, keine KI-Aktensuche und keine serverseitigen Nutzungsquoten. Die bestehenden Rohnotizen und Medien werden nicht verändert. Diese erste Funktion schließt Phase 10 nicht vollständig ab.

## Lokale E-Mail-Entwicklung ohne kostenpflichtige Anbieter

1. Stelle sicher, dass die Migrationen `001` bis `005` in deiner Supabase-Entwicklungsdatenbank ausgeführt wurden.
2. Starte die App mit `npm run dev` und melde dich mit einem Owner- oder Admin-Konto an.
3. Öffne **Einstellungen → E-Mail-Eingang** und speichere eine lokale Adresse, zum Beispiel `firma@velto.local`. Diese Adresse ist nur Velto-Routing und benötigt weder gekaufte Domain noch MX-Eintrag.
4. Öffne **E-Mail-Eingang**. Im lokalen Entwicklungsmodus erscheint das Formular „Eingehende Test-E-Mail simulieren“.
5. Sende die Testnachricht. Du kannst dieselbe Provider-Nachrichten-ID erneut senden, um Deduplizierung zu testen. Nach einem ersten Eingang erzeugt „Letzte Nachricht zitieren“ automatisch neue IDs für eine Antwort und setzt `In-Reply-To`, um Thread-Zuordnung zu testen.
6. Wähle Testdateien als Anhang. Der Simulator zeigt sie in der Inbox; Dateien bleiben bis zu einer Sicherheitsprüfung gesperrt. Unbekannte Dateitypen oder unpassende Dateiinhalte werden quarantänisiert.
7. Mit einer falschen Empfängeradresse lässt sich prüfen, dass Nachrichten nicht an eine andere Organisation geroutet werden.

Der Mock-Endpunkt `/api/dev/inbound-email` ist ausschließlich bei `NODE_ENV=development` verfügbar und erfordert eine angemeldete Owner-/Admin-Sitzung. Er wird in Produktionsbuilds mit `404` abgewiesen. Mock- und Postmark-E-Mails verwenden getrennte Provider-IDs (`mock` und `postmark`), aber denselben validierten Verarbeitungsdienst.

Falls die Simulation `Could not store inbound email (42501)` meldet, fehlen wahrscheinlich Schreibrecht oder Insert-Policy für `public.emails`. Migration `005_local_inbound_policies.sql` kann erneut im SQL Editor desselben Supabase-Projekts ausgeführt werden; sie setzt diese Policies nun idempotent neu. Dafür ist kein Service-Role-Key nötig.

## Optionaler echter Provider

Postmark kann später separat aktiviert werden. Dafür sind dann ein Postmark-Inbound-Server, eine Empfangs-Domain, ein öffentlich erreichbarer HTTPS-Webhook und serverseitige Zugangsdaten erforderlich. Ohne diese Konfiguration bleibt der Postmark-Endpunkt deaktiviert; die lokale Entwicklung benötigt sie nicht.

Webhook-URL: `https://<app-domain>/api/webhooks/postmark`

Serverumgebung für Postmark:

- `POSTMARK_INBOUND_USERNAME`
- `POSTMARK_INBOUND_PASSWORD`
- `SUPABASE_SERVICE_ROLE_KEY`

Postmark Basic Auth wird unterstützt. Der Mock benötigt diese Werte ausdrücklich nicht.

## Implementierungsstand

Phase 1 enthält:

- Next.js-App-Router-Grundlage
- deutsches responsives Dashboard
- Supabase-Authentifizierung
- Passwort-Zurücksetzen per E-Mail-Link
- Registrierung neuer Unternehmen
- Owner-, Admin- und Employee-Rollen
- Wechsel zwischen Organisationen, in denen der angemeldete Benutzer aktiv Mitglied ist
- Multi-Tenant-Datenbankstruktur
- RLS-Policies
- Kunden-, Objekt- und Auftragsverwaltung
- Bearbeitung, Suche und Archivstatus für Kunden und Einsatzorte
- Auftragssuche und Filter nach Kunde, Status und Priorität; bei der Auftragserfassung werden nur Einsatzorte des ausgewählten Kunden angeboten und serverseitig geprüft
- Auftragsstatus und Statushistorie
- Rechnungsliste
- Arbeitsberichtsliste
- Mitarbeiterliste
- Einstellungen
- privates Supabase-Storage-Bucket-Grundmodell

Der Login bietet außerdem Passwort-Wiederherstellung über Supabase Auth. Für lokale Entwicklung sind Redirect-URLs für `localhost:3000` und `127.0.0.1:3000` in `supabase/config.toml` hinterlegt. In einer späteren Umgebung muss der exakte HTTPS-Pfad `/update-password` in der Supabase-Auth-Redirect-Allowlist freigegeben und der E-Mail-Versand konfiguriert sein.

Phase 2 enthält die E-Mail-Inbox, provider-neutrale Schnittstelle, lokale Mock-Simulation und optionalen Postmark-Adapter. Führt Migrationen `004_email_inbox.sql` und `005_local_inbound_policies.sql` aus, bevor ihr E-Mails simuliert. Postmark ist nicht für lokale Entwicklung erforderlich.

Phase 3 ergänzt eine provider-neutrale Analyse-Ausgabestruktur und einen manuellen Prüf-/Freigabeprozess. KI-Ergebnisse sind Vorschläge; Kunden- und Objektdaten werden nicht automatisch angelegt oder ergänzt. Ein Auftrag entsteht ausschließlich nach Prüfung und Freigabe durch Owner oder Admin. Die regelbasierte lokale Analyse wird nicht als Produktiv-Fallback verwendet.

Für die sichere Freigabe von Antwortentwürfen muss `024_checked_email_reply_approval.sql` nach Prüfung auf der verwendeten Datenbank ausgeführt werden. Nicht gespeicherte Änderungen müssen zuerst gespeichert werden; die Datenbank verweigert die Freigabe, wenn der gespeicherte Text zwischenzeitlich geändert wurde. Nach einem Konflikt die E-Mail neu laden und den Text erneut prüfen. Eine Freigabe versendet keine E-Mail.

Für den KI-Prüfworkflow müssen `006_ai_review_workflow.sql` sowie `018_external_ai_consent_and_jobs.sql` bis `022_enqueue_all_inbound_email_jobs.sql` in der verwendeten Supabase-Datenbank ausgeführt werden. Migration 022 legt nach der erfolgreichen Finalisierung des E-Mail-Eingangs auch bei deaktivierter KI-Freigabe einen Job an; sie aktiviert keine externe Verarbeitung. Migrationen zuerst in einer isolierten Testumgebung prüfen und nicht automatisch ausführen. Anschließend:

Für die atomare Kunden-/Einsatzortzuordnung und das dauerhafte Korrigieren der KI-Angaben ist zusätzlich `023_email_analysis_review.sql` erforderlich. Sie speichert Korrekturen getrennt vom ursprünglichen KI-Ergebnis; eine korrigierte Klassifizierung erlaubt weiterhin nur eine ausdrückliche Freigabe durch Owner oder Admin. Die Migration vor dem manuellen Ausführen isoliert testen.

1. OpenRouter serverseitig konfigurieren und mit einem Owner-Konto die Organisationsfreigabe unter **Einstellungen → Externe KI-Analyse** aktivieren.
2. Den Worker mit `npm run worker:ai` als separaten, überwachten Dauerprozess starten. Ohne dauerhaft laufenden Worker ist die Verarbeitung nach einem Prozessabbruch nicht garantiert.
3. Eine eingehende Test-E-Mail simulieren. Bei erteilter Organisationsfreigabe und gültiger Serverkonfiguration wird ihre Analyse automatisch angestoßen. Beim Öffnen ergänzt die E-Mail-Ansicht einen fehlenden Job und zeigt dessen Status; bei einem Fehler ist eine gezielte Wiederholung möglich.
4. Klassifizierung, Kunden-/Objektzuordnung, Priorität und fehlende Angaben prüfen. Neue Analysen enthalten eine Begründung und kennzeichnen unsichere Prioritäten; die ursprüngliche KI-Priorität bleibt auch nach einer manuellen Korrektur erkennbar. Ältere Analysen ohne Begründung bleiben lesbar. Mit **Erkannte Angaben bearbeiten** lassen sich Vorschläge korrigieren, ohne Kundenstammdaten oder Aufträge anzulegen.
   Kunden- und Einsatzortvorschläge können im Prüfbereich kontrolliert und ausdrücklich als neue Stammdaten gespeichert oder in ausgewählte bestehende Stammdaten übernommen werden. Dafür muss ein aktiver Kunde gewählt sein. Anschließend muss die Zuordnung separat gespeichert werden. Die Absenderadresse wird nur als zu prüfender Vorschlag verwendet, wenn die Analyse keine Kunden-E-Mail liefert; es erfolgt keine automatische Übernahme in die Stammdaten.
5. **Auftrag freigeben** erstellt den Auftrag atomar über `approve_order_draft`; **Entwurf ablehnen** speichert die Ablehnung. Mitarbeitende können diese Aktionen nicht ausführen.

Bei Providerfehlern wird keine Ersatzanalyse verwendet. Fehlgeschlagene Läufe sind sichtbar und können nach Prüfung erneut gestartet werden. Der mandantenbezogene Job-Claim verhindert normale parallele Starts; nach fünf Minuten können festhängende Jobs erneut übernommen werden. Bei einem länger als fünf Minuten pausierten Prozess ist parallele Verarbeitung daher nicht vollständig ausgeschlossen. E-Mail und Organisationszuordnung werden serverseitig validiert; externe Antworten werden vor dem Speichern mit dem Schema geprüft.

### Master-Roadmap: Phase 2 als MVP

Phase 2 der Master-Roadmap gilt mit folgenden technischen Folgeaufgaben als MVP abgeschlossen; die historische Phasennummerierung in diesem Abschnitt ist davon unabhängig:

- **Lange E-Mails:** Nachrichten über 10.000 Zeichen werden derzeit nicht analysiert. Eine zukünftige Verarbeitung muss den vollständigen Inhalt begrenzt und ohne stilles Abschneiden berücksichtigen und den geänderten Übermittlungsumfang ausdrücklich freigeben lassen.
- **Anhänge:** Anhänge werden derzeit nicht an OpenRouter übertragen und nicht von der KI analysiert. Eine spätere Analyse benötigt eine erweiterte Organisationsfreigabe sowie sichere Typ-, Größen- und Inhaltsprüfungen; der Speicher bleibt privat.
- **Jobübernahmen:** Die Übernahme ist nicht vollständig abgesichert. Ein alter Worker kann nach Ablauf seines Claims noch Ergebnisse überschreiben; erforderlich sind Leases mit Heartbeat und transaktionalem Fencing aller Ergebnis- und Statusänderungen.

Der MVP wurde nicht durch einen angemeldeten End-to-End-Live-Test des aktuellen Workflows verifiziert.

Phase 4 ergänzt die lokale Rechnungsanlage aus erledigten Aufträgen. Dafür muss `007_invoice_workflow.sql` in Supabase ausgeführt werden. Owner und Admin können eine Rechnungsposition mit Nettopreis und Steuersatz erfassen; die Datenbank berechnet Netto-, Steuer- und Bruttobetrag und vergibt die Rechnungsnummer transaktionssicher. Die Rechnungsliste lässt sich nach Rechnungsnummer und effektivem Status filtern. Rechnungen lassen sich in der Detailansicht prüfen und über den Browser drucken oder als PDF speichern. Es wird kein externer Dienst verwendet. Vor dem Versand müssen Steuersatz und gesetzliche Pflichtangaben geprüft werden; Versand, Zahlungsverarbeitung und steuerliche Prüfung sind nicht Teil dieses lokalen MVP.

Phase 5 ergänzt den Arbeitsbericht-Workflow mit dem vorhandenen Datenbankschema: Owner und Admin weisen aktive Mitarbeitende einem Auftrag zu, Mitarbeitende reichen Berichte mit Datum, ausgeführten Arbeiten, Material, Ergebnis und offenen Punkten ein, und Owner/Admin geben eingereichte Berichte frei. Die Navigation ist auch auf Mobilgeräten verfügbar. Berichte können als druckfertiges Blatt mit Kunden-/Objektangaben und Unterschriftsfeldern geöffnet und lokal als PDF gespeichert werden. Mitarbeitende sehen durch die bestehenden RLS-Policies nur ihre eigenen Berichte und ihnen zugewiesene Aufträge. Dafür ist keine zusätzliche Migration erforderlich.

Phase 6 ergänzt den Mitarbeiterzugang ohne Einladungs-E-Mail-Anbieter oder Service-Role-Key. Führe dafür `008_employee_invitations.sql` in Supabase aus. Danach:

1. Owner oder Admin öffnet **Mitarbeiter** und erstellt die Einladung mit Name und E-Mail-Adresse.
2. Teile den angezeigten Link selbst. Velto verschickt keine Einladung; der Link läuft nach 7 Tagen ab und kann nur einmal mit der eingeladenen E-Mail-Adresse angenommen werden.
3. Der Mitarbeiter öffnet den Link, erstellt sein Konto und nimmt die Einladung an. Er wird der Organisation mit Employee-Rolle hinzugefügt.

Falls Supabase Auth eine E-Mail-Bestätigung verlangt, muss sie vor dem Annehmen bestätigt werden; das ist die bestehende Auth-Konfiguration, keine separate Velto-Mailintegration.

Phase 7 ergänzt die Auftragschronik mit Statusverlauf, Aktivitäten und verknüpften Arbeitsberichten. Status, Historie und Aktivität werden gemeinsam in einer Transaktion gespeichert. Führe dafür `009_atomic_order_status.sql` in Supabase aus.

Phase 8 ergänzt die manuelle Zahlungserfassung. Führe dafür `010_invoice_payments.sql` in Supabase aus. Owner und Admin können eingegangene Teil- oder Vollzahlungen mit Betrag, Datum und Hinweis erfassen. Offene Beträge, Rechnungsstatus und Auftragsstatus werden atomar aktualisiert; der Zahlungsverlauf bleibt einsehbar. Noch offene Rechnungen werden bei Fälligkeit anhand des Berliner Datums automatisch als überfällig angezeigt; dafür ist kein Hintergrunddienst nötig. Es werden weder Zahlungen ausgelöst noch Zahlungsdaten an einen externen Anbieter übertragen.

Phase 9 ergänzte PWA-Installierbarkeit und Offline-Arbeitsberichte. Der Offline-Modus ist vorübergehend deaktiviert: neue Offline-Berichte können nicht erfasst werden, der Service Worker wird entfernt und seine statischen Caches werden gelöscht. Bereits lokal gespeicherte Entwürfe bleiben in IndexedDB erhalten und können online über das Offline-Berichtsformular synchronisiert werden. Der normale Online-Berichtsworkflow bleibt verfügbar.

Phase 10 ergänzt den Offline-Auftragseingang als sichere Prüfanfrage. Die Offline-Erfassung ist derzeit ebenfalls deaktiviert; bereits synchronisierte Anfragen bleiben in der Owner/Admin-Prüfwarteschlange verfügbar. Vorhandene lokale Anfrageentwürfe können online über das Anfrageformular synchronisiert werden. Kunde und optionales Objekt werden weiterhin durch Owner oder Admin aus den Stammdaten zugeordnet; erst danach entsteht ein Auftrag. Der Server leitet Unternehmen und anfragenden Nutzer aus der Sitzung ab, prüft Rollen und RLS erneut und behandelt Wiederholungen idempotent. Die Funktion benötigt Migration `011_offline_order_requests.sql`.

Phase 11 ergänzt eine optionale externe E-Mail-Analyse über OpenRouter. Sie ist standardmäßig deaktiviert und benötigt sowohl `AI_EXTERNAL_PROCESSING_ENABLED=true` samt OpenRouter-Serverkonfiguration als auch eine ausdrücklich gespeicherte Organisationsfreigabe durch den Owner in **Einstellungen → Externe KI-Analyse**. Nach Organisationsfreigabe werden neue eingehende E-Mails automatisch analysiert; manuelle und erneute Analysen benötigen keine zusätzliche Einzelfreigabe. Ohne Organisationsfreigabe findet keine Analyse statt. Bei fehlender Konfiguration, Providerfehlern oder ungültigen Antworten wird keine lokale Ersatzanalyse verwendet; Fehler und fehlgeschlagene Läufe werden sichtbar gespeichert. Ergebnisdaten werden mit Zod validiert und bleiben prüfpflichtige Vorschläge: Kunden und Objekte werden nicht automatisch angelegt oder geändert, Aufträge nicht automatisch freigegeben und Antworten nicht versendet. Übertragen werden ausschließlich Absenderadresse, Betreff und Klartextkörper; HTML-only-Nachrichten werden in Text umgewandelt. Texte über 10.000 Zeichen werden nicht gekürzt oder übertragen, sondern als fehlgeschlagen markiert. Anhänge sowie Kunden- und Objektlisten bleiben lokal. Vor Aktivierung musst du Anbieter, Datenschutz/Rechtsgrundlage und erforderliche Verträge prüfen. API-Schlüssel bleiben serverseitig. Die Anbieter-URL ist auf `https://openrouter.ai/api/v1` festgelegt; andere Hosts werden abgelehnt. Für Analyse, Zuordnung und Freigabe müssen Migrationen `006_ai_review_workflow.sql` sowie `018_external_ai_consent_and_jobs.sql` bis `022_enqueue_all_inbound_email_jobs.sql` ausgeführt sein.

Die Analyse kann zusätzlich einen neutralen Antwortvorschlag für neue Anfragen, Antworten, Kundenrückfragen und Rechnungs-E-Mails erzeugen. Er wird in der Inbox zur manuellen Prüfung angezeigt und niemals automatisch versendet. Ein ausgehender E-Mail-Provider ist nicht konfiguriert; tatsächlicher Versand ist daher nicht verfügbar.

Eingehende Anhänge werden anhand von MIME-Typ und Dateisignatur geprüft. Nicht zugelassene Inhalte werden quarantänisiert. Es ist noch kein Virenscanner angebunden; daher bleiben sämtliche Anhänge bis zu einer späteren Sicherheitsfreigabe für Downloads gesperrt. Die Inbox weist ausdrücklich darauf hin, dass Anhänge nicht in die KI-Analyse einbezogen werden.

Die optionale Microsoft-365-Postfachverbindung verwendet Microsoft Graph. Owner und Admins können ein Postfach pro Unternehmen verbinden, die Verbindung und das Leserecht prüfen und den Posteingang manuell synchronisieren. Seit Migration 037 wird ein Graph-Delta-Cursor erst nach erfolgreichem Import gespeichert. Ein Klick verarbeitet höchstens eine Seite; wenn weitere Nachrichten vorhanden sind, fordert die Oberfläche zum erneuten Synchronisieren auf. Die erste Synchronisierung umfasst auch ältere Nachrichten; bei aktivierter bestehender KI-Freigabe können neu importierte Nachrichten automatisch extern analysiert werden. Owner und Admins können den Hintergrundabruf ausdrücklich aktivieren. Dafür muss ein dauerhaft laufender Prozess `npm run worker:mailboxes` mit den oben genannten Umgebungsvariablen eingerichtet werden; seine Umgebungsvariablen müssen beim Start bereits gesetzt sein. Er verarbeitet pro Postfach alle 30 Sekunden eine Seite und zeigt Fehler in den Einstellungen an. Für die Verarbeitung der KI-Warteschlange wird zusätzlich der bestehende KI-Worker benötigt. Bei abgelaufenem oder ungültigem Delta-Cursor ist eine erneute Verbindung nötig. E-Mails werden mit der bestehenden Mandantenzuordnung, Deduplizierung und Anhangsprüfung verarbeitet; Nachrichten werden nicht gelöscht. Unterstützt werden Dateianhänge; pro Seite sind maximal 20 MB Anhangsdaten erlaubt. Bei eingebetteten Nachrichten-/Referenzanhängen oder überschrittener Größe wird die Seite mit einer Fehlermeldung abgebrochen. OAuth-Access- und Refresh-Tokens werden serverseitig mit AES-256-GCM verschlüsselt, nur über die Service-Role-Verbindung gelesen und nicht an den Browser ausgegeben. Trennen löscht die lokale Verbindung; um die Berechtigung vollständig zu widerrufen, muss Velto Scope zusätzlich im Microsoft-Konto entfernt werden.

Migration `015_operational_notifications.sql` erzeugt persönliche Benachrichtigungen bei Auftragszuweisungen und Statuswechseln. Migration `016_review_notifications.sql` ergänzt Hinweise für neue E-Mails und eingereichte bzw. freigegebene Arbeitsberichte. Benachrichtigungen sind nur für den jeweiligen Empfänger lesbar und können im Dashboard als gelesen markiert werden. Es gibt keine Push- oder E-Mail-Benachrichtigungen.

Für die Microsoft-Verbindung müssen die Migrationen `012_microsoft_mailboxes.sql` bis `039_microsoft_mailbox_background_sync.sql` ausgeführt und eine Microsoft-Entra-App für delegierte Berechtigungen `User.Read`, `Mail.Read`, `Mail.Send` und `offline_access` eingerichtet werden. Bestehende Verbindungen müssen für die neue Versandberechtigung erneut autorisiert werden. Hinterlege `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_REDIRECT_URI` mit der exakten Callback-URL `/api/mailbox/microsoft/callback`, sowie einen mit `openssl rand -base64 32` erzeugten `MAILBOX_TOKEN_ENCRYPTION_KEY` in der Serverumgebung. Außerdem sind `NEXT_PUBLIC_SUPABASE_URL` und `SUPABASE_SERVICE_ROLE_KEY` erforderlich. Die OAuth-App muss HTTPS verwenden; HTTP ist nur für localhost erlaubt. Vor dem Produktiveinsatz sind Microsoft-Berechtigungen, Datenschutz/Rechtsgrundlage und die externe Datenverarbeitung zu prüfen. Die Live-Verbindung wurde nicht mit einem echten Microsoft-Konto getestet.

OAuth- und Synchronisationsabläufe sind lokal mit Mock-Antworten testbar (`npm test`); dafür werden weder Microsoft-Zugangsdaten noch eine echte Verbindung benötigt. Access-Tokens werden vor Ablauf erneuert; bei einer Graph-401-Antwort wird einmal erneuert und erneut versucht. Abgelehnte oder entzogene Refresh-Berechtigungen erfordern eine erneute Verbindung. Eine automatische Verschlüsselungsschlüssel-Rotation ist derzeit nicht implementiert; beim Wechsel des Schlüssels müssen vorhandene Verbindungen neu autorisiert werden.

Bei Microsoft-Nachrichten kann ein Owner oder Admin einen bearbeiteten Antwortentwurf ausdrücklich freigeben und danach separat den Versand bestätigen. Vor dem Versand werden Originalnachricht und Antwortadresse beim verbundenen Postfach überprüft. Bei abweichender Reply-To-Adresse wird nicht gesendet. Microsofts `202 Accepted` bedeutet Annahme zum Versand, nicht nachgewiesene Zustellung. Ein unbekanntes Ergebnis oder ein abgebrochener Versandversuch sperrt erneute Versuche, bis der Gesendet-Ordner geprüft ist; eine automatische Entsperrung gibt es nicht.

Gmail, IMAP/SMTP und mehrere Postfächer pro Unternehmen sind noch nicht implementiert. Eine echte Ende-zu-Ende-Prüfung mit einem Anbieter steht aus.

Offline-Auftragsdaten werden als Prüfanfragen erfasst; eine direkte Offline-Anlage oder automatische Freigabe von Aufträgen ist nicht vorgesehen. Offline-Arbeitsberichte werden unterstützt.

## E-Mail-Reply-Drafts (letzte Phase)

Diese Phase ergänzt Antwortentwürfe für E-Mails, deren Analyse einen Antwortentwurf (`reply_draft`) erzeugt hat. Die zugehörige Migration `017_email_reply_approval.sql` muss in Supabase ausgeführt werden.

Die Funktion umfasst:

- Tabelle `public.email_reply_drafts` mit Status `draft` oder `approved`, RLS-Policies für Owner und Admin (Lesen, Anlegen, Bearbeiten offener Entwürfe) sowie die DB-Funktion `approve_email_reply`.
- Pro E-Mail existiert höchstens ein Antwortentwurf; ein bereits freigegebener Entwurf ist gesperrt und kann nicht geändert werden.
- `POST /api/email/reply-draft` legt oder aktualisiert den Antwortentwurf. Sie verlangt eine gültige E-Mail im angemeldeten Organization-Scope, optional ein `sourceAiRunId`, das zur E-Mail und zu einem `completed`-Analyse-Lauf gehört, und einen Text (1–5000 Zeichen).
- `POST /api/email/approve-reply` setzt einen offenen Entwurf über `approve_email_reply` auf `approved`; nur Owner und Admin dürfen freigeben.
- Im E-Mail-Detail (Inbox → E-Mail öffnen → Analyse-Review) kann der Antwortentwurf aus dem vorbefertigten `reply_draft` der Analyse übernommen und gespeichert werden; der Speicher-Button ist erst aktiv, wenn der Antworttext und die zugehörige Analyse (`sourceAiRunId`) vorhanden sind.
- `src/modules/email/outbound-reply.ts` definiert den abstrakten Outbound-Provider und `sendApprovedReply`; ein Versand ist erst nach Freigabe möglich.

Einschränkungen:

- Es ist noch kein tatsächlicher E-Mail-Versand eingerichtet. Es gibt keinen konfigurierten Versandprovider. Die Freigabe setzt den Status auf `approved`; eine Antwort wird über keinen Provider gesendet.
- Es gibt keinen Ablehnungs- oder Löschpfad für Antwortentwürfe.
- Die Antwort bleibt ein prüfpflichtiger Entwurf; sie wird nicht automatisch versendet.
#   V e l t o  
 