const WEEKDAYS_ORDER = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

// Returns { year, month, day } in Europe/Helsinki timezone
export function getHelsinkiDateParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Helsinki",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const [year, month, day] = formatter.format(date).split("-").map(Number);
  return { year, month, day };
}

// Normalizes any date to 00:00:00 UTC of its Monday in Europe/Helsinki
export function getMondayUtcFromHelsinkiDate(date = new Date()) {
  const { year, month, day } = getHelsinkiDateParts(date);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = utcDate.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  utcDate.setUTCDate(utcDate.getUTCDate() + diffToMonday);
  return utcDate;
}

// ISO 8601 week number (1..53) for display in UI (e.g., "Week 49")
export function getIsoWeekNumber(utcDate) {
  const target = new Date(
    Date.UTC(
      utcDate.getUTCFullYear(),
      utcDate.getUTCMonth(),
      utcDate.getUTCDate(),
    ),
  );
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
}

// Resolves which active rotating set applies to a given week
export function resolveActiveRotatingSet(
  rotatingSets,
  anchorMondayDate,
  targetDate = new Date(),
) {
  const targetMonday = getMondayUtcFromHelsinkiDate(targetDate);
  const isoWeek = getIsoWeekNumber(targetMonday);

  if (!rotatingSets.length) {
    return { activeSet: null, isoWeek, targetMonday, weeksElapsed: 0 };
  }

  const anchorMonday = anchorMondayDate
    ? getMondayUtcFromHelsinkiDate(new Date(anchorMondayDate))
    : targetMonday;

  const msPerWeek = 7 * 24 * 60 * 60 * 1000;
  const weeksElapsed = Math.round((targetMonday - anchorMonday) / msPerWeek);
  const count = rotatingSets.length;
  const index = ((weeksElapsed % count) + count) % count;

  return {
    activeSet: rotatingSets[index],
    isoWeek,
    targetMonday,
    weeksElapsed,
  };
}

export { WEEKDAYS_ORDER };
