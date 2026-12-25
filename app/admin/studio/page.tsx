import { AdminNav } from "../AdminNav";
import { requireAdmin } from "../guard";
import { NotAdmin } from "../NotAdmin";
import { StudioSender, type StudioPlan } from "./StudioSender";

export const dynamic = "force-dynamic";

export default async function AdminStudio() {
  const { sb, user, isAdmin } = await requireAdmin();
  if (!isAdmin) return <NotAdmin userId={user.id} />;
  const { data } = await sb.from("plans").select("id,code,name_th,gallery,panorama,model_url,is_published").order("sort_order");
  return (
    <>
      <AdminNav email={user.email ?? ""} active="studio" />
      <StudioSender plans={(data ?? []) as StudioPlan[]} />
    </>
  );
}
