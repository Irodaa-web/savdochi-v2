import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guard";

/** Eski havola: kompaniya uchun do'kon sahifasi endi Analitikadagi do'kon panelida. */
export default async function PartnerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser("seller");
  redirect(`/analytics?shop=${encodeURIComponent((await params).id)}`);
}
