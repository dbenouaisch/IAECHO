import type { PointPitch } from "@/lib/pitch";

/** Les cinq arguments d'Echo, en cartes : chiffre, titre, une phrase. */
export default function Pitch({ titre, sous, points }: { titre: string; sous?: string; points: PointPitch[] }) {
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
    </section>
  );
}
