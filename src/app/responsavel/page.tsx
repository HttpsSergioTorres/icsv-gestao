import Link from "next/link";
import { GestaoVinculos, PortalFrame } from "@/components/kids-guardian";
import { profileHome } from "@/lib/domain/access";
import { getAuthenticatedAccount, getUser } from "@/lib/server/auth";
import "@/components/gestao.css";

export default async function ResponsavelPage() {
  const actor = await getUser();
  if (!actor) {
    const account = await getAuthenticatedAccount();
    return <PortalFrame titulo="Acesso restrito"
      description={account ? "Escolha um perfil para gerenciar seus vínculos." : "Entre na sua conta para gerenciar seus vínculos."}>
      <Link className="btn btn-primary" href={account ? "/selecionar-perfil" : "/login"}>
        {account ? "Escolher perfil" : "Entrar"}
      </Link>
    </PortalFrame>;
  }

  const home = profileHome(actor.grants);
  if (actor.grants.has("kids:play")) {
    return <PortalFrame titulo="Acesso restrito" description="Use um perfil de responsável ou da igreja para gerenciar vínculos."
      back={{ href: home, label: "Voltar ao início" }}>
      <Link className="btn btn-secondary" href="/selecionar-perfil">Trocar perfil</Link>
    </PortalFrame>;
  }

  return <GestaoVinculos home={home} />;
}
