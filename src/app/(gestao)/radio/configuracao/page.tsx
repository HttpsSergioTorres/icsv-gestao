import { AccessDenied } from "@/components/gestao-shell";
import { RadioSettingsPage } from "@/components/radio";
import { getUser } from "@/lib/server/auth";
import "@/components/radio.css";

export const metadata = { title: "Configuração da rádio" };

export default async function Page() {
  const actor = await getUser();
  if (!actor?.grants.has("radio:manage")) return <AccessDenied />;
  return <RadioSettingsPage />;
}
