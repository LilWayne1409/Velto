(() => {
  const databaseName = "velto-offline-work-reports";
  const databaseVersion = 1;
  const storeName = "drafts";
  const userStorageKey = "velto-offline-work-report-user";
  const form = document.querySelector("#report-form");
  const fields = document.querySelector("#report-fields");
  const statusElement = document.querySelector("#connection-status");
  const offlineCaptureEnabled = window.VELTO_OFFLINE_MODE_ENABLED === true;
  const draftList = document.querySelector("#draft-list");
  const syncButton = document.querySelector("#sync-button");
  const dateInput = form.elements.namedItem("reportDate");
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
      request.onerror = () => reject(request.error ?? new Error("Lokaler Entwurf konnte nicht verarbeitet werden."));
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error ?? new Error("Lokale Speicherung ist fehlgeschlagen."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Lokale Speicherung wurde abgebrochen."));
    });
  }

  function getDrafts() {
    return runStoreRequest("readonly", (store) => store.getAll());
  }

  function deleteDraft(id) {
    return runStoreRequest("readwrite", (store) => store.delete(id));
  }

  function saveDraft(draft) {
    return runStoreRequest("readwrite", (store) => store.add(draft));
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

  function createDraftElement(draft) {
    const article = document.createElement("article");
    article.className = "draft";
    const heading = document.createElement("strong");
    heading.textContent = `${draft.orderNumber} · ${draft.reportDate}`;
    const work = document.createElement("p");
    work.textContent = draft.workPerformed;
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "secondary";
    removeButton.textContent = "Entwurf löschen";
    removeButton.addEventListener("click", async () => {
      if (!window.confirm("Diesen lokalen Entwurf endgültig löschen?")) return;
      try {
        await deleteDraft(draft.id);
        await renderDrafts();
        showStatus("Entwurf wurde von diesem Gerät gelöscht.");
      } catch (error) {
        showStatus(error instanceof Error ? error.message : "Entwurf konnte nicht gelöscht werden.");
      }
    });
    article.append(heading, work, removeButton);
    return article;
  }

  async function renderDrafts() {
    if (!activeUserId) return;
    const drafts = (await getDrafts()).filter((draft) => draft.userId === activeUserId);
    draftList.replaceChildren();

    if (drafts.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Keine wartenden Entwürfe.";
      draftList.append(empty);
    } else {
      for (const draft of drafts) draftList.append(createDraftElement(draft));
    }

    syncButton.disabled = drafts.length === 0 || !navigator.onLine;
  }

  async function fetchContext() {
    const response = await fetch("/api/offline-work-reports", {
      cache: "no-store",
      credentials: "same-origin",
    });

    if (response.status === 401 || response.status === 403) {
      throw new Error("Melde dich online an, bevor du Offline-Berichte vorbereitest.");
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
    dateInput.value = getCurrentBerlinDate();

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
          ? "Angemeldet. Entwürfe bleiben lokal, bis du sie manuell synchronisierst."
          : "Offline-Erfassung deaktiviert. Vorhandene Entwürfe kannst du synchronisieren.",
      );
    } catch (error) {
      if (error instanceof TypeError) {
        const previousUserId = localStorage.getItem(userStorageKey);
        if (previousUserId) {
          activeUserId = previousUserId;
          showStatus(
            offlineCaptureEnabled
              ? "Offline. Du kannst einen lokalen Entwurf speichern und später synchronisieren."
              : "Offline-Erfassung deaktiviert. Vorhandene Entwürfe bleiben lokal, bis du wieder online bist.",
          );
        } else {
          showStatus("Keine Verbindung. Melde dich online an, bevor du Offline-Berichte vorbereitest.");
          return;
        }
      } else {
        showStatus(error instanceof Error ? error.message : "Anmeldestatus konnte nicht geprüft werden.");
        return;
      }
    }

    fields.disabled = !offlineCaptureEnabled;
    await renderDrafts();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!offlineCaptureEnabled) {
      showStatus("Offline-Erfassung ist vorübergehend deaktiviert.");
      return;
    }
    if (!activeUserId) {
      showStatus("Melde dich online an, bevor du Offline-Berichte vorbereitest.");
      return;
    }

    const values = new FormData(form);
    const draft = {
      id: crypto.randomUUID(),
      userId: activeUserId,
      orderNumber: String(values.get("orderNumber")).trim(),
      reportDate: String(values.get("reportDate")),
      workPerformed: String(values.get("workPerformed")).trim(),
      usedMaterial: String(values.get("usedMaterial")).trim(),
      result: String(values.get("result")).trim(),
      openItems: String(values.get("openItems")).trim(),
      savedAt: new Date().toISOString(),
    };

    try {
      await saveDraft(draft);
      form.reset();
      dateInput.value = getCurrentBerlinDate();
      await renderDrafts();
      showStatus("Entwurf wurde lokal gespeichert und noch nicht eingereicht.");
    } catch (error) {
      showStatus(error instanceof Error ? error.message : "Entwurf konnte nicht gespeichert werden.");
    }
  });

  syncButton.addEventListener("click", async () => {
    syncButton.disabled = true;
    try {
      if (!navigator.onLine) throw new Error("Keine Internetverbindung. Entwürfe bleiben lokal.");
      activeUserId = await fetchContext();
      localStorage.setItem(userStorageKey, activeUserId);
      const drafts = (await getDrafts()).filter((draft) => draft.userId === activeUserId);
      let synced = 0;
      let failed = 0;
      let firstFailureMessage = "";

      for (const draft of drafts) {
        const response = await fetch("/api/offline-work-reports", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: draft.id,
            orderNumber: draft.orderNumber,
            reportDate: draft.reportDate,
            workPerformed: draft.workPerformed,
            usedMaterial: draft.usedMaterial,
            result: draft.result,
            openItems: draft.openItems,
          }),
        });

        const responseText = await response.text();
        let result;
        try {
          result = JSON.parse(responseText);
        } catch {
          throw new Error("Serverantwort konnte nicht gelesen werden; Entwurf bleibt lokal.");
        }

        if (!response.ok || result.synced !== true) {
          failed += 1;
          if (!firstFailureMessage && typeof result.error === "string") {
            firstFailureMessage = result.error;
          }
          continue;
        }

        await deleteDraft(draft.id);
        synced += 1;
      }

      await renderDrafts();
      showStatus(
        failed === 0
          ? `${synced} Bericht(e) synchronisiert und eingereicht.`
          : `${synced} Bericht(e) synchronisiert; ${failed} Entwurf/Entwürfe bleiben lokal. ${firstFailureMessage}`,
      );
    } catch (error) {
      showStatus(error instanceof Error ? error.message : "Synchronisierung fehlgeschlagen.");
    } finally {
      syncButton.disabled = false;
      await renderDrafts().catch((error) => {
        showStatus(error instanceof Error ? error.message : "Entwürfe konnten nicht geladen werden.");
      });
    }
  });

  window.addEventListener("online", () => {
    showStatus("Verbindung verfügbar. Synchronisiere wartende Entwürfe manuell.");
    void renderDrafts().catch((error) => {
      showStatus(error instanceof Error ? error.message : "Entwürfe konnten nicht geladen werden.");
    });
  });
  window.addEventListener("offline", () => {
    showStatus("Offline. Neue Berichte werden nur lokal gespeichert.");
    void renderDrafts().catch((error) => {
      showStatus(error instanceof Error ? error.message : "Entwürfe konnten nicht geladen werden.");
    });
  });

  void initialize();
})();
