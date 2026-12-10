import type { Session } from "@/lib/auth";
import { iamdm } from "@/lib/iamdm";

/** Coin du compte, comme dans les autres applications : « Nom · rôle », puis « Mes applications » pour qui vient d'IAMDM. */
export default function Compte({ session }: { session: Session }) {
  const role = session.role === "super" ? "Administrateur" : session.droits === "lecture" ? "Utilisateur" : null;
  const nom = session.nom ?? (session.role === "super" ? "Super-administrateur" : null);
  if (!nom) return null;
  return (
    <>
      <span className="muted"><strong style={{ color: "inherit" }}>{nom}</strong>{role && nom !== "Super-administrateur" ? ` · ${role}` : ""}</span>
      {session.iamdm && iamdm.actif && <a className="btn s" href={`${iamdm.publique}/applications`}>Mes applications</a>}
    </>
  );
}
