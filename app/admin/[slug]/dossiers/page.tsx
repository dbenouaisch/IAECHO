import Link from "next/link";
import { published, tenantBySlug } from "@/lib/config";
import { vue } from "@/lib/themes";
import { etapes, listeDossiers, prochainesEcheances, themesDossiers } from "@/lib/decision";
import { sql } from "@/lib/db";
import { clôturerDossier, creerDossier, ajouterEtape, saveThemesDossier } from "../../actions";

export const dynamic = "force-dynamic";

const fmtD = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });
const fmt = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });
const joursAvant = (d: string) => Math.round((new Date(d + "T12:00:00").getTime() - Date.now()) / 864e5);

export default async function Dossiers({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ id?: string; clos?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const t = (await tenantBySlug(slug))!;
  const [dossiers, ech] = await Promise.all([listeDossiers(t.id, sp.clos ? undefined : "ouvert"), prochainesEcheances(t.id, 45)]);
  const ouvert = sp.id ? dossiers.find((d) => String(d.id) === sp.id) ?? null : null;
  const [et, arts] = ouvert ? await Promise.all([etapes(ouvert.id, 40), sql()`SELECT titre, url, source, date_envoi FROM historique WHERE dossier_id = ${ouvert.id} ORDER BY date_envoi DESC LIMIT 20` as unknown as Promise<{ titre: string; url: string | null; source: string | null; date_envoi: string }[]>]) : [[], []];
  const base = `/admin/${slug}/dossiers`;
  // Thèmes de chaque dossier : choisis ici, sinon déduits de ses articles.
  const cfg = (await published(t.id))?.data ?? {};
  const td = await themesDossiers(t.id, cfg);
  const themesCfg = vue(cfg).themes;
  const nomsDe = (id: number) => td.get(Number(id))?.noms ?? [];
  const SANS = "Sans thème pour l'instant";
  const ordre = [...vue(cfg).themes.map((x) => x.nom), SANS];
  const groupes = [...new Set(dossiers.flatMap((d) => (nomsDe(d.id).length ? nomsDe(d.id) : [SANS])))].sort((x, y) => (ordre.indexOf(x) + 1 || 99) - (ordre.indexOf(y) + 1 || 99));

  return (
    <>
      <div className="row between"><h1>Dossiers suivis</h1><Link className={`btn s ${sp.clos ? "p" : ""}`} href={sp.clos ? base : `${base}?clos=1`}>{sp.clos ? "Masquer les dossiers clos" : "Voir les dossiers clos"}</Link></div>
      <p className="muted" style={{ margin: 0 }}>Les sujets qui vivent dans le temps : une loi en discussion, un concurrent, une réforme. Echo les ouvre, cherche chaque matin leur prochaine étape, tient la chronologie et les échéances, et les clôt quand le sujet est terminé : rien à tenir à jour. Ils sont classés par thème (un dossier peut en avoir plusieurs, modifiables en l&apos;ouvrant), et chaque lecteur ne retrouve dans son récap que les dossiers de ses thèmes, une seule fois.</p>

      {ech.length > 0 && (
        <section className="card" style={{ borderLeft: "4px solid var(--accent)" }}>
          <h2 style={{ margin: 0 }}>Échéances à venir</h2>
          <ul className="ech">
            {ech.map((e, i) => { const j = joursAvant(e.date); return (
              <li key={i}><span className={`tag ${j < 0 ? "" : j <= 3 ? "ko" : j <= 10 ? "warn" : "ok"}`}>{j < 0 ? "passée" : j === 0 ? "aujourd'hui" : j === 1 ? "demain" : `J-${j}`}</span><strong>{fmtD(e.date)}</strong> {e.libelle} <Link href={`${base}?id=${e.dossier_id}`} className="muted">· {e.dossier}</Link></li>
            ); })}
          </ul>
        </section>
      )}

      {ouvert && (
        <section className="card dossier-detail">
          <div className="row between"><div><h2 style={{ margin: 0 }}>{ouvert.nom} <span className={`tag ${ouvert.statut === "ouvert" ? "ok" : ""}`}>{ouvert.statut}</span></h2>{ouvert.description && <p className="muted" style={{ margin: "4px 0 0" }}>{ouvert.description}</p>}</div><Link href={base}>Fermer</Link></div>
          {ouvert.etat && <p className="dossier-etat"><strong>Où en est-on :</strong> {ouvert.etat}</p>}
          {ouvert.echeances.length > 0 && <p style={{ margin: 0, fontSize: 14 }}><strong>Échéances :</strong> {ouvert.echeances.map((e) => `${fmtD(e.date)} · ${e.libelle}`).join(" — ")}</p>}
          <details className="pli">
            <summary><strong>Thèmes</strong> <span className="muted">{nomsDe(ouvert.id).join(", ") || "aucun pour l'instant : visible par tous les lecteurs"}{!td.get(Number(ouvert.id))?.choisis && nomsDe(ouvert.id).length ? " (déduit des articles)" : ""}</span></summary>
          <form action={saveThemesDossier} style={{ margin: "8px 0 0" }}>
            <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={ouvert.id} />
            <div className="row" style={{ gap: "6px 16px", margin: "8px 0" }}>
              {themesCfg.map((x) => <label key={x.id} style={{ display: "flex", gap: 6, alignItems: "center", fontWeight: 400 }}><input type="checkbox" name="themes" value={x.id} defaultChecked={nomsDe(ouvert.id).includes(x.nom)} style={{ width: "auto" }} />{x.nom}</label>)}
            </div>
            <div className="row" style={{ alignItems: "center" }}><button className="btn s" type="submit">Enregistrer les thèmes</button><span className="muted" style={{ fontSize: 12.5 }}>Seuls les lecteurs abonnés à l&apos;un de ces thèmes voient ce dossier, une seule fois. Aucun coché : le thème est déduit des articles.</span></div>
          </form>
          </details>
          <details className="pli">
            <summary><strong>Chronologie</strong> <span className="muted">{et.length} étape{et.length > 1 ? "s" : ""}{arts.length ? `, ${arts.length} article${arts.length > 1 ? "s" : ""}` : ""}</span></summary>
          <ol className="timeline">
            {et.map((x) => <li key={x.id}><span className="tl-date">{fmtD(x.date)}</span><span>{x.texte}{x.url && <> <a href={x.url} target="_blank" rel="noreferrer">source</a></>}</span></li>)}
            {!et.length && <li className="muted">Aucune étape pour l&apos;instant.</li>}
          </ol>
          {arts.length > 0 && <><h3 style={{ margin: "12px 0 6px", fontSize: 15 }}>Articles rattachés</h3><ul className="edition-arts">{arts.map((a, i) => <li key={i}><span className="muted">{fmt(a.date_envoi)}</span>{a.url ? <a href={a.url} target="_blank" rel="noreferrer">{a.titre}</a> : a.titre}{a.source && <span className="muted">· {a.source}</span>}</li>)}</ul></>}
          <form action={ajouterEtape} className="row" style={{ marginTop: 12, alignItems: "flex-end" }}>
            <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={ouvert.id} />
            <div style={{ flex: "1 1 260px" }}><label htmlFor="texte">Ajouter une étape</label><input id="texte" name="texte" type="text" required placeholder="Ce qui s'est passé, en une phrase" /></div>
            <div><label htmlFor="date">Date</label><input id="date" name="date" type="date" defaultValue={new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })} /></div>
            <button className="btn s" type="submit">Ajouter</button>
          </form>
          </details>
          <form action={clôturerDossier} className="row" style={{ marginTop: 10 }}>
            <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={ouvert.id} /><input type="hidden" name="statut" value={ouvert.statut === "ouvert" ? "clos" : "ouvert"} />
            <button className={`btn s ${ouvert.statut === "ouvert" ? "d" : ""}`} type="submit">{ouvert.statut === "ouvert" ? "Clore ce dossier" : "Rouvrir ce dossier"}</button>
          </form>
        </section>
      )}

      {groupes.map((g) => (
        <section key={g} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 style={{ margin: "6px 0 0", fontSize: 17 }}>{g} <span className="tag" style={{ marginLeft: 6 }}>{dossiers.filter((d) => (nomsDe(d.id).length ? nomsDe(d.id) : [SANS]).includes(g)).length}</span></h2>
          {g === SANS && <p className="muted" style={{ margin: 0, fontSize: 13 }}>Le thème se déduit des articles rattachés : il apparaîtra dès le premier article. D&apos;ici là, ces dossiers figurent dans le récap de tous les lecteurs.</p>}
      <div className="grid dossiers">
        {dossiers.filter((d) => (nomsDe(d.id).length ? nomsDe(d.id) : [SANS]).includes(g)).map((d) => (
          <Link key={d.id} href={`${base}?id=${d.id}`} className={`card dossier-card${d.statut === "clos" ? " clos" : ""}`}>
            <div className="row between"><strong style={{ fontSize: 16 }}>{d.nom}</strong><span className="muted" style={{ fontSize: 12 }}>maj {fmt(d.updated_at)}</span></div>
            {d.etat ? <p style={{ margin: 0, fontSize: 14 }}>{d.etat}</p> : d.derniere_etape ? <p className="muted" style={{ margin: 0, fontSize: 14 }}>{d.derniere_etape}</p> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{d.description}</p>}
            <div className="row" style={{ gap: 8, fontSize: 12 }}>
              {nomsDe(d.id).filter((n) => n !== g).map((n) => <span key={n} className="tag">aussi : {n}</span>)}
              <span className="tag">{d.nb_etapes ?? 0} étape{(d.nb_etapes ?? 0) > 1 ? "s" : ""}</span>
              {d.echeances[0] && <span className={`tag ${joursAvant(d.echeances[0].date) <= 10 ? "warn" : "ok"}`}>prochaine : {fmtD(d.echeances[0].date)}</span>}
            </div>
          </Link>
        ))}
      </div>
        </section>
      ))}
      {!dossiers.length && <div className="empty"><div className="empty-ico" aria-hidden="true">📂</div><strong>Aucun dossier ouvert</strong><span>Echo en ouvre quand un sujet revient plusieurs fois ; vous pouvez aussi en créer un ci-dessous.</span></div>}

      <form action={creerDossier} className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <input type="hidden" name="slug" value={slug} />
        <h2 style={{ margin: 0 }}>Ouvrir un dossier</h2>
        <div className="fields two">
          <div className="field"><label htmlFor="nom">Nom</label><input id="nom" name="nom" type="text" required placeholder="Réforme de la profession" /></div>
          <div className="field"><label htmlFor="description">Pourquoi il compte pour vous</label><input id="description" name="description" type="text" placeholder="Changerait les règles d'installation et de publicité" /></div>
        </div>
        <div><button className="btn p" type="submit">Ouvrir</button></div>
      </form>
    </>
  );
}
