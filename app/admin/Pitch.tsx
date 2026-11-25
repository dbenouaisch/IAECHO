import type { PointPitch, Rapport } from "@/lib/pitch";

/** Les six arguments d'Echo, en cartes : chiffre, titre, une phrase ; puis ce que ça rapporte. */
export default function Pitch({ titre, sous, points, rapport }: { titre: string; sous?: string; points: PointPitch[]; rapport?: Rapport }) {
  return (
    <section className="card pitch">
      <div className="row between" style={{ alignItems: "baseline" }}>
        <h2 style={{ margin: 0 }}>{titre}</h2>
        {sous && <span className="muted" style={{ fontSize: 13 }}>{sous}</span>}
      </div>
      <ol className="pitch-grid">
        {points.map((p, i) => (
          <li key={i} className="pitch-pt">
            <div className="pitch-top"><span className="pitch-ico" aria-hidden="true">{p.ico}</span><span className="pitch-n">{i + 1}</span></div>
            <div className="pitch-chiffre">{p.chiffre}{p.unite && <span>{p.unite}</span>}</div>
            <div className="pitch-titre">{p.titre}</div>
            <p className="pitch-texte">{p.texte}</p>
          </li>
        ))}
      </ol>
      {rapport && (
        <div className="pitch-rapport">
          <div className="pitch-rapport-t">{rapport.titre}</div>
          <div className="pitch-rapport-grid">
            {rapport.points.map((r, i) => <div key={i}><strong>{r.chiffre}</strong><span>{r.texte}</span></div>)}
          </div>
          {rapport.note && <p className="muted" style={{ margin: "8px 0 0", fontSize: 12 }}>{rapport.note}</p>}
        </div>
      )}
    </section>
  );
}
