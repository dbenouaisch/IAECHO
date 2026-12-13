import { redirect } from "next/navigation";

/** Le suivi manuel des actions a été retiré : les recommandations vivent dans le bulletin, sans registre à tenir. */
export default async function Actions({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/admin/${slug}`);
}
