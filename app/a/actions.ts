"use server";

import { redirect } from "next/navigation";
import { enregistrer, type Valeur } from "@/lib/avis";

export async function voter(f: FormData) {
  const id = String(f.get("id") ?? "");
  const v = String(f.get("v") ?? "");
  const valeur: Valeur | null = v === "utile" ? "utile" : v === "hors-sujet" ? "hors_sujet" : null;
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id) || !valeur) redirect("/");
  const ok = await enregistrer(id, valeur);
  redirect(ok ? `/a/${id}/${v}?ok=1` : `/a/${id}/${v}`);
}
