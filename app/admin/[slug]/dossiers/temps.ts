/** Petits outils de dates des pages « Dossiers suivis » (dates AAAA-MM-JJ, sans fuseau). */
const D = (d: string) => new Date(d + "T12:00:00Z");
export const jourNum = (d: string) => D(d).toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric" });
export const moisC = (d: string) => D(d).toLocaleDateString("fr-FR", { timeZone: "UTC", month: "short" }).replace(".", "");
export const jourSem = (d: string) => D(d).toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long" });
export const dateLongue = (d: string) => D(d).toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const dateCourte = (d: string) => D(d).toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
export const fmt = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });
export const ecart = (d: string, auj: string) => Math.round((D(d).getTime() - D(auj).getTime()) / 864e5);
export const libelleJ = (j: number) => (j < 0 ? (j === -1 ? "hier" : `il y a ${-j} j`) : j === 0 ? "aujourd'hui" : j === 1 ? "demain" : `J-${j}`);
export const tonJ = (j: number) => (j < 0 ? "neutre" : j <= 2 ? "ko" : j <= 7 ? "warn" : "ok");
