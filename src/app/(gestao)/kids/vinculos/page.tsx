import { AccessDenied } from "@/components/gestao-shell";
import { AdministracaoKids } from "@/components/kids-guardian";
import { profileHome } from "@/lib/domain/access";
import { getUser } from "@/lib/server/auth";

export default async function KidsAdminPage() {
  const actor = await getUser();
  if (!actor?.grants.has("kids:manage")) return <AccessDenied />;
  return <AdministracaoKids home={profileHome(actor.grants)} />;
}
