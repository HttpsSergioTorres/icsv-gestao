import { Conecta } from "@/components/conecta";
import { AccessDenied } from "@/components/gestao-shell";
import { getUser } from "@/lib/server/auth";
import "@/components/conecta.css";

export const metadata = { title: "Conecta ICSV" };

export default async function ConectaPage() {
  const actor = await getUser();
  if (!actor || actor.grants.has("kids:play") || actor.grants.has("kids:guardian") ||
    !(actor.grants.has("conecta:use") || actor.grants.has("conecta:manage"))) return <AccessDenied />;
  return <Conecta />;
}
