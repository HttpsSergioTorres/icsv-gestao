import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { headquarters } from "./access-admin";
import { requireUser } from "./auth";
import {
  employmentStatuses, opportunityKinds, opportunityStatuses, professionalFields,
  type Company, type ConectaData, type ContactInterest, type MyProfessionalProfile, type Opportunity,
  type ProfessionalDetails, type ProfessionalField,
} from "./conecta-types";
import { readSnapshot, recordTransaction } from "./db";
import { ApiError } from "./http";

const fields = Object.keys(professionalFields) as ProfessionalField[];
const id = z.uuid("Identificador inválido.").toLowerCase();
const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => text(max).min(1, "Preencha o campo.");
const detailsSchema = z.strictObject({
  nome: text(100).optional(),
  profissao: text(120).optional(),
  area: text(100).optional(),
  formacao: text(800).optional(),
  certificacoes: text(1200).optional(),
  habilidades: text(1200).optional(),
  experiencias: text(1800).optional(),
  situacao: z.enum(Object.keys(employmentStatuses)).or(z.literal("")).optional(),
  oportunidades: z.boolean().optional(),
  disponibilidade: text(500).optional(),
  curriculo: z.url({ protocol: /^https$/ }).max(600).refine((value) => {
    const url = URL.parse(value);
    return Boolean(url?.hostname && !url.username && !url.password);
  }, "Use um link HTTPS de currículo sem credenciais.").or(z.literal("")).optional(),
  capacitacao: z.boolean().optional(),
  servicos: text(1000).optional(),
  contato: text(200).optional(),
});

const actionSchema = z.discriminatedUnion("acao", [
  z.strictObject({
    acao: z.literal("perfil"),
    detalhes: detailsSchema,
    participa: z.boolean(),
    listar: z.boolean(),
    camposVisiveis: z.array(z.enum(fields)).max(fields.length),
  }),
  z.strictObject({
    acao: z.literal("empresa"),
    id: id.optional(),
    nome: required(120),
    segmento: required(120),
    servicos: required(1200),
    contato: required(200),
    ativa: z.boolean(),
  }),
  z.strictObject({
    acao: z.literal("oportunidade"),
    id: id.optional(),
    empresaId: id.nullable(),
    titulo: required(120),
    tipo: z.enum(Object.keys(opportunityKinds)),
    descricao: required(1800),
    requisitos: text(1400),
    status: z.enum(Object.keys(opportunityStatuses)),
  }),
  z.strictObject({
    acao: z.literal("interesse"),
    oportunidadeId: id,
    contato: required(200),
    mensagem: text(1000),
  }),
  z.strictObject({ acao: z.literal("retirar-interesse"), oportunidadeId: id }),
]);

type ProfileRow = MyProfessionalProfile & { id: string; public_id: string };
type CompanyRow = Company & { owner_id: string };
type OpportunityRow = Opportunity & { owner_id: string };

async function access(client: PoolClient) {
  const actor = await requireUser(client);
  const canUse = actor.grants.has("conecta:use");
  const canManage = actor.grants.has("conecta:manage");
  if (actor.grants.has("kids:play") || actor.grants.has("kids:guardian") || (!canUse && !canManage)) {
    throw new ApiError(403, "Seu perfil não tem acesso ao Conecta ICSV.");
  }
  const congregation = actor.congregacaoId ?? (actor.scope === "campo" && canManage ? (await headquarters(client)).id : null);
  if (!congregation) throw new ApiError(403, "Selecione uma congregação para acessar o Conecta ICSV.");
  if (actor.pessoaId) {
    const { rowCount } = await client.query(`
      SELECT 1 FROM icsv_records
      WHERE id = $1 AND resource = 'pessoas' AND (deleted_at IS NOT NULL
        OR data->>'ativo' <> 'true'
        OR data->>'nascimento' > to_char(current_date - interval '18 years', 'YYYY-MM-DD'))
    `, [actor.pessoaId]);
    if (rowCount) throw new ApiError(403, "Seu cadastro não permite acessar o Conecta ICSV.");
  }
  return { userId: actor.id, congregation, canUse, canManage };
}

// A person who loses the authorized profile also disappears from the directory and catalog.
const activeAccount = `
  u.resource = 'usuarios' AND u.deleted_at IS NULL AND u.data->>'ativo' = 'true'
  AND NOT EXISTS (
    SELECT 1 FROM icsv_records person
    WHERE person.id::text = u.data->>'pessoaId' AND person.resource = 'pessoas'
      AND (person.deleted_at IS NOT NULL OR person.data->>'ativo' <> 'true'
        OR person.data->>'nascimento' > to_char(current_date - interval '18 years', 'YYYY-MM-DD'))
  )
  AND EXISTS (
    SELECT 1 FROM icsv_account_access assigned
    JOIN icsv_records access_profile ON access_profile.id = assigned.profile_id AND access_profile.resource = 'perfis'
    WHERE assigned.user_id = u.id AND access_profile.deleted_at IS NULL
      AND access_profile.data->>'ativo' = 'true'
      AND access_profile.data->'permissoes' ? 'conecta:use'
      AND NOT (access_profile.data->'permissoes' ?| ARRAY['kids:play', 'kids:guardian'])
      AND (
        assigned.congregation_id = p.congregation_id
        OR (assigned.congregation_id IS NULL AND access_profile.data->>'escopo' = 'campo'
          AND access_profile.data->'permissoes' ? 'conecta:manage'
          AND EXISTS (SELECT 1 FROM icsv_site_settings h WHERE h.headquarters_id = p.congregation_id))
      )
  )
`;

export function readConecta() {
  return readSnapshot(async (client): Promise<ConectaData> => {
    const { userId, congregation, canUse, canManage } = await access(client);
    const { rows: profiles } = await client.query<ProfileRow>(`
      SELECT p.user_id AS id, p.public_id, p.details, p.visible_fields AS "visibleFields", p.active, p.listed
      FROM icsv_conecta_profiles p JOIN icsv_records u ON u.id = p.user_id
      WHERE p.congregation_id = $1 AND (${activeAccount}) AND (p.active OR p.user_id = $2)
      ORDER BY p.updated_at DESC, p.user_id
    `, [congregation, userId]);
    const { rows: companies } = await client.query<CompanyRow>(`
      SELECT c.id, c.owner_id, c.name, c.sector, c.services, c.contact, c.active
      FROM icsv_conecta_companies c JOIN icsv_conecta_profiles p USING (congregation_id)
      JOIN icsv_records u ON u.id = c.owner_id
      WHERE c.congregation_id = $1 AND p.user_id = c.owner_id AND (${activeAccount})
        AND ((p.active AND c.active) OR c.owner_id = $2)
      ORDER BY c.name, c.id
    `, [congregation, userId]);
    const { rows: opportunities } = await client.query<OpportunityRow>(`
      SELECT o.id, o.owner_id, o.title, o.kind, o.description, o.requirements, o.status,
        o.company_id AS "companyId", c.name AS company
      FROM icsv_conecta_opportunities o
      JOIN icsv_conecta_profiles p ON (p.user_id, p.congregation_id) = (o.owner_id, o.congregation_id)
      JOIN icsv_records u ON u.id = o.owner_id
      LEFT JOIN icsv_conecta_companies c ON c.id = o.company_id
      WHERE o.congregation_id = $1 AND (${activeAccount})
        AND ((p.active AND o.status = 'aberta' AND (c.active OR c.id IS NULL)) OR o.owner_id = $2
          OR ($3 AND p.active AND o.status = 'preenchida'))
      ORDER BY o.created_at DESC, o.id
    `, [congregation, userId, canManage]);
    const { rows: interestRows } = await client.query<ContactInterest & { opportunity_id: string; user_id: string }>(`
      SELECT i.opportunity_id, i.user_id, i.id, contact, note
      FROM icsv_conecta_interests i
      JOIN icsv_conecta_opportunities o ON (o.id, o.congregation_id) = (i.opportunity_id, i.congregation_id)
      JOIN icsv_conecta_profiles p ON (p.user_id, p.congregation_id) = (i.user_id, i.congregation_id)
      JOIN icsv_records u ON u.id = i.user_id
      WHERE i.congregation_id = $1 AND (i.user_id = $2 OR (o.owner_id = $2 AND p.active AND (${activeAccount})))
      ORDER BY i.created_at DESC, i.user_id
    `, [congregation, userId]);

    const profile = profiles.find(({ id }) => id === userId);
    const activeOwners = new Set(profiles.filter((p) => p.active).map(({ id }) => id));
    const availableCompanies = companies.filter((company) => company.active && activeOwners.has(company.owner_id));
    const publicCompanyIds = new Set(availableCompanies.map(({ id }) => id));
    // Projection is intentionally separate from the private profile stored in PostgreSQL.
    const professionals = profiles.filter((person) => person.active && person.listed).map(({ public_id, details, visibleFields }) => ({
      id: public_id,
      details: Object.fromEntries(visibleFields.filter((field) => Object.hasOwn(professionalFields, field))
        .filter((field) => details[field] !== undefined && details[field] !== "")
        .map((field) => [field, details[field]])),
    }));
    const openOpportunities = opportunities.filter((opportunity) => opportunity.status === "aberta"
      && activeOwners.has(opportunity.owner_id)
      && (!opportunity.companyId || publicCompanyIds.has(opportunity.companyId)));
    const myOpportunities = opportunities.filter((opportunity) => opportunity.owner_id === userId).map(({ owner_id: _owner, ...opportunity }) => ({
      ...opportunity,
      interests: interestRows.filter(({ opportunity_id }) => opportunity_id === opportunity.id)
        .map(({ id, contact, note }) => ({ id, contact, note })),
    }));
    const participation = profiles.filter(({ active }) => active);
    const counts = (values: string[]) => {
      const grouped = new Map<string, number>();
      for (const value of values) grouped.set(value, (grouped.get(value) ?? 0) + 1);
      return [...grouped].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
        .slice(0, 12).map(([nome, quantidade]) => ({ nome, quantidade }));
    };

    return {
      canUse,
      profile: canUse && profile ? {
        details: profile.details, visibleFields: profile.visibleFields, active: profile.active, listed: profile.listed,
      } : null,
      professionals: canUse ? professionals : [],
      companies: canUse ? availableCompanies.map(({ owner_id: _owner, ...company }) => company) : [],
      opportunities: canUse ? openOpportunities.map(({ owner_id: _owner, ...opportunity }) => opportunity) : [],
      myCompanies: canUse ? companies.filter(({ owner_id }) => owner_id === userId)
        .map(({ owner_id: _owner, ...company }) => company) : [],
      myOpportunities: canUse ? myOpportunities : [],
      interested: canUse ? interestRows.filter(({ user_id }) => user_id === userId).map(({ opportunity_id }) => opportunity_id) : [],
      metrics: canManage ? {
        profissionais: participation.length,
        emBusca: participation.filter(({ details }) => details.situacao === "desempregado" || details.situacao === "primeiro_emprego" || details.oportunidades).length,
        interessadosCapacitacao: participation.filter(({ details }) => details.capacitacao).length,
        empresas: availableCompanies.length,
        vagasDisponiveis: openOpportunities.length,
        oportunidadesPreenchidas: opportunities.filter(({ status }) => status === "preenchida").length,
        areas: counts(participation.flatMap(({ details }) => typeof details.area === "string" && details.area ? [details.area] : [])),
        qualificacoes: counts(participation.flatMap(({ details }) => typeof details.habilidades === "string"
          ? [...new Set(details.habilidades.split(/[,;\n]+/).map((item) => item.trim().slice(0, 80)).filter(Boolean))] : [])),
      } : null,
    };
  });
}

export async function writeConecta(input: unknown) {
  const action = actionSchema.parse(input);
  await recordTransaction(async (client) => {
    const { congregation, userId, canUse } = await access(client);
    if (!canUse) throw new ApiError(403, "Seu perfil permite somente consultar indicadores.");
    if (action.acao === "perfil") {
      const fields = action.listar ? [...new Set(action.camposVisiveis)] : [];
      if (action.listar && (!action.participa || !fields.length)) {
        throw new ApiError(400, "Ative a participação e escolha pelo menos um campo para o diretório.");
      }
      await client.query(`
        INSERT INTO icsv_conecta_profiles AS p
          (user_id, congregation_id, details, visible_fields, active, listed, opted_in_at)
        VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $5 THEN now() END)
        ON CONFLICT (user_id, congregation_id) DO UPDATE SET
          details = EXCLUDED.details, visible_fields = EXCLUDED.visible_fields,
          active = EXCLUDED.active, listed = EXCLUDED.listed, updated_at = now(),
          opted_in_at = CASE WHEN NOT EXCLUDED.active THEN NULL ELSE coalesce(p.opted_in_at, now()) END
      `, [userId, congregation, action.detalhes, fields, action.participa, action.listar]);
      if (!action.participa) {
        await client.query("DELETE FROM icsv_conecta_interests WHERE user_id = $1 AND congregation_id = $2", [userId, congregation]);
      }
      return;
    }
    if (action.acao === "retirar-interesse") {
      await client.query(`
        DELETE FROM icsv_conecta_interests WHERE opportunity_id = $1 AND user_id = $2 AND congregation_id = $3
      `, [action.oportunidadeId, userId, congregation]);
      return;
    }
    const participation = await client.query("SELECT 1 FROM icsv_conecta_profiles WHERE user_id = $1 AND congregation_id = $2 AND active", [userId, congregation]);
    if (!participation.rowCount) throw new ApiError(403, "Ative sua participação no perfil profissional para continuar.");

    if (action.acao === "empresa") {
      if (action.id) {
        const result = await client.query(`
          UPDATE icsv_conecta_companies SET name = $4, sector = $5, services = $6, contact = $7,
            active = $8, updated_at = now()
          WHERE id = $1 AND owner_id = $2 AND congregation_id = $3
        `, [action.id, userId, congregation, action.nome, action.segmento, action.servicos, action.contato, action.ativa]);
        if (!result.rowCount) throw new ApiError(404, "Empresa não encontrada.");
      } else {
        await client.query(`
          INSERT INTO icsv_conecta_companies (id, owner_id, congregation_id, name, sector, services, contact, active)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `, [randomUUID(), userId, congregation, action.nome, action.segmento, action.servicos, action.contato, action.ativa]);
      }
      return;
    }

    if (action.acao === "oportunidade") {
      if (action.empresaId) {
        const company = await client.query(`
          SELECT 1 FROM icsv_conecta_companies WHERE id = $1 AND owner_id = $2 AND congregation_id = $3
            AND (active OR $4 <> 'aberta')
        `, [action.empresaId, userId, congregation, action.status]);
        if (!company.rowCount) throw new ApiError(404, "Selecione uma das suas empresas habilitadas.");
      }
      const identifiers = [action.id ?? randomUUID(), userId, congregation];
      const values = [action.empresaId, action.titulo, action.tipo, action.descricao, action.requisitos, action.status];
      if (action.id) {
        const result = await client.query(`
          UPDATE icsv_conecta_opportunities SET company_id = $4, title = $5, kind = $6, description = $7,
            requirements = $8, status = $9, updated_at = now()
          WHERE id = $1 AND owner_id = $2 AND congregation_id = $3
        `, [...identifiers, ...values]);
        if (!result.rowCount) throw new ApiError(404, "Oportunidade não encontrada.");
      } else {
        await client.query(`
          INSERT INTO icsv_conecta_opportunities (id, owner_id, congregation_id, company_id, title, kind, description, requirements, status)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        `, [...identifiers, ...values]);
      }
      return;
    }

    const available = await client.query(`
      SELECT 1 FROM icsv_conecta_opportunities o
      JOIN icsv_conecta_profiles p ON (p.user_id, p.congregation_id) = (o.owner_id, o.congregation_id)
      JOIN icsv_records u ON u.id = o.owner_id
      LEFT JOIN icsv_conecta_companies c ON c.id = o.company_id
      WHERE o.id = $1 AND o.congregation_id = $2 AND o.owner_id <> $3 AND o.status = 'aberta'
        AND p.active AND (${activeAccount}) AND (c.active OR c.id IS NULL)
    `, [action.oportunidadeId, congregation, userId]);
    if (!available.rowCount) throw new ApiError(404, "Oportunidade indisponível para interesse.");
    await client.query(`
      INSERT INTO icsv_conecta_interests (opportunity_id, user_id, congregation_id, contact, note)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (opportunity_id, user_id) DO UPDATE SET contact = EXCLUDED.contact, note = EXCLUDED.note
    `, [action.oportunidadeId, userId, congregation, action.contato, action.mensagem]);
  });
}
