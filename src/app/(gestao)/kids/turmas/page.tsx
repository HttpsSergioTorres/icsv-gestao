import { AccessDenied } from "@/components/gestao-shell";
import { TurmasKids } from "@/components/kids-turmas";
import { profileHome } from "@/lib/domain/access";
import { getUser } from "@/lib/server/auth";

export default async function KidsTurmasPage() {
  const actor = await getUser();
  if (!actor || (!actor.grants.has("kids:manage") && !actor.grants.has("kids:staff"))) return <AccessDenied />;
  return <TurmasKids home={profileHome(actor.grants)} />;
}
