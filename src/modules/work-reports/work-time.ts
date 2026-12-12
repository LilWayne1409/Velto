function partsAt(timestamp: number, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(timestamp));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function localWorkTimeToUtc(value: string, timezone: string): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error("Bitte gib einen gültigen Arbeitszeitpunkt ein.");
  }
  const wallTime = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(wallTime) || new Date(wallTime).toISOString().slice(0, 16) !== value) {
    throw new Error("Bitte gib einen gültigen Arbeitszeitpunkt ein.");
  }

  const offsets = new Set<number>();
  for (let hours = -48; hours <= 48; hours += 6) {
    const sample = wallTime + hours * 3_600_000;
    const sampleLocal = Date.parse(`${partsAt(sample, timezone)}:00Z`);
    offsets.add(sampleLocal - sample);
  }
  const candidates = [...offsets]
    .map((offset) => wallTime - offset)
    .filter((timestamp) => partsAt(timestamp, timezone) === value);
  if (candidates.length !== 1) {
    throw new Error("Dieser Zeitpunkt ist wegen der Zeitumstellung ungültig oder mehrdeutig. Bitte wähle eine eindeutige Uhrzeit.");
  }
  return new Date(candidates[0]).toISOString();
}

export function workTimeInputValue(value: string | null, timezone: string): string {
  return value ? partsAt(Date.parse(value), timezone) : "";
}

export function parseWorkTimes(start: string, end: string, timezone: string) {
  const startedAt = localWorkTimeToUtc(start, timezone);
  const endedAt = localWorkTimeToUtc(end, timezone);
  if (startedAt && endedAt && endedAt < startedAt) {
    throw new Error("Das Arbeitsende darf nicht vor dem Arbeitsbeginn liegen.");
  }
  return { startedAt, endedAt };
}

export function parseReportTimeInputs(
  input: { startDate: string; startTime: string; endDate: string; endTime: string; reportDate: string },
  timezone: string,
) {
  if (Boolean(input.startDate) !== Boolean(input.startTime)) {
    throw new Error("Bitte für den Arbeitsbeginn Datum und Uhrzeit auswählen oder beide Felder leer lassen.");
  }
  if (Boolean(input.endDate) !== Boolean(input.endTime)) {
    throw new Error("Bitte für das Arbeitsende Datum und Uhrzeit auswählen oder beide Felder leer lassen.");
  }
  const { startedAt, endedAt } = parseWorkTimes(
    input.startDate ? `${input.startDate}T${input.startTime}` : "",
    input.endDate ? `${input.endDate}T${input.endTime}` : "",
    timezone,
  );
  return { startedAt, endedAt, reportDate: input.startDate || input.endDate || input.reportDate };
}
