import Link from "next/link";
import { executions, historique, listVersions, published, tenantBySlug } from "@/lib/config";
import { envoyerEdition, restore } from "../actions";
import { sql } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
const statutTag = (s: string) => <span className={`tag ${s === "succes" ? "ok" : s === "echec" ? "ko" : "warn"}`}>{s === "succes" ? "Succès" : s === "echec" ? "Échec" : "Rien à envoyer"}</span>;

export default async function Dashboard({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ envoi?: string; msg?: string; suivi?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const t = (await tenantBySlug(slug))!;
  const [p, ex, hist, versions] = await Promise.all([published(t.id), executions(t.id, 8), historique(t.id, 7), listVersions(t.id)]);
  const c = p?.data ?? {};
  const themesActifs = (c.themes ?? []).filter((x: { actif: boolean }) => x.actif).length;
  const dest = (c.destinataires ?? []).filter((x: { actif: boolean }) => x.actif).length;
  const last = ex[0];
  const rt = ((await sql()`SELECT routine_hint, envoi_manuel_le FROM tenants WHERE id = ${t.id}`) as { routine_hint: string | null; envoi_manuel_le: string | null }[])[0];
  const suivi = sp.suivi && /^https:\/\/claude\.ai\//.test(sp.suivi) ? sp.suivi : null;
  return (
    <>
      <h1>Tableau de bord</h1>
      <section className="card row between">
        <div>
          <span className={`tag ${c.planning?.actif === false ? "warn" : "ok"}`}>{c.planning?.actif === false ? "En pause" : "Actif"}</span>
          <h2 style={{ marginTop: 8 }}>{c.identite?.nom_agent ?? "Echo"} · {t.nom}</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {(c.planning?.jours ?? []).join(", ")} · récap le {c.planning?.jour_recap ?? "—"} · {themesActifs} thèmes actifs · {dest} destinataire(s) actif(s)
          </p>
        </div>
        <Link className="btn" href={`/admin/${slug}/reglages`}>Modifier les réglages</Link>
      </section>
      {sp.envoi === "ok" && <section className="banner ok">Envoi lancé : Echo prépare l&apos;édition (5 à 7 minutes), puis l&apos;envoie aux destinataires actifs. Le résultat apparaîtra dans « Dernières exécutions ».{suivi && <> <a href={suivi} target="_blank" rel="noreferrer">Suivre dans Claude</a></>}</section>}
      {sp.envoi === "ko" && <section className="banner ko">{sp.msg ?? "L'envoi n'a pas pu être lancé."}</section>}
      {sp.envoi === "confirmer" && <section className="banner ko">Cochez la case de confirmation avant d&apos;envoyer.</section>}
      {rt?.routine_hint ? (
        <form action={envoyerEdition} className="card send">
          <input type="hidden" name="slug" value={slug} />
          <div style={{ flex: "1 1 260px" }}>
            <h2 style={{ margin: 0 }}>Envoyer maintenant</h2>
            <p className="muted" style={{ margin: "4px 0 8px" }}>Lance tout de suite l&apos;édition du jour, en mode réel, aux {dest} destinataire(s) actif(s). Si elle est déjà partie aujourd&apos;hui, Echo n&apos;envoie que les nouveautés, ou rien. Un envoi au plus toutes les 10 minutes.{rt.envoi_manuel_le ? ` Dernier envoi manuel : ${fmt(rt.envoi_manuel_le)}.` : ""}</p>
            <label className="check"><input type="checkbox" name="confirme" required /> Je confirme l&apos;envoi aux destinataires</label>
          </div>
          <button className="btn o" type="submit">Envoyer maintenant</button>
        </form>
      ) : (
        (await getSession())?.role === "super"
          ? <section className="card muted" style={{ fontSize: 14 }}>Envoi immédiat non configuré.{"  "}Il se règle dans « Gérer les clients » (colonne Envoi immédiat).</section>
          : null
      )}
      <div className="grid kpis">
        <div className="card kpi"><div className="muted">Dernière exécution</div><div className="v">{last ? statutTag(last.statut) : "—"}</div><div className="muted">{last ? `${fmt(last.created_at)} · mode ${last.mode}` : "Aucune pour l'instant"}</div></div>
        <div className="card kpi"><div className="muted">Dernière édition</div><div className="v">{last ? `${last.articles_retenus ?? 0} / ${last.articles_collectes ?? 0}` : "—"}</div><div className="muted">articles retenus / collectés</div></div>
        <div className="card kpi"><div className="muted">Envoyés sur 7 jours</div><div className="v">{hist.length}</div><div className="muted">articles archivés (éditions réelles)</div></div>
        <div className="card kpi"><div className="muted">Configuration</div><div className="v">{p ? `v${p.version}` : "—"}</div><div className="muted">{p ? `publiée le ${fmt(p.created_at)}` : "Non publiée"}</div></div>
      </div>
      <section className="card">
        <div className="row between"><h2>Dernières exécutions</h2><Link href={`/admin/${slug}/journal`}>Tout le journal</Link></div>
        <div className="scroll"><table className="cards"><thead><tr><th>Date</th><th>Mode</th><th>Statut</th><th>Collectés</th><th>Retenus</th><th>Mails</th><th>Résumé</th></tr></thead>
          <tbody>{ex.map((e) => (
            <tr key={e.id}><td data-label="Date" data-titre="">{fmt(e.created_at)}</td><td data-label="Mode">{e.mode}</td><td data-label="Statut" data-badge="">{statutTag(e.statut)}</td><td data-label="Collectés">{e.articles_collectes ?? "—"}</td><td data-label="Retenus">{e.articles_retenus ?? "—"}</td><td data-label="Mails">{e.mails_envoyes ?? "—"}</td><td data-label="Résumé" data-wide="" className="muted">{e.resume ?? e.erreur ?? ""}</td></tr>
          ))}{!ex.length && <tr><td data-vide="" colSpan={7} className="muted">Aucune exécution enregistrée.</td></tr>}</tbody></table></div>
      </section>
      <section className="card">
        <h2>Versions de la configuration</h2>
        <p className="muted">Restaurer une version la recopie dans un brouillon, à vérifier puis publier.</p>
        <div className="scroll"><table className="cards"><thead><tr><th>Version</th><th>Statut</th><th>Date</th><th>Note</th><th></th></tr></thead>
          <tbody>{versions.map((v) => (
            <tr key={v.id}><td data-label="Version" data-titre="">v{v.version}</td><td data-label="Statut" data-badge=""><span className={`tag ${v.statut === "publie" ? "ok" : v.statut === "brouillon" ? "warn" : ""}`}>{v.statut === "publie" ? "Publiée" : v.statut === "brouillon" ? "Brouillon" : "Archivée"}</span></td>
              <td data-label="Date">{fmt(v.created_at)}</td><td data-label="Note" data-wide="" className="muted">{v.note}</td>
              <td data-label="" data-actions="">{v.statut === "archive" && (<form action={restore}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="version" value={v.version} /><button className="btn s" type="submit">Restaurer</button></form>)}</td></tr>
          ))}</tbody></table></div>
      </section>
    </>
  );
}
