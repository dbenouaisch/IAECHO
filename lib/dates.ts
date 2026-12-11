/** Formats de date français, à l'heure de Paris (le serveur tourne en UTC). Un seul endroit pour les changer. */
export const FORMATS = {
  /** « 8 déc. » */
  jourCourt: { timeZone: "Europe/Paris", day: "numeric", month: "short" },
  /** « 8 déc. 2026 » */
  jourCourtAnnee: { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" },
  /** « mardi 8 décembre » */
  jourLong: { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" },
  /** « 8 déc. 2026, 07:55 » */
  dateHeure: { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" },
  /** « 08/12/2026 07:55 » */
  dateHeureCourte: { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;
