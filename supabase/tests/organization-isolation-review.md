# Organisationstrennung: Bestandsaufnahme

Stand: lokale Migrationen 001–036; der tatsächlich installierte Datenbankstand wurde nicht abgefragt. Laut Nutzer wurde Migration 035 bereits angewendet; Migration 036 wurde nicht auf einer Supabase-Instanz angewendet. Die Prüfung ist keine Sicherheitsfreigabe.

## Datenzuordnung und Schutz

| Bereich | Zuordnung und bestehende Prüfung |
| --- | --- |
| Organisationen und Einstellungen | `organizations.id`; aktive Mitglieder dürfen lesen, nur Owner per RLS ändern. Serveraktionen verwenden `requireOrganization()` und die daraus ermittelte ID; Einstellungen prüfen teils zusätzlich die Rolle. |
| Benutzer und Mitgliedschaften | `auth.users` ist global; `organization_members` verknüpft `user_id`, `organization_id`, Rolle und `is_active`. `requireOrganization()` lädt aktive Mitgliedschaften und akzeptiert die Cookie-Auswahl nur innerhalb dieser Liste. Die Rollenverwaltung hat die unten beschriebene Lücke. |
| Kunden und Einsatzorte | `organization_id`; aktive Mitglieder dürfen lesen, Owner/Admin verwalten. Einsatzorte referenzieren Kunden über organisationserhaltende Fremdschlüssel. |
| Aufträge | `organization_id`, optionale Kunden- und Einsatzortreferenzen. Owner/Admin sehen alle Aufträge der Organisation, aktive Mitarbeitende nur zugewiesene Aufträge. Änderungen unterliegen zusätzlich den Spaltenprüfungen späterer Migrationen. Aktivitäten haben die unten beschriebene Lücke. |
| Arbeitsberichte | `organization_id`, `order_id`, `employee_id`; Manager sehen Berichte ihrer Organisation, Autoren ihre eigenen. Der Autorenpfad hat die unten beschriebenen Lücken. Organisationsübergreifende Referenzen verhindern zusammengesetzte Fremdschlüssel. |
| Rechnungen | `organization_id`, optional Auftrag und Kunde; Owner/Admin-RLS. Rechnungspositionen und Zahlungen tragen ebenfalls die Organisations-ID und referenzieren die Rechnung organisationsgebunden. |
| E-Mails und Anhänge | `organization_id`; Manager oder für den verknüpften Auftrag zugewiesene Mitarbeitende sehen E-Mails. Anhänge folgen der E-Mail-Sichtbarkeit; Storage-Downloads verlangen zusätzlich den Scanstatus `clean`. |
| Dokumente und Fotos | Dokumentmetadaten tragen `organization_id`; direkte Dokumentdatei-Lesezugriffe sind auf aktive Owner/Admin beschränkt. Der Download prüft Rolle, Zuordnung, Bucket und Pfad. Berichtsfotos referenzieren Bericht und Organisation; der private Storage-Bucket ist für direkte Clientzugriffe gesperrt und wird über autorisierte Serverrouten bedient. |
| Analytics und Suche | Beide filtern Abfragen mit der vom Server ermittelten Organisations-ID; die Suche beschränkt Berichte für Mitarbeitende zusätzlich auf deren Benutzer-ID. Analytics prüft bei KI-Auswertungen auch die Organisations-ID der verknüpften Analyse. Die zugehörigen Tests verwenden Mock-HTTP statt PostgREST/RLS. |
| KI-Daten | `ai_runs` und `order_drafts` tragen `organization_id`, sind für Owner/Admin lesbar und über organisationsgebundene Fremdschlüssel mit ihren E-Mails verknüpft. Service-Role-Workflows müssen gesondert geprüft werden, da sie RLS umgehen. |

Wichtige Grundlagen: [Basisschema und RLS](../migrations/001_initial_schema.sql), [Auftragszuweisung](../migrations/013_order_assignment_tenant_isolation.sql), [Referenzintegrität](../migrations/014_tenant_referential_integrity.sql), [Dokument-Storage](../migrations/026_customer_document_storage_access.sql) und [Berichtsmedien](../migrations/029_work_report_media.sql).

## Reproduzierte Probleme

Die folgenden Fälle wurden vor der Korrektur ausschließlich in einer PGlite-In-Memory-Datenbank mit synthetischen Konten nachgestellt. Supabase Auth und Storage wurden simuliert. Es wurde kein Zugriff auf eine fremde Organisation durch diese vier Fälle nachgewiesen; es handelt sich um Rollen- bzw. Zugriffslücken innerhalb einer Organisation.

1. **HIGH – Admin wird Owner:** Ein aktiver Admin aktualisiert über die authentifizierte Datenbankrolle seine eigene `organization_members.role_id` auf die Owner-Rolle. Die Policy `owners and admins manage memberships` in Migration 001 erlaubt die Änderung; anschließend ist die Owner-Rolle gespeichert.
2. **HIGH – Bericht mit gefälschter Freigabe:** Ein aktiver Mitarbeiter fügt direkt einen eigenen `work_reports`-Datensatz mit `status = 'approved'` und `approved_by` eines anderen Benutzers ein. `reports tenant employee insert` prüft weder den initialen Status noch die Freigabefelder oder die Sichtbarkeit des Auftrags. Der Test verwendete einen zugewiesenen Auftrag; eine nicht vorhandene Sichtbarkeitsprüfung folgt aus der Policy.
3. **HIGH – deaktivierter Mitarbeiter:** Nach Deaktivierung seiner Mitgliedschaft kann der Mitarbeiter seinen eigenen bereits vorhandenen Entwurf über `reports tenant select` weiterhin lesen und über `reports tenant employee update` ändern. Der Test prüft ausdrücklich, dass der neue Wert gespeichert wurde.
4. **MEDIUM – Aktivitäten fremder Aufträge innerhalb derselben Organisation:** Ein aktiver Mitarbeiter ohne Zuweisung zu Auftrag B liest dessen `order_activities` einschließlich Metadaten direkt anhand der Auftrags-ID. `activities tenant select` prüft nur die Organisationsmitgliedschaft.

[Migration 035](../migrations/035_access_workflow_hardening.sql) ersetzt die betroffenen Policies und ergänzt Feldschutz für Berichte und Mitgliedschaften. Admins können Employee-Mitgliedschaften verwalten, aber weder Admins noch Owner verwalten oder anlegen; Owner behalten die Rollenverwaltung. Berichte werden nur als eigener Entwurf oder eigene Einreichung ohne Freigabefelder und für einen sichtbaren Auftrag angelegt. Aktive Autoren behalten die Sicht auf ihre eigenen bestehenden Berichte nach Entzug einer Auftragszuweisung. Deaktivierte Mitglieder verlieren den Zugriff auf eigene Berichte und Benachrichtigungen. Aktivitäten und Statushistorie folgen der Sichtbarkeit des zugehörigen Auftrags. Bereits gespeicherte Daten werden durch die Migration nicht nachträglich bereinigt; insbesondere müssen möglicherweise manipulierte Mitgliedschaften und Berichtsfelder vor einem Einsatz separat überprüft werden.

Die Berichtsseite und Offline-Synchronisierung erstellen weiterhin unmittelbar `submitted`; die Arbeitszeiten-Funktion erlaubt Autoren unverändert Zeitkorrekturen an `draft` und `submitted`. Die Migration führt keine neue Funktion zum Einreichen bereits bestehender Entwürfe durch Mitarbeitende ein. Bestehende Auth-Sitzungen werden nicht widerrufen; zukünftige organisationsbezogene Datenbankzugriffe müssen die aktive Mitgliedschaft erfüllen. Bereits heruntergeladene oder offline gespeicherte Daten können so nicht zurückgerufen werden.

## Nachprüfung von Migration 035

Zwei weitere Fälle wurden mit synthetischen Konten in PGlite reproduziert und durch [Migration 036](../migrations/036_work_report_access_hardening.sql) abgesichert:

1. **MEDIUM – Bericht in anderen Mandanten verschieben:** Ein Admin oder Owner von A, der zugleich Mitarbeiter von B ist, konnte einen eigenen Entwurf in A per direktem Update einem nicht zugewiesenen Auftrag in B zuordnen. Die Feldschutzfunktion prüfte die Managerrolle nur in A; die Mitarbeiter-Update-Policy erlaubte anschließend den eigenen Entwurf in B. Authentifizierte Benutzer dürfen die Organisationszuordnung eines Berichts nun nicht mehr ändern. Manager können weiterhin Aufträge innerhalb derselben Organisation ändern.
2. **MEDIUM – Bericht für archivierten oder stornierten Auftrag:** Die Anwendung schließt diese Aufträge aus, aber direkte Inserts wurden nicht entsprechend geprüft. Eine Einreichung konnte einen archivierten neuen Auftrag sogar auf `in_progress` setzen. Die neue Triggerprüfung sperrt den Auftrag transaktional und verhindert das Anlegen sowie den Wechsel eines Entwurfs auf `submitted` für archivierte oder stornierte Aufträge. Bereits vorhandene Berichte bleiben lesbar und bearbeitbar; bereits eingereichte Berichte können weiterhin freigegeben werden. Abgeschlossene, nicht archivierte Aufträge bleiben zulässig.

Die Migration ändert keine bestehenden Datensätze. Ob bereits unzulässige Zuordnungen oder Berichte vorhanden sind, wurde nicht geprüft und erfordert gegebenenfalls eine separate, ausdrücklich freigegebene Prüfung.

## Testumfang und offene Prüfungen

- [customer_record_access_test.sql](database/customer_record_access_test.sql) prüft synthetische Organisationen A und B, direkte IDs, einige fremde Updates und Storage-/Fotozugriff. [order_assignment_tenant_isolation_test.sql](database/order_assignment_tenant_isolation_test.sql) prüft unter anderem Rollen und Auftragszuweisungen. [tenant_referential_integrity_test.sql](database/tenant_referential_integrity_test.sql) prüft organisationsgebundene Referenzen.
- [organization_security_regression_test.sql](database/organization_security_regression_test.sql) prüft die vier Korrekturen und die Registrierung, Einladungsannahme, Berichtseinreichung, Freigabe, Statushistorie, Benachrichtigungen, Zeitkorrekturen und Medien-RPCs mit synthetischen Konten und zwei Organisationen.
- Nach Migration 036 bestanden in PGlite 350 Assertions aus 16 Datenbanktestdateien, einschließlich 18 gezielter neuer Regressionen und 108 Sicherheitsregressionen zu Migration 035. Die Tests laufen mit simulierten Supabase-Auth- und Storage-Objekten, nicht gegen eine echte Supabase-Instanz.
- Suche, Analytics, Dokumentdownloads und Medienrouten wurden zusätzlich mit bestehenden Mock-Tests geprüft. Diese beweisen weder tatsächliches PostgREST-Verhalten noch eine vollständige End-to-End-Trennung.
- Offen bleiben unter anderem echte Supabase-Policies und Grants einschließlich der produktiv angewendeten Migrationen, Auth-/Session-Verhalten, Storage-Downloads und Uploads, End-to-End-Suche und Analytics, Service-Role-Prozesse und gleichzeitige Transaktionen auf einer echten PostgreSQL-/Supabase-Instanz. Es wurden weder Remote-Datenbanken noch Umgebungsdateien verwendet.
