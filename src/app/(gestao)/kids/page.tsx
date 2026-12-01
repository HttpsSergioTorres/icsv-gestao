import { AccessDenied } from "@/components/gestao-shell";
import { EspacoKids } from "@/components/kids-play";
import { getUser } from "@/lib/server/auth";

export default async function KidsPage() {
  const actor = await getUser();
  if (!actor?.grants.has("kids:play")) return <AccessDenied />;
  return <EspacoKids />;
}
