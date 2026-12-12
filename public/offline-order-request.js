(() => {
  const databaseName = "velto-offline-order-requests";
  const databaseVersion = 1;
  const storeName = "requests";
  const userStorageKey = "velto-offline-order-request-user";
  const form = document.querySelector("#request-form");
  const fields = document.querySelector("#request-fields");
  const statusElement = document.querySelector("#connection-status");
  const offlineCaptureEnabled = window.VELTO_OFFLINE_MODE_ENABLED === true;
  const draftList = document.querySelector("#draft-list");
  const syncButton = document.querySelector("#sync-button");
  const dateInput = form.elements.namedItem("requestedDate");
  let activeUserId = null;
  let databasePromise;

  function showStatus(message) {
    statusElement.textContent = message;
  }

  function openDatabase() {
    if (!("indexedDB" in window)) {
      return Promise.reject(new Error("Dieser Browser unterstützt keine lokale Entwurfsspeicherung."));
    }

    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName, databaseVersion);
        request.onupgradeneeded = () => {
          request.result.createObjectStore(storeName, { keyPath: "id" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Lokale Datenbank konnte nicht geöffnet werden."));
      });
    }

    return databasePromise;
  }

  async function runStoreRequest(mode, operation) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      let result;
      request.onsuccess = () => {
        result = request.result;
      };
      request.onerror = () => reject(request.error ?? new Error("Lokale Anfrage konnte nicht verarbeitet werden."));
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error ?? new Error("Lokale Speicherung ist fehlgeschlagen."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Lokale Speicherung wurde abgebrochen."));
    });
  }

  function getRequests() {
    return runStoreRequest("readonly", (store) => store.getAll());
  }

  function saveRequest(request) {
    return runStoreRequest("readwrite", (store) => store.add(request));
  }

  function deleteRequest(id) {
    return runStoreRequest("readwrite", (store) => store.delete(id));
  }

  function getCurrentBerlinDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      day: "2-digit",
      month: "2-digit",
      timeZone: "Europe/Berlin",
      year: "numeric",
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  function createRequestElement(request) {
    const article = document.createElement("article");
    article.className = "draft";
    const heading = document.createElement("strong");
    heading.textContent = `${request.title} · ${request.customerName}`;
    const details = document.createElement("p");
    details.textContent = [
      request.propertyAddress,
      request.requestedDate ? `Termin ${request.requestedDate}` : "",
      request.description,
    ].filter(Boolean).join("\n");
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "secondary";
    removeButton.textContent = "Anfrage löschen";
    removeButton.addEventListener("click", async () => {
      if (!window.confirm("Diese lokale Anfrage endgültig löschen?")) return;
      try {
        await deleteRequest(request.id);
        await renderRequests();
        showStatus("Anfrage wurde von diesem Gerät gelöscht.");
      } catch (error) {
        showStatus(error instanceof Error ? error.message : "Anfrage konnte nicht gelöscht werden.");
      }
    });
    article.append(heading, details, removeButton);
    return article;
  }

  async function renderRequests() {
    if (!activeUserId) return;
    const requests = (await getRequests()).filter((request) => request.userId === activeUserId);
    draftList.replaceChildren();

    if (requests.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Keine wartenden Anfragen.";
      draftList.append(empty);
    } else {
      for (const request of requests) draftList.append(createRequestElement(request));
    }

    syncButton.disabled = requests.length === 0 || !navigator.onLine;
  }

  async function fetchContext() {
    const response = await fetch("/api/offline-order-requests", {
      cache: "no-store",
      credentials: "same-origin",
    });

    if (response.status === 401 || response.status === 403) {
      throw new Error("Melde dich online an, bevor du Offline-Auftragsanfragen erfasst.");
    }
    if (!response.ok) {
      throw new Error("Anmeldestatus konnte nicht geprüft werden. Bitte versuche es erneut.");
    }

    const data = await response.json();
    if (typeof data.userId !== "string") {
      throw new Error("Ungültige Antwort beim Prüfen des Anmeldestatus.");
    }
    return data.userId;
  }

  async function initialize() {
    try {
      await openDatabase();
    } catch (error) {
      showStatus(error instanceof Error ? error.message : "Offline-Speicherung ist nicht verfügbar.");
      return;
    }

    try {
      activeUserId = await fetchContext();
      localStorage.setItem(userStorageKey, activeUserId);
      showStatus(
        offlineCaptureEnabled
          ? "Angemeldet. Anfragen bleiben lokal, bis du sie manuell synchronisierst."
          : "Offline-Erfassung deaktiviert. Vorhandene Anfragen kannst du synchronisieren.",
      );
    } catch (error) {
      if (error instanceof TypeError) {
        const previousUserId = localStorage.getItem(userStorageKey);
        if (previousUserId) {
          activeUserId = previousUserId;
          showStatus(
            offlineCaptureEnabled
              ? "Offline. Du kannst eine lokale Auftragsanfrage speichern und später synchronisieren."
              : "Offline-Erfassung deaktiviert. Vorhandene Anfragen bleiben lokal, bis du wieder online bist.",
          );
        } else {
          showStatus("Keine Verbindung. Melde dich online an, bevor du Offline-Auftragsanfragen erfasst.");
          return;
        }
      } else {
        showStatus(error instanceof Error ? error.message : "Anmeldestatus konnte nicht geprüft werden.");
        return;
      }
    }

    fields.disabled = !offlineCaptureEnabled;
    await renderRequests();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!offlineCaptureEnabled) {
      showStatus("Offline-Erfassung ist vorübergehend deaktiviert.");
      return;
    }
    if (!activeUserId) {
      showStatus("Melde dich online an, bevor du Offline-Auftragsanfragen erfasst.");
      return;
    }

    const values = new FormData(form);
    const request = {
      id: crypto.randomUUID(),
      userId: activeUserId,
      title: String(values.get("title")).trim(),
      description: String(values.get("description")).trim(),
      customerName: String(values.get("customerName")).trim(),
      propertyAddress: String(values.get("propertyAddress")).trim(),
      contactName: String(values.get("contactName")).trim(),
      contactPhone: String(values.get("contactPhone")).trim(),
      contactEmail: String(values.get("contactEmail")).trim(),
      requestedDate: String(values.get("requestedDate")),
      priority: String(values.get("priority")),
      savedAt: new Date().toISOString(),
    };

    try {
      await saveRequest(request);
      form.reset();
      dateInput.value = "";
      await renderRequests();
      showStatus("Anfrage wurde lokal gespeichert und noch nicht synchronisiert.");
    } catch (error) {
      showStatus(error instanceof Error ? error.message : "Anfrage konnte nicht gespeichert werden.");
    }
  });

  syncButton.addEventListener("click", async () => {
    syncButton.disabled = true;
    try {
      if (!navigator.onLine) throw new Error("Keine Internetverbindung. Anfragen bleiben lokal.");
      activeUserId = await fetchContext();
      localStorage.setItem(userStorageKey, activeUserId);
      const requests = (await getRequests()).filter((request) => request.userId === activeUserId);
      let synced = 0;
      let failed = 0;
      let firstFailureMessage = "";

      for (const request of requests) {
        const response = await fetch("/api/offline-order-requests", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: request.id,
            title: request.title,
            description: request.description,
            customerName: request.customerName,
            propertyAddress: request.propertyAddress,
            contactName: request.contactName,
            contactPhone: request.contactPhone,
            contactEmail: request.contactEmail,
            requestedDate: request.requestedDate,
            priority: request.priority,
          }),
        });

        const responseText = await response.text();
        let result;
        try {
          result = JSON.parse(responseText);
        } catch {
          throw new Error("Serverantwort konnte nicht gelesen werden; Anfrage bleibt lokal.");
        }

        if (!response.ok || result.synced !== true) {
          failed += 1;
          if (!firstFailureMessage && typeof result.error === "string") {
            firstFailureMessage = result.error;
          }
          continue;
        }

        await deleteRequest(request.id);
        synced += 1;
      }

      await renderRequests();
      showStatus(
        failed === 0
          ? `${synced} Anfrage(n) synchronisiert; sie warten auf die Prüfung durch Owner oder Admin.`
          : `${synced} Anfrage(n) synchronisiert; ${failed} Entwurf/Entwürfe bleiben lokal. ${firstFailureMessage}`,
      );
    } catch (error) {
      showStatus(error instanceof Error ? error.message : "Synchronisierung fehlgeschlagen.");
    } finally {
      syncButton.disabled = false;
      await renderRequests().catch((error) => {
        showStatus(error instanceof Error ? error.message : "Anfragen konnten nicht geladen werden.");
      });
    }
  });

  window.addEventListener("online", () => {
    showStatus("Verbindung verfügbar. Synchronisiere wartende Anfragen manuell.");
    void renderRequests().catch((error) => {
      showStatus(error instanceof Error ? error.message : "Anfragen konnten nicht geladen werden.");
    });
  });
  window.addEventListener("offline", () => {
    showStatus("Offline. Neue Auftragsanfragen werden nur lokal gespeichert.");
    void renderRequests().catch((error) => {
      showStatus(error instanceof Error ? error.message : "Anfragen konnten nicht geladen werden.");
    });
  });

  void initialize();
})();
