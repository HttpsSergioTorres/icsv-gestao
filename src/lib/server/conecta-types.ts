export const professionalFields = {
  nome: "Nome profissional",
  profissao: "Profissão",
  area: "Área de atuação",
  formacao: "Formação acadêmica",
  certificacoes: "Cursos e certificações",
  habilidades: "Habilidades",
  experiencias: "Experiências anteriores",
  situacao: "Situação profissional",
  oportunidades: "Interesse em novas oportunidades",
  disponibilidade: "Disponibilidade para trabalhar",
  curriculo: "Link HTTPS do currículo",
  capacitacao: "Interesse em capacitação",
  servicos: "Serviços oferecidos",
  contato: "Contato profissional",
} as const;

export const employmentStatuses = {
  empregado: "Empregado",
  desempregado: "Desempregado",
  autonomo: "Autônomo",
  empresario: "Empresário",
  estudante: "Estudante",
  primeiro_emprego: "Em busca do primeiro emprego",
  transicao: "Em transição de carreira",
  temporario: "Disponível para trabalhos temporários",
} as const;

export const opportunityKinds = {
  emprego: "Emprego",
  estagio: "Estágio",
  servico: "Prestação de serviços",
  capacitacao: "Capacitação",
} as const;
export const opportunityStatuses = {
  aberta: "Aberta",
  preenchida: "Preenchida",
  encerrada: "Encerrada",
} as const;

export type ProfessionalField = keyof typeof professionalFields;
export type ProfessionalDetails = Partial<Record<ProfessionalField, string | boolean>>;
export type MyProfessionalProfile = {
  details: ProfessionalDetails;
  visibleFields: ProfessionalField[];
  active: boolean;
  listed: boolean;
};
export type Professional = { id: string; details: ProfessionalDetails };
export type Company = {
  id: string;
  name: string;
  sector: string;
  services: string;
  contact: string;
  active: boolean;
};
export type Opportunity = {
  id: string;
  title: string;
  kind: keyof typeof opportunityKinds;
  description: string;
  requirements: string;
  status: keyof typeof opportunityStatuses;
  companyId: string | null;
  company: string | null;
};
export type ContactInterest = { id: string; contact: string; note: string };
export type ConectaMetrics = {
  profissionais: number;
  emBusca: number;
  interessadosCapacitacao: number;
  empresas: number;
  vagasDisponiveis: number;
  oportunidadesPreenchidas: number;
  areas: { nome: string; quantidade: number }[];
  qualificacoes: { nome: string; quantidade: number }[];
};
export type ConectaData = {
  canUse: boolean;
  profile: MyProfessionalProfile | null;
  professionals: Professional[];
  companies: Company[];
  opportunities: Opportunity[];
  myCompanies: Company[];
  myOpportunities: (Opportunity & { interests: ContactInterest[] })[];
  interested: string[];
  metrics: ConectaMetrics | null;
};
