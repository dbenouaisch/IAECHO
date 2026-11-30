import Link from "next/link";
import { historique, tenantBySlug } from "@/lib/config";
import { noterArticle, supprimerArticle, viderHistorique } from "../../actions";

type Row = Record<string, string | number | null>;
type Tri = "date" | "theme" | "note" | "impact";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const IMPACT: Record<string, [string, string]> = { opportunite: ["ok", "Opportunité"], info: ["warn", "Info"], risque: ["ko", "Risque"] };
const NIVEAU: Record<string, number> = { fort: 3, moyen: 2, faible: 1 };
const TYPE: Record<string, number> = { risque: 3, opportunite: 2, info: 1 };
const TRIS: Tri[] = ["date", "theme", "note", "impact"];

/** Impact : d'abord le niveau (fort > moyen > faible), puis le type (risque > opportunité > info). */
const impactRank = (r: Row) => (NIVEAU[String(r.impact_niveau)] ?? 0) * 10 + (TYPE[String(r.impact_type)] ?? 0);

function trier(rows: Row[], tri: Tri, ordre: "asc" | "desc") {
  const s = ordre === "asc" ? 1 : -1;
  const val = (r: Row): number | string => {
    if (tri === "note") return Number(r.score ?? 0);
    if (tri === "impact") return impactRank(r);
    if (tri === "theme") return String(r.theme ?? "").toLocaleLowerCase("fr");
    return new Date(String(r.date_envoi)).getTime();
  };
  return [...rows].sort((a, b) => {
    const x = val(a), y = val(b);
    const c = typeof x === "string" ? x.localeCompare(String(y), "fr") : x - Number(y);
    // à égalité, le plus récent d'abord
    return c !== 0 ? c * s : new Date(String(b.date_envoi)).getTime() - new Date(String(a.date_envoi)).getTime();
  });
}

export type SP = { vue?: string; par?: string; tri?: string; ordre?: string; impact?: string; vide?: string; erreur?: string };

export default async function Articles({ slug, sp }: { slug: string; sp: SP }) {
  const tri: Tri = TRIS.includes(sp.tri as Tri) ? (sp.tri as Tri) : "date";
  const ordre: "asc" | "desc" = sp.ordre === "asc" ? "asc" : "desc";
  const filtre = sp.impact && IMPACT[sp.impact] ? sp.impact : "";
  const t = (await tenantBySlug(slug))!;
  const tous = await historique(t.id, 30);
  const rows = trier(filtre ? tous.filter((r) => r.impact_type === filtre) : tous, tri, ordre);
  const base = `/admin/${slug}/editions?vue=articles`;

  const url = (p: { tri?: string; ordre?: string; impact?: string }) => {
    const q = new URLSearchParams({ vue: "articles" });
    const v = { tri, ordre, impact: filtre, ...p };
    if (v.tri && v.tri !== "date") q.set("tri", v.tri);
    if (v.ordre && v.ordre !== "desc") q.set("ordre", v.ordre);
    if (v.impact) q.set("impact", v.impact);
    return `/admin/${slug}/editions?${q.toString()}`;
  };
  const compte = (k: string) => tous.filter((r) => r.impact_type === k).length;
  const ici = url({});
  const nbPertinents = tous.filter((r) => r.avis === "utile").length;
  const nbNon = tous.filter((r) => r.avis === "hors_sujet").length;
  const TRI_LIB: [Tri, string][] = [["date", "Date"], ["note", "Note"], ["impact", "Impact"], ["theme", "Thème"]];

  // Tri par date : les articles sont regroupés par jour d'envoi.
  const jourDe = (r: Row) => new Date(String(r.date_envoi)).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" });
  const groupes: { titre: string | null; rows: Row[] }[] = [];
  for (const r of rows) {
    const titre = tri === "date" ? jourDe(r) : null;
    const g = groupes[groupes.length - 1];
    if (g && g.titre === titre) g.rows.push(r); else groupes.push({ titre, rows: [r] });
  }

  const pouce = "M7 10v11M7 10l4-8a2.5 2.5 0 0 1 2.5 2.5V9h5.2a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 17.3 21H7m0-11H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3";
  const Ico = ({ d, bas }: { d: string; bas?: boolean }) => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={bas ? { transform: "rotate(180deg)" } : undefined}><path d={d} /></svg>
  );

  return (
    <>
      {sp.vide && <section className="banner ok">Historique effacé. Attention : Echo pourra de nouveau envoyer des sujets déjà traités.</section>}
      {sp.erreur === "confirmation" && <section className="banner ko">Effacement annulé : tapez exactement « {slug} » pour confirmer.</section>}

      <div className="art-resume">
        <div><strong>{tous.length}</strong><span>articles envoyés en 30 jours</span></div>
        <div><strong className="ok">{nbPertinents}</strong><span>jugés pertinents</span></div>
        <div><strong className="ko">{nbNon}</strong><span>jugés hors sujet</span></div>
        <p className="muted">Echo s&apos;en sert pour ne pas renvoyer un même sujet. Votre avis compte dès l&apos;édition suivante.</p>
      </div>

      <div className="art-outils">
        <nav className="onglets petit" aria-label="Filtrer par impact">
          <Link className={filtre === "" ? "on" : ""} aria-current={filtre === "" ? "true" : undefined} href={url({ impact: "" })}>Tous <span className="n">{tous.length}</span></Link>
          {Object.entries(IMPACT).map(([k, [, l]]) => (
            <Link key={k} className={filtre === k ? "on" : ""} aria-current={filtre === k ? "true" : undefined} href={url({ impact: k })}>{l} <span className="n">{compte(k)}</span></Link>
          ))}
        </nav>
        <nav className="art-tri" aria-label="Trier">
          <span className="muted">Trier par</span>
          {TRI_LIB.map(([col, label]) => {
            const on = tri === col;
            return (
              <Link key={col} className={on ? "on" : ""} aria-current={on ? "true" : undefined} href={url({ tri: col, ordre: on && ordre === "desc" ? "asc" : "desc" })} title={on ? "Inverser l'ordre" : `Trier par ${label.toLowerCase()}`}>
                {label}{on ? <span aria-label={ordre === "desc" ? "décroissant" : "croissant"}>{ordre === "desc" ? " ↓" : " ↑"}</span> : null}
              </Link>
            );
          })}
        </nav>
      </div>

      {rows.length === 0 && <div className="empty"><strong>Aucun article pour ce filtre.</strong></div>}
      {groupes.map((g, gi) => (
        <section key={gi} className="art-groupe">
          {g.titre && <h2 className="art-jour">{g.titre.charAt(0).toUpperCase() + g.titre.slice(1)}<span className="muted">{g.rows.length} article{g.rows.length > 1 ? "s" : ""}</span></h2>}
          <ul className="art-liste">
            {g.rows.map((r) => {
              const im = IMPACT[String(r.impact_type)];
              const n = Number(r.score ?? 0);
              return (
                <li key={String(r.id)} className={r.avis === "utile" ? "avis-ok" : r.avis === "hors_sujet" ? "avis-ko" : ""}>
                  <div className="art-c">
                    <div className="art-tags">
                      {im && <span className={`ed-impact ${im[0]}`}>{im[1]}{r.impact_niveau ? <small>{String(r.impact_niveau)}</small> : null}</span>}
                      {r.theme && <span className="art-theme">{String(r.theme)}</span>}
                    </div>
                    {r.url ? <a className="art-t" href={String(r.url)} target="_blank" rel="noreferrer">{String(r.titre)}</a> : <span className="art-t">{String(r.titre)}</span>}
                    <div className="ed-art-m">
                      {r.source && <span>{String(r.source)}</span>}
                      {tri !== "date" && <span>{fmt(String(r.date_envoi))}</span>}
                      {n > 0 && <span className="ed-note" aria-label={`Note ${n} sur 5`} title={`Note ${n}/5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? "on" : ""} />)}</span>}
                    </div>
                  </div>
                  <div className="art-act">
                    <div className="art-vote" role="group" aria-label={`Pertinence de « ${r.titre} »`}>
                      {([["utile", "Pertinent", "ok", false], ["hors_sujet", "Hors sujet", "ko", true]] as const).map(([v, label, cls, bas]) => (
                        <form key={v} action={noterArticle}>
                          <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={String(r.id)} />
                          <input type="hidden" name="valeur" value={v} /><input type="hidden" name="retour" value={ici} />
                          <button className={`${cls}${r.avis === v ? " on" : ""}`} type="submit" aria-pressed={r.avis === v} title={r.avis === v ? "Cliquer pour retirer votre avis" : label}>
                            <Ico d={pouce} bas={bas} /><span>{label}</span>
                          </button>
                        </form>
                      ))}
                    </div>
                    <form action={supprimerArticle}>
                      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={String(r.id)} /><input type="hidden" name="retour" value={ici} />
                      <button className="art-suppr" type="submit" aria-label={`Supprimer « ${r.titre} » de l'historique`} title="Supprimer de l'historique">
                        <Ico d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {tous.length > 0 && (
        <details className="card danger">
          <summary><strong>Effacer tout l&apos;historique</strong> <span className="muted">({tous.length} articles)</span></summary>
          <p className="muted">Echo ne saura plus quels sujets il a déjà envoyés et pourra les renvoyer. Les notes de pertinence sont conservées. Action irréversible.</p>
          <form action={viderHistorique} className="row" style={{ alignItems: "flex-end" }}>
            <input type="hidden" name="slug" value={slug} />
            <div style={{ flex: "1 1 220px" }}><label htmlFor="confirme">Pour confirmer, tapez « {slug} »</label><input id="confirme" name="confirme" type="text" autoComplete="off" required /></div>
            <button className="btn d" type="submit">Tout effacer</button>
          </form>
        </details>
      )}
    </>
  );
}
