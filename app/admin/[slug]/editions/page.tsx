import Link from "next/link";
import { executions, tenantBySlug } from "@/lib/config";
import { sql } from "@/lib/db";
import Articles, { type SP } from "./Articles";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
const statutTag = (s: string) => <span className={`tag ${s === "succes" ? "ok" : s === "echec" ? "ko" : "warn"}`}>{s === "succes" ? "Envoyée" : s === "echec" ? "Échec" : "Rien à envoyer"}</span>;
const REJETS: Record<string, string> = { trop_ancien: "trop anciens", doublon_historique: "déjà envoyés", doublon_edition: "doublons dans l'édition", mot_exclu: "mot exclu", note_insuffisante: "note insuffisante", plafond: "au-delà du plafond", hors_sujet: "hors sujet", date_inconnue_non_verifiable: "date invérifiable" };

type Art = { id: number; date_envoi: string; theme: string | null; titre: string; url: string | null; source: string | null; score: number | null; impact_type: string | null; impact_niveau: string | null; destinataires: string[] | null };

export default async function Editions({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const vue = sp.vue === "articles" ? "articles" : "editions";
  const t = (await tenantBySlug(slug))!;
  const base = `/admin/${slug}/editions`;

  const onglets = (
    <div className="row seg period" role="tablist">
      <Link role="tab" aria-selected={vue === "editions"} className={`btn s ${vue === "editions" ? "p" : ""}`} href={base}>Éditions</Link>
      <Link role="tab" aria-selected={vue === "articles"} className={`btn s ${vue === "articles" ? "p" : ""}`} href={`${base}?vue=articles`}>Articles envoyés</Link>
      <Link role="tab" aria-selected={false} className="btn s" href={`/admin/${slug}/retours`}>Retours des lecteurs</Link>
    </div>
  );

  if (vue === "articles") {
    return (<><div className="row between"><h1>Éditions</h1>{onglets}</div><Articles slug={slug} sp={sp} /></>);
  }

  const [rows, arts] = await Promise.all([
    executions(t.id, 40),
    sql()`SELECT id, date_envoi, theme, titre, url, source, score, impact_type, impact_niveau, destinataires FROM historique
      WHERE tenant_id = ${t.id} AND date_envoi > now() - interval '60 days' ORDER BY date_envoi DESC`.then((r) => r as unknown as Art[]),
  ]);
  // Rattache les articles archivés à l'exécution qui les a envoyés (fenêtre : durée de l'exécution + 3 minutes).
  const articlesDe = (e: Record<string, any>) => {
    const fin = new Date(e.created_at).getTime() + 3 * 60e3;
    const debut = new Date(e.created_at).getTime() - ((e.duree_secondes ?? 600) + 180) * 1e3;
    return arts.filter((a) => { const d = new Date(a.date_envoi).getTime(); return d >= debut && d <= fin; });
  };

  return (
    <>
      <div className="row between"><h1>Éditions</h1>{onglets}</div>
      <p className="muted" style={{ margin: 0 }}>Une ligne par passage d&apos;Echo : ce qui a été collecté, retenu, envoyé et à qui. Dépliez une édition pour voir ses articles et les raisons des écarts. L&apos;onglet « Articles envoyés » permet de trier, noter la pertinence et supprimer.</p>
      {rows.map((e) => {
        const liste = e.mode === "reel" ? articlesDe(e) : [];
        const dests = [...new Set(liste.flatMap((a) => a.destinataires ?? []))];
        const d = (e.details ?? {}) as Record<string, any>;
        const rejets: [string, number][] = Object.entries(d.rejets ?? {}).map(([k, v]) => [k, Number(v)]);
        const col = e.articles_collectes ?? 0, ret = e.articles_retenus ?? 0;
        return (
          <details key={e.id} className="card edition" open={rows[0]?.id === e.id}>
            <summary>
              <div className="row between" style={{ width: "100%" }}>
                <div className="row" style={{ gap: 10 }}>
                  {statutTag(e.statut)}
                  <strong>{fmt(e.created_at)}</strong>
                  <span className="muted">{e.mode === "test" ? "test" : "réel"}{e.duree_secondes ? ` · ${Math.max(1, Math.round(e.duree_secondes / 60))} min` : ""}</span>
                </div>
                <div className="row edition-chiffres">
                  <span><strong>{col}</strong> collectés</span>
                  <span><strong>{ret}</strong> retenu{ret > 1 ? "s" : ""}</span>
                  <span><strong>{e.mails_envoyes ?? 0}</strong> mail{(e.mails_envoyes ?? 0) > 1 ? "s" : ""}</span>
                </div>
              </div>
              {e.resume && <div className="muted edition-resume">{e.resume}</div>}
              {e.erreur && <div className="edition-resume" style={{ color: "var(--ko)" }}>Erreur : {e.erreur}</div>}
            </summary>
            <div className="edition-corps">
              {col > 0 && (
                <div className="entonnoir" aria-label="Entonnoir de sélection">
                  <div className="ent-seg" style={{ flex: Math.max(ret, 0.0001), background: "var(--ok)" }} title={`${ret} retenus`} />
                  {rejets.map(([k, n]) => <div key={k} className="ent-seg" style={{ flex: n, background: "#D5D9E2" }} title={`${n} ${REJETS[k] ?? k}`} />)}
                </div>
              )}
              {rejets.length > 0 && <p className="muted" style={{ margin: "6px 0 10px", fontSize: 13 }}>Écartés : {rejets.sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${REJETS[k] ?? k}`).join(" · ")}</p>}
              {dests.length > 0 && <p style={{ margin: "0 0 10px", fontSize: 14 }}><strong>Envoyé à :</strong> {dests.join(", ")}</p>}
              {liste.length > 0 ? (
                <ul className="edition-arts">
                  {liste.map((a) => (
                    <li key={a.id}>
                      <span className={`tag ${a.impact_type === "opportunite" ? "ok" : a.impact_type === "risque" ? "ko" : "warn"}`}>{a.impact_type === "opportunite" ? "Opportunité" : a.impact_type === "risque" ? "Risque" : "Info"}{a.impact_niveau ? ` · ${a.impact_niveau}` : ""}</span>
                      {a.url ? <a href={a.url} target="_blank" rel="noreferrer">{a.titre}</a> : a.titre}
                      <span className="muted"> · {a.theme ?? "—"}{a.source ? ` · ${a.source}` : ""}{a.score ? ` · ${a.score}/5` : ""}</span>
                    </li>
                  ))}
                </ul>
              ) : e.statut === "succes" && e.mode === "reel" ? <p className="muted" style={{ margin: 0 }}>Articles non retrouvés dans l&apos;archive.</p> : null}
              {Array.isArray(d.flux_illisibles) && d.flux_illisibles.length > 0 && <p className="muted" style={{ margin: "10px 0 0", fontSize: 13 }}>Flux illisibles : {d.flux_illisibles.join(", ")}</p>}
              {Array.isArray(d.themes_non_couverts) && d.themes_non_couverts.length > 0 && <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>Thèmes non couverts : {d.themes_non_couverts.join(", ")}</p>}
              {e.details && <details style={{ marginTop: 10 }}><summary className="muted" style={{ cursor: "pointer", fontSize: 13 }}>Compte rendu technique</summary><pre>{JSON.stringify(e.details, null, 2)}</pre></details>}
            </div>
          </details>
        );
      })}
      {!rows.length && <div className="empty"><div className="empty-ico" aria-hidden="true">📬</div><strong>Aucune édition pour l&apos;instant</strong><span>La première apparaîtra ici après le prochain passage d&apos;Echo.</span></div>}
    </>
  );
}
