import Link from "next/link";
import { type Cfg, tenantBySlug, working } from "@/lib/config";
import { deleteDestinataire, saveDestinataire } from "../../actions";

export const dynamic = "force-dynamic";

export default async function Destinataires({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ id?: string }> }) {
  const { slug } = await params;
  const { id } = await searchParams;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const themes: Cfg[] = v?.data?.themes ?? [];
  const dests: Cfg[] = v?.data?.destinataires ?? [];
  const edit: Cfg | null = id === "nouveau" ? { id: "", nom: "", email: "", actif: true, role: "", format: "complet", themes: "tous" } : dests.find((x) => x.id === id) ?? null;
  const base = `/admin/${slug}/destinataires`;
  const nomTheme = (tid: string) => themes.find((x) => x.id === tid)?.nom ?? tid;
  return (
    <>
      <div className="row between"><h1>Destinataires</h1><Link className="btn p" href={`${base}?id=nouveau`}>+ Ajouter un destinataire</Link></div>
      <p className="muted" style={{ margin: 0 }}>Chacun reçoit un mail à son nom, limité à ses thèmes. En mode test, seules les adresses de test reçoivent l&apos;édition.</p>

      {edit && (
        <form action={saveDestinataire} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={edit.id} />
          <div className="row between"><h2>{edit.id ? `Modifier : ${edit.nom}` : "Nouveau destinataire"}</h2><Link href={base}>Fermer</Link></div>
          <div className="grid">
            <div><label htmlFor="nom">Prénom et nom</label><input id="nom" name="nom" type="text" required defaultValue={edit.nom} /></div>
            <div><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" required defaultValue={edit.email} /></div>
            <div><label htmlFor="role">Rôle</label><input id="role" name="role" type="text" defaultValue={edit.role} /></div>
            <div><label htmlFor="format">Format</label><select id="format" name="format" defaultValue={edit.format}><option value="complet">Complet</option><option value="essentiel">Essentiel seul</option></select></div>
          </div>
          <label className="check"><input type="checkbox" name="actif" defaultChecked={edit.actif !== false} /> Reçoit la veille</label>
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
        <thead><tr><th>Destinataire</th><th>Statut</th><th>Format</th><th>Thèmes</th><th></th></tr></thead>
        <tbody>{dests.map((d) => (
          <tr key={d.id}>
            <td data-label="Destinataire" data-titre=""><strong>{d.nom}</strong><div className="muted">{d.role ? `${d.role} · ` : ""}{d.email}</div></td>
            <td data-label="Statut" data-badge=""><span className={`tag ${d.actif ? "ok" : ""}`}>{d.actif ? "Actif" : "En pause"}</span></td>
            <td data-label="Format">{d.format === "essentiel" ? "Essentiel seul" : "Complet"}</td>
            <td data-label="Thèmes" data-wide="" className="chips">{d.themes === "tous" ? <span>Tous</span> : (d.themes ?? []).map((x: string) => <span key={x}>{nomTheme(x)}</span>)}</td>
            <td data-label="" data-actions=""><Link className="btn s" href={`${base}?id=${d.id}`}>Modifier</Link></td>
          </tr>
        ))}{!dests.length && <tr><td data-vide="" colSpan={5} className="muted">Aucun destinataire.</td></tr>}</tbody>
      </table></div></section>
    </>
  );
}
