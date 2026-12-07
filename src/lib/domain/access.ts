export const specialProfiles = {
  common: "10000000-0000-4000-8000-000000000010",
  guardian: "10000000-0000-4000-8000-000000000011",
  kids: "10000000-0000-4000-8000-000000000012",
  tutorial: "10000000-0000-4000-8000-000000000013",
  moderation: "10000000-0000-4000-8000-000000000014",
  userAdmin: "10000000-0000-4000-8000-000000000015",
  kidsStaff: "10000000-0000-4000-8000-000000000016",
  financeSteward: "10000000-0000-4000-8000-000000000017",
} as const;

export const extensionPermissions = [
  { value: "finance:report", label: "Consultar relatórios financeiros" },
  { value: "finance:manage", label: "Administrar o Financeiro" },
  { value: "finance:review", label: "Revisar demonstrativos financeiros" },
  { value: "finance:publish", label: "Publicar demonstrativos financeiros" },
  { value: "member:read", label: "Acessar a Área do Membro" },
  { value: "member:manage", label: "Publicar programação e histórico de cultos" },
  { value: "conecta:use", label: "Participar voluntariamente do Conecta ICSV" },
  { value: "conecta:manage", label: "Acompanhar os indicadores do Conecta ICSV" },
  { value: "radio:listen", label: "Ouvir a Rádio Web" },
  { value: "radio:manage", label: "Configurar a Rádio Web" },
  { value: "kids:staff", label: "Acompanhar as turmas Kids atribuídas" },
  { value: "kids:manage", label: "Confirmar vínculos Kids" },
  { value: "kids:guardian", label: "Gerenciar os próprios vínculos Kids" },
  { value: "kids:play", label: "Acessar o espaço Kids" },
  { value: "communications:use", label: "Acessar avisos e pedidos de oração" },
  { value: "communications:post", label: "Publicar avisos" },
  { value: "communications:moderate", label: "Moderar pedidos de oração" },
  { value: "tutorial:read", label: "Acessar o Tutorial do Sistema" },
  { value: "training:learn", label: "Participar de treinamentos dos próprios ministérios" },
  { value: "training:manage", label: "Administrar treinamentos" },
] as const;

export function profileHome(grants: Iterable<string>) {
  const access = new Set(grants);
  if (access.has("kids:play")) return "/kids";
  if (access.has("kids:guardian")) return "/responsavel";
  if (access.has("tutorial:read") && !access.has("dashboard:read")) return "/tutorial";
  if (access.has("member:read") && !access.has("dashboard:read")) return "/membro";
  if (access.has("kids:staff") && !access.has("dashboard:read")) return "/kids/turmas";
  const radioOnly = [...access].every((grant) => grant === "communications:use" || grant.startsWith("radio:"));
  if (radioOnly && (access.has("radio:listen") || access.has("radio:manage"))) return "/radio";
  return "/";
}

const modules = [
  { id: "membro", title: "Área do Membro", href: "/membro", grants: ["member:read"] },
  { id: "transparencia", title: "Transparência financeira", href: "/financeiro/relatorios", grants: ["finance:report", "finance:review", "finance:publish"] },
  { id: "financeiro", title: "Gestão financeira", href: "/financeiro/painel", grants: ["finance:manage"] },
  { id: "conecta", title: "Conecta ICSV", href: "/conecta", grants: ["conecta:use", "conecta:manage"] },
  { id: "radio", title: "Rádio Web", href: "/radio", grants: ["radio:listen", "radio:manage"] },
  { id: "configurar-radio", title: "Configuração da rádio", href: "/radio/configuracao", grants: ["radio:manage"] },
  { id: "kids", title: "Espaço Kids", href: "/kids", grants: ["kids:play"] },
  { id: "responsavel", title: "Meus vínculos Kids", href: "/responsavel", grants: ["kids:guardian", "member:read"] },
  { id: "turmas-kids", title: "Turmas Kids", href: "/kids/turmas", grants: ["kids:staff", "kids:manage"] },
  { id: "gestao-kids", title: "Gestão de vínculos Kids", href: "/kids/vinculos", grants: ["kids:manage"] },
  { id: "admin", title: "Gestão administrativa", href: "/", grants: ["dashboard:read"] },
  { id: "usuarios", title: "Administração de usuários", href: "/usuarios", grants: ["usuarios:read"] },
  { id: "cultos", title: "Publicação de cultos", href: "/membro/cultos", grants: ["member:manage"] },
  { id: "departamentos", title: "Gestão de departamentos", href: "/ministerios", grants: ["ministerios:read"] },
  { id: "treinamentos", title: "Treinamentos", href: "/treinamentos", grants: ["training:learn", "training:manage"] },
  { id: "tutorial", title: "Tutorial do Sistema", href: "/tutorial", grants: ["tutorial:read"] },
  { id: "comunicacao", title: "Avisos e pedidos de oração", href: "/", grants: ["communications:moderate", "communications:post"] },
] as const;

export function modulesFor(grants: Iterable<string>) {
  const available = new Set(grants);
  return modules.filter((module) => module.grants.some((grant) => available.has(grant)))
    .map(({ id, title, href }) => ({ id, title, href }));
}
