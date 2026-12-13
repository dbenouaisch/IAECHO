import { redirect } from "next/navigation";
export default async function R({ params }: { params: Promise<{ slug: string }> }) { redirect(`/admin/${(await params).slug}/editions?vue=articles`); }
