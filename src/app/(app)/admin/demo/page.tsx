import { DemoLogin } from "@/components/admin/DemoLogin";
import { PageTitle } from "@/components/ui/Card";
import { getDictionary, getLocale } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth/guard";
import { demoAccounts } from "@/server/demo";

export const metadata = { title: "Sinov hisoblari" };

/** Administrator: sinov (demo) hisoblariga kirish — do'kon va kompaniyalar panellarini o'zi sinab ko'rish uchun. */
export default async function AdminDemoPage() {
  await requireAdmin();
  const t = getDictionary(await getLocale());
  const accounts = await demoAccounts();
  return (
    <section className="flex flex-col gap-5">
      <PageTitle lead={t.adminPanel.demoLead}>{t.adminNav.demo}</PageTitle>
      <div className="glass-card rounded-2xl p-5">
        <DemoLogin accounts={accounts} />
      </div>
    </section>
  );
}
