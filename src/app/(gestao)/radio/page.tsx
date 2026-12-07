import { AccessDenied } from "@/components/gestao-shell";
import { RadioPage } from "@/components/radio";
import { getUser } from "@/lib/server/auth";
import "@/components/radio.css";

export const metadata = { title: "Rádio Web" };

export default async function Page() {
  const actor = await getUser();
  const canManage = actor?.grants.has("radio:manage") ?? false;
  if (!canManage && !actor?.grants.has("radio:listen")) return <AccessDenied />;
  return <RadioPage canManage={canManage} />;
}
