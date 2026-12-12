/** A party night is 10:00 Europe/Madrid on day D through 09:59 the next morning. */

export type MadridParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export function madridParts(ms: number): MadridParts {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const num = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  const hour = num("hour");
  return {
    year: num("year"),
    month: num("month"),
    day: num("day"),
    hour: hour === 24 ? 0 : hour,
    minute: num("minute"),
    second: num("second"),
  };
}

export function shiftMadridDay(year: number, month: number, day: number, delta: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + delta);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

export function nightKeyFromParts(parts: Pick<MadridParts, "year" | "month" | "day" | "hour">) {
  const base = parts.hour < 10 ? shiftMadridDay(parts.year, parts.month, parts.day, -1) : parts;
  return `${base.year}-${String(base.month).padStart(2, "0")}-${String(base.day).padStart(2, "0")}`;
}

export function nightKeyFromMs(ms: number) {
  return nightKeyFromParts(madridParts(ms));
}

export function nightLabel(key: string) {
  if (!isNightKey(key)) return "Noche";
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  const weekday = new Intl.DateTimeFormat("es-ES", { weekday: "long", timeZone: "UTC" }).format(date);
  const dayNum = new Intl.DateTimeFormat("es-ES", { day: "numeric", timeZone: "UTC" }).format(date);
  const monthName = new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" })
    .format(date)
    .replace(".", "");
  return `Noche del ${weekday} ${dayNum} ${monthName}`;
}

export function isNightKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function nightChoices(selected: string) {
  const [year, month, day] = selected.split("-").map(Number);
  const keys = [-1, 0, 1].map((delta) => {
    const shifted = shiftMadridDay(year, month, day, delta);
    return `${shifted.year}-${String(shifted.month).padStart(2, "0")}-${String(shifted.day).padStart(2, "0")}`;
  });
  return keys.filter(isNightKey).map((key) => ({ key, label: nightLabel(key) }));
}

/** Interpret a camera clock reading as Europe/Madrid wall time. */
export function madridLocalToMs(year: number, month: number, day: number, hour: number, minute: number, second: number) {
  let utc = Date.UTC(year, month - 1, day, hour - 1, minute, second);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const got = madridParts(utc);
    const want = Date.UTC(year, month - 1, day, hour, minute, second);
    const have = Date.UTC(got.year, got.month - 1, got.day, got.hour, got.minute, got.second);
    if (want === have) break;
    utc += want - have;
  }
  return utc;
}

export function formatMadridTime(iso: string) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    hour: "2-digit",
    minute: "2-digit",
  }).format(ms);
}
