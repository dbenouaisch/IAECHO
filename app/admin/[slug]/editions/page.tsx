import { executions, published, tenantBySlug } from "@/lib/config";
import { sql } from "@/lib/db";
import Articles, { type SP } from "./Articles";
import EnTete from "./EnTete";

export const dynamic = "force-dynamic";

const TZ = { timeZone: "Europe/Paris" } as const;
const jour = (d: string) => new Date(d).toLocaleDateString("fr-FR", { ...TZ, weekday: "long", day: "numeric", month: "long" });
const heure = (d: string) => new Date(d).toLocaleTimeString("fr-FR", { ...TZ, hour: "2-digit", minute: "2-digit" });
const numJour = (d: string) => new Date(d).toLocaleDateString("fr-FR", { ...TZ, day: "numeric" });
const mois = (d: string) => new Date(d).toLocaleDateString("fr-FR", { ...TZ, month: "short" }).replace(".", "");
const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const STATUT: Record<string, [string, string]> = { succes: ["ok", "Envoyée"], echec: ["ko", "Échec"], rien_a_envoyer: ["neutre", "Rien à envoyer"] };
const REJETS: Record<string, string> = {
  trop_ancien: "trop anciens", doublon_historique: "déjà envoyés", doublon_edition: "doublons", mot_exclu: "mot exclu",
  note_insuffisante: "note insuffisante", plafond: "au-delà du plafond", hors_sujet: "hors sujet", hors_theme: "hors thème",
  hors_france: "hors de France", hors_mots_cles: "sans mot-clé", date_inconnue_non_verifiable: "date invérifiable",
};
// Teintes des écartés : du plus foncé au plus clair, dans l'ordre d'importance.
const GRIS = ["#8E97AE", "#A6AEC1", "#BCC2D1", "#CFD4DF", "#DDE1E9", "#E8EBF0"];
const IMPACT: Record<string, [string, string]> = { opportunite: ["ok", "Opportunité"], risque: ["ko", "Risque"], info: ["warn", "Info"] };

type Art = { id: number; date_envoi: string; theme: string | null; titre: string; url: string | null; source: string | null; score: number | null; impact_type: string | null; impact_niveau: string | null; destinataires: string[] | null };

function Note({ n }: { n: number | null }) {
  if (!n) return null;
  return (
    <span className="ed-note" aria-label={`Note ${n} sur 5`} title={`Note ${n}/5`}>
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? "on" : ""} />)}
    </span>
  );
}

export default async function Editions({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const t = (await tenantBySlug(slug))!;

  if (sp.vue === "articles") {
    return (<><EnTete slug={slug} actif="articles" /><Articles slug={slug} sp={sp} /></>);
  }

  const [rows, arts, p] = await Promise.all([
    executions(t.id, 40),
    sql()`SELECT id, date_envoi, theme, titre, url, source, score, impact_type, impact_niveau, destinataires FROM historique
      WHERE tenant_id = ${t.id} AND date_envoi > now() - interval '60 days' ORDER BY date_envoi DESC`.then((r) => r as unknown as Art[]),
    published(t.id),
  ]);
  const annuaire = new Map<string, string>(((p?.data?.destinataires ?? []) as { email?: string; nom?: string }[])
    .filter((d) => d.email).map((d) => [String(d.email).toLowerCase(), String(d.nom || d.email)]));
  const nom = (email: string) => annuaire.get(email.toLowerCase()) ?? email;

  // Rattache les articles archivés à l'exécution qui les a envoyés (fenêtre : durée de l'exécution + 3 minutes).
  const articlesDe = (e: Record<string, any>) => {
    const fin = new Date(e.created_at).getTime() + 3 * 60e3;
    const debut = new Date(e.created_at).getTime() - ((e.duree_secondes ?? 600) + 180) * 1e3;
    return arts.filter((a) => { const d = new Date(a.date_envoi).getTime(); return d >= debut && d <= fin; });
  };

  return (
    <>
      <EnTete slug={slug} actif="editions" />

      <div className="ed-liste">
        {rows.map((e, idx) => {
          const liste = e.mode === "reel" ? articlesDe(e) : [];
          const dests = [...new Set(liste.flatMap((a) => a.destinataires ?? []))];
          const d = (e.details ?? {}) as Record<string, any>;
          const rejets: [string, number][] = Object.entries(d.rejets ?? {}).map(([k, v]) => [k, Number(v)] as [string, number]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
          const col = e.articles_collectes ?? 0, ret = e.articles_retenus ?? 0, mails = e.mails_envoyes ?? 0;
          const [cls, lib] = STATUT[e.statut] ?? ["neutre", e.statut];
          const parImpact = { risque: 0, opportunite: 0, info: 0 } as Record<string, number>;
          for (const a of liste) parImpact[a.impact_type ?? "info"] = (parImpact[a.impact_type ?? "info"] ?? 0) + 1;
          return (
            <details key={e.id} className={`ed ed-${cls}`} open={idx === 0}>
              <summary>
                <div className="ed-date" aria-hidden="true"><span className="j">{numJour(e.created_at)}</span><span className="m">{mois(e.created_at)}</span></div>
                <div className="ed-main">
                  <div className="ed-titre">
                    <h2>{maj(jour(e.created_at))}</h2>
                    <span className={`ed-statut ${cls}`}>{lib}</span>
                    {e.mode === "test" && <span className="ed-statut test">Test</span>}
                  </div>
                  <div className="ed-meta">
                    {heure(e.created_at)}{e.duree_secondes ? ` · ${Math.max(1, Math.round(e.duree_secondes / 60))} min de travail` : ""}
                    {dests.length > 0 && ` · ${dests.length} destinataire${dests.length > 1 ? "s" : ""}`}
                  </div>
                  {e.resume && <p className="ed-resume">{e.resume}</p>}
                  {e.erreur && <p className="ed-erreur">Erreur : {e.erreur}</p>}
                </div>
                <dl className="ed-chiffres">
                  <div><dt>lus</dt><dd>{col}</dd></div>
                  <div className="fl" aria-hidden="true">→</div>
                  <div><dt>retenus</dt><dd className="ret">{ret}</dd></div>
                  <div className="fl" aria-hidden="true">→</div>
                  <div><dt>mail{mails > 1 ? "s" : ""}</dt><dd>{mails}</dd></div>
                </dl>
                <svg className="ed-chev" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              </summary>

              <div className="ed-corps">
                {col > 0 && (
                  <section className="ed-bloc">
                    <h3>Sélection</h3>
                    <div className="ed-barre" role="img" aria-label={`${ret} retenus sur ${col} articles lus`}>
                      <span style={{ flex: Math.max(ret, 0.0001), background: "var(--ok)" }} />
                      {rejets.map(([k, n], i) => <span key={k} style={{ flex: n, background: GRIS[Math.min(i, GRIS.length - 1)] }} />)}
                    </div>
                    <ul className="ed-legende">
                      <li><i style={{ background: "var(--ok)" }} /><strong>{ret}</strong> retenus</li>
                      {rejets.map(([k, n], i) => <li key={k}><i style={{ background: GRIS[Math.min(i, GRIS.length - 1)] }} />{n} {REJETS[k] ?? k.replace(/_/g, " ")}</li>)}
                    </ul>
                  </section>
                )}

                {dests.length > 0 && (
                  <section className="ed-bloc">
                    <h3>Envoyé à</h3>
                    <ul className="ed-dests">
                      {dests.map((m) => <li key={m} title={m}><span className="av" aria-hidden="true">{nom(m).charAt(0).toUpperCase()}</span>{nom(m)}</li>)}
                    </ul>
                  </section>
                )}

                {liste.length > 0 ? (
                  <section className="ed-bloc">
                    <div className="ed-bloc-h">
                      <h3>Articles envoyés</h3>
                      <span className="muted">{liste.length} · {[["risque", "risque"], ["opportunite", "opportunité"], ["info", "info"]].filter(([k]) => parImpact[k]).map(([k, l]) => `${parImpact[k]} ${l}${parImpact[k] > 1 ? "s" : ""}`).join(" · ")}</span>
                    </div>
                    <ol className="ed-arts">
                      {liste.map((a) => {
                        const [ic, il] = IMPACT[a.impact_type ?? "info"] ?? IMPACT.info;
                        return (
                          <li key={a.id}>
                            <span className={`ed-impact ${ic}`}>{il}{a.impact_niveau ? <small>{a.impact_niveau}</small> : null}</span>
                            <div className="ed-art">
                              {a.url ? <a href={a.url} target="_blank" rel="noreferrer">{a.titre}</a> : <span>{a.titre}</span>}
                              <div className="ed-art-m">
                                {a.theme && <span className="th">{a.theme}</span>}
                                {a.source && <span>{a.source}</span>}
                                <Note n={a.score} />
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                ) : e.statut === "succes" && e.mode === "reel" ? <p className="muted" style={{ margin: 0 }}>Articles non retrouvés dans l&apos;archive.</p> : null}

                {(Array.isArray(d.flux_illisibles) && d.flux_illisibles.length > 0) || (Array.isArray(d.themes_non_couverts) && d.themes_non_couverts.length > 0) ? (
                  <section className="ed-bloc ed-alerte">
                    {Array.isArray(d.flux_illisibles) && d.flux_illisibles.length > 0 && <p><strong>Flux illisibles :</strong> {d.flux_illisibles.join(", ")}</p>}
                    {Array.isArray(d.themes_non_couverts) && d.themes_non_couverts.length > 0 && <p><strong>Thèmes non couverts :</strong> {d.themes_non_couverts.join(", ")}</p>}
                  </section>
                ) : null}

                {e.details && <details className="ed-tech"><summary>Compte rendu technique</summary><pre>{JSON.stringify(e.details, null, 2)}</pre></details>}
              </div>
            </details>
          );
        })}
      </div>
      {!rows.length && <div className="empty"><div className="empty-ico" aria-hidden="true">📬</div><strong>Aucune édition pour l&apos;instant</strong><span>La première apparaîtra ici après le prochain passage d&apos;Echo.</span></div>}
    </>
  );
}
