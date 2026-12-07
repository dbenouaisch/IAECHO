import Link from "next/link";
import { type Cfg, tenantBySlug, working } from "@/lib/config";
import { sql } from "@/lib/db";
import { dechiffrer } from "@/lib/crypto";
import { getSession } from "@/lib/auth";
import { statsDestinataires } from "@/lib/stats";
import { JOURS, aujourdhuiParis, dateLisible, estPerso, joursHorsGeneral, joursLecteur, libelleRythme, prochainJour } from "@/lib/planning";

const NOM_JOUR: Record<string, string> = { lun: "Lundi", mar: "Mardi", mer: "Mercredi", jeu: "Jeudi", ven: "Vendredi", sam: "Samedi", dim: "Dimanche" };

const fmtJ = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });
import { configurerEnvoiImmediat, deleteDestinataire, envoyerEdition, retirerEnvoiImmediat, saveDestinataire } from "../../actions";
import ChoixDestinataires from "./ChoixDestinataires";

export const dynamic = "force-dynamic";

export default async function Destinataires({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ id?: string; envoi?: string; msg?: string; suivi?: string; routine?: string }> }) {
  const { slug } = await params;
  const { id, envoi, msg, suivi: suiviBrut, routine } = await searchParams;
  const estSuper = (await getSession())?.role === "super";
  const suivi = suiviBrut && /^https:\/\/claude\.ai\//.test(suiviBrut) ? suiviBrut : null;
  const t = (await tenantBySlug(slug))!;
  const [{ v }, sd] = await Promise.all([working(t.id), statsDestinataires(t.id)]);
  const themes: Cfg[] = v?.data?.themes ?? [];
  const dests: Cfg[] = v?.data?.destinataires ?? [];
  const edit: Cfg | null = id === "nouveau" ? { id: "", nom: "", email: "", actif: true, role: "", format: "complet", themes: "tous" } : dests.find((x) => x.id === id) ?? null;
  const base = `/admin/${slug}/destinataires`;
  const cfg: Cfg = v?.data ?? {};
  const auj = aujourdhuiParis();
  const horsGeneral = joursHorsGeneral(cfg);
  const nomTheme = (tid: string) => themes.find((x) => x.id === tid)?.nom ?? tid;
  const liste = dests.filter((d) => d.email).map((d) => ({ email: String(d.email).trim().toLowerCase(), nom: String(d.nom || ""), role: d.role ? String(d.role) : undefined, actif: d.actif !== false }));
  const rt = ((await sql()`SELECT routine_hint, routine_url, routine_token_enc, envoi_manuel_le FROM tenants WHERE id = ${t.id}`) as { routine_hint: string | null; routine_url: string | null; routine_token_enc: string | null; envoi_manuel_le: string | null }[])[0];
  // Clé chiffrée par un autre serveur (migration) : enregistrée mais inutilisable, à ressaisir.
  const cleIllisible = !!rt?.routine_token_enc && !dechiffrer(rt.routine_token_enc);
  return (
    <>
      <div className="row between"><h1>Destinataires</h1><Link className="btn p" href={`${base}?id=nouveau`}>+ Ajouter un destinataire</Link></div>
      <p className="muted" style={{ margin: 0 }}>Chacun reçoit un mail à son nom, limité à ses thèmes et dans son format. « Complet » : tous les articles retenus ; « Essentiel » : l&apos;essentiel du jour et les articles d&apos;impact fort seulement, pour un dirigeant pressé.</p>
      {horsGeneral.length > 0 && <section className="banner">Un lecteur reçoit Echo le {horsGeneral.map((j) => NOM_JOUR[j].toLowerCase()).join(", ")}, jour absent du planning général : la tâche planifiée Claude doit aussi tourner ce jour-là.</section>}
      {envoi === "ok" && <section className="banner ok">Envoi lancé : Echo prépare l&apos;édition (5 à 7 minutes) pour les destinataires choisis. Le résultat apparaîtra dans le Journal des exécutions.{suivi && <> <a href={suivi} target="_blank" rel="noreferrer">Suivre dans Claude</a></>}</section>}
      {envoi === "ko" && <section className="banner ko">{msg ?? "L'envoi n'a pas pu être lancé."}</section>}
      {envoi === "confirmer" && <section className="banner ko">Cochez la case de confirmation avant d&apos;envoyer.</section>}
      {envoi === "vide" && <section className="banner ko">Choisissez au moins un destinataire.</section>}
      {rt?.routine_hint && liste.length > 0 && (
        <form action={envoyerEdition} className="card send" style={{ flexDirection: "column", alignItems: "stretch" }}>
          <input type="hidden" name="slug" value={slug} /><input type="hidden" name="selection" value="1" />
          <div>
            <h2 style={{ margin: 0 }}>Envoyer maintenant</h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>Édition du jour en mode réel, uniquement aux personnes choisies dans la liste (chacune limitée à ses thèmes et à son format, même si elle est inactive ou pas encore publiée). Une personne qui l&apos;a déjà reçue aujourd&apos;hui n&apos;aura que les nouveautés, ou rien. Un envoi au plus toutes les 10 minutes.</p>
          </div>
          <div><label>Destinataires</label><ChoixDestinataires dests={liste} /></div>
          <div className="row between" style={{ alignItems: "center" }}>
            <label className="check"><input type="checkbox" name="confirme" required /> Je confirme l&apos;envoi</label>
            <button className="btn o" type="submit">Envoyer à la sélection</button>
          </div>
        </form>
      )}
      {routine === "ok" && <section className="banner ok">Envoi immédiat configuré : le bouton « Envoyer maintenant » est disponible ici et sur le tableau de bord.</section>}
      {routine === "retire" && <section className="banner">Envoi immédiat retiré : le bouton « Envoyer maintenant » n&apos;apparaît plus.</section>}
      {routine === "url" && <section className="banner ko">Non enregistré : l&apos;<strong>adresse</strong> n&apos;est pas reconnue. Elle ressemble à https://api.anthropic.com/v1/claude_code/routines/trig_…/fire.</section>}
      {routine === "cle" && <section className="banner ko">Non enregistré : la <strong>clé</strong> n&apos;est pas reconnue. Elle commence par sk-ant- (utilisez l&apos;icône copier de Claude plutôt qu&apos;une sélection à la souris) ; vérifiez que l&apos;adresse et la clé ne sont pas inversées.</section>}
      {estSuper && (
        <details className="card adm-routine" open={!rt?.routine_hint || cleIllisible || (!!routine && routine !== "ok")}>
          <summary>
            <span><strong>Réglage de l&apos;envoi immédiat</strong> <span className="muted">· visible du super-administrateur seulement</span></span>
            {cleIllisible ? <span className="tag ko">Clé illisible : à ressaisir</span> : rt?.routine_hint ? <span className="tag ok">Configuré · clé …{rt.routine_hint}</span> : <span className="tag warn">Non configuré</span>}
          </summary>
          <p className="muted" style={{ margin: "10px 0 0" }}>Le bouton « Envoyer maintenant » déclenche la tâche Claude « envoi immédiat » de ce client. Collez ici l&apos;adresse et la clé de son déclencheur API (Claude › Tâches planifiées › la tâche › Déclencheur API). La clé est chiffrée en base et n&apos;est plus jamais affichée.</p>
          {cleIllisible && <p className="banner ko" style={{ margin: "10px 0 0" }}>La clé enregistrée a été chiffrée par l&apos;ancien serveur et ne peut pas être relue ici : « Envoyer maintenant » échouerait. Dans Claude, régénérez le jeton de la tâche « envoi immédiat » (Modifier › Régénérer), puis collez l&apos;adresse et la nouvelle clé ci-dessous.</p>}
          <form action={configurerEnvoiImmediat} className="adm-form" style={{ marginTop: 12 }}>
            <input type="hidden" name="slug" value={slug} />
            <div className="adm-form-2">
              <div><label htmlFor="routine_url">Adresse du déclencheur</label><input id="routine_url" name="routine_url" type="url" required placeholder="https://api.anthropic.com/v1/claude_code/routines/…/fire" defaultValue={rt?.routine_url ?? ""} /></div>
              <div><label htmlFor="routine_token">Clé (sk-ant-…)</label><input id="routine_token" name="routine_token" type="password" required autoComplete="off" placeholder={rt?.routine_hint ? "Ressaisir la clé complète pour la remplacer" : ""} /></div>
            </div>
            <div className="row" style={{ gap: 8 }}><button className="btn s p" type="submit">{rt?.routine_hint ? "Remplacer" : "Enregistrer"}</button></div>
          </form>
          {rt?.routine_hint && <form action={retirerEnvoiImmediat} style={{ marginTop: 8 }}><input type="hidden" name="slug" value={slug} /><button className="btn s d" type="submit">Retirer l&apos;envoi immédiat</button></form>}
        </details>
      )}

      {edit && (
        <form action={saveDestinataire} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={edit.id} />
          <div className="row between"><h2>{edit.id ? `Modifier : ${edit.nom}` : "Nouveau destinataire"}</h2><Link href={base}>Fermer</Link></div>
          <div className="grid">
            <div><label htmlFor="nom">Prénom et nom</label><input id="nom" name="nom" type="text" required defaultValue={edit.nom} /></div>
            <div><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" required defaultValue={edit.email} /></div>
            <div><label htmlFor="role">Rôle</label><input id="role" name="role" type="text" defaultValue={edit.role} placeholder="Direction, Marketing, Associé…" /><div className="hint">Claude adapte l&apos;action suggérée au rôle du lecteur.</div></div>
            <div><label htmlFor="format">Format</label><select id="format" name="format" defaultValue={edit.format}><option value="complet">Complet : tous les articles retenus</option><option value="essentiel">Essentiel : résumé + impacts forts</option></select></div>
          </div>
          <label className="check"><input type="checkbox" name="actif" defaultChecked={edit.actif !== false} /> Reçoit la veille</label>
          <fieldset style={{ border: "1px solid #E3E6ED", borderRadius: 8, padding: 12 }}><legend className="muted">Rythme de réception</legend>
            <div style={{ maxWidth: 420 }}><label htmlFor="rythme">Jours</label><select id="rythme" name="rythme" defaultValue={estPerso(edit) ? "perso" : "general"}>
              <option value="general">Comme l&apos;agent ({joursLecteur(cfg, {}).join(", ") || "aucun jour"})</option>
              <option value="perso">Jours choisis ci-dessous</option>
            </select></div>
            <div className="row" style={{ gap: 14, flexWrap: "wrap", marginTop: 10 }}>{JOURS.map((j) => (
              <label key={j} className="check"><input type="checkbox" name="jours_lecteur" value={j} defaultChecked={estPerso(edit) && joursLecteur(cfg, edit).includes(j)} /> {NOM_JOUR[j]}</label>
            ))}</div>
            <div className="hint">Les jours cochés ne comptent qu&apos;avec « Jours choisis ». Un lecteur qui ne reçoit pas Echo tous les jours retrouve, à chaque envoi, les articles les plus importants parus depuis son dernier mail. L&apos;heure est la même pour tous.</div>
          </fieldset>
          <label className="check"><input type="checkbox" name="tous" defaultChecked={edit.themes === "tous"} /> Tous les thèmes (y compris ceux ajoutés plus tard)</label>
          <fieldset style={{ border: "1px solid #E3E6ED", borderRadius: 8, padding: 12 }}><legend className="muted">Sinon, thèmes choisis</legend>
            <div className="grid" style={{ gap: 6 }}>{themes.map((x) => (
              <label key={x.id} className="check"><input type="checkbox" name="themes" value={x.id} defaultChecked={Array.isArray(edit.themes) && edit.themes.includes(x.id)} /> {x.nom}</label>
            ))}</div>
          </fieldset>
          <div className="row savebar"><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
        </form>
      )}
      {edit?.id && (
        <form action={deleteDestinataire} className="row"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={edit.id} /><button className="btn s d" type="submit">Supprimer ce destinataire</button></form>
      )}

      <section className="card"><div className="scroll"><table className="cards">
        <thead><tr><th>Destinataire</th><th>Statut</th><th>Format</th><th>Rythme</th><th>Thèmes</th><th>Dernier envoi</th><th>30 j</th><th></th></tr></thead>
        <tbody>{dests.map((d) => (
          <tr key={d.id}>
            <td data-label="Destinataire" data-titre=""><strong>{d.nom}</strong><div className="muted">{d.role ? `${d.role} · ` : ""}{d.email}</div></td>
            <td data-label="Statut" data-badge=""><span className={`tag ${d.actif ? "ok" : ""}`}>{d.actif ? "Actif" : "En pause"}</span></td>
            <td data-label="Format">{d.format === "essentiel" ? "Essentiel seul" : "Complet"}</td>
            <td data-label="Rythme">{libelleRythme(cfg, d)}{(() => { const p = d.actif !== false ? prochainJour(cfg, d, auj, true) : null; return p ? <div className="muted" style={{ fontSize: 12 }}>{p === auj ? "prévu aujourd'hui" : `prochain : ${dateLisible(p)}`}</div> : null; })()}</td>
            <td data-label="Thèmes" data-wide="" className="chips">{d.themes === "tous" ? <span>Tous ({themes.filter((x) => x.actif !== false).length})</span> : (d.themes ?? []).map((x: string) => <span key={x}>{nomTheme(x)}</span>)}</td>
            <td data-label="Dernier envoi">{(() => { const x = sd.get(String(d.email || "").toLowerCase()); return x ? fmtJ(x.dernier) : <span className="muted">jamais</span>; })()}</td>
            <td data-label="30 j">{(() => { const x = sd.get(String(d.email || "").toLowerCase()); return x ? <><strong>{x.n30}</strong> <span className="muted" style={{ fontSize: 12 }}>articles</span></> : <span className="muted">0</span>; })()}</td>
            <td data-label="" data-actions=""><Link className="btn s" href={`${base}?id=${d.id}`}>Modifier</Link></td>
          </tr>
        ))}{!dests.length && <tr><td data-vide="" colSpan={8} className="muted">Aucun destinataire.</td></tr>}</tbody>
      </table></div></section>
    </>
  );
}
