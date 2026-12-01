import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  financeSegments,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceData,
  type FinanceMovement,
  type FinancePeriod,
  type FinanceReport,
  type FinancePublication,
  type FinanceSection,
  type FinanceStatement,
  type FinanceTotals,
} from "@/lib/domain/finance";
import type { PoolClient } from "pg";
import { headquarters } from "./access-admin";
import { requireUser, type Actor } from "./auth";
import { readSnapshot, recordTransaction } from "./db";
import { ApiError } from "./http";

const periodSchema = z.object({
  de: z.iso.date("Informe uma data inicial válida.").optional(),
  ate: z.iso.date("Informe uma data final válida.").optional(),
});
const accountSchema = z.strictObject({
  nome: z.string().trim().min(1, "Informe o nome da conta simulada.").max(120),
  referencia: z.string().trim().min(1, "Informe uma referência fictícia.").max(30),
  saldoInicial: z.number("Informe um saldo inicial válido.").min(-999_999_999.99).max(999_999_999.99)
    .refine((value) => Number(value.toFixed(2)) === value, "Use até duas casas decimais."),
});
const allocationSchema = z.strictObject({
  movimentoId: z.uuid("Selecione uma movimentação válida."),
  segmento: z.enum(["caeb", "missoes", "campo"]).nullable(),
  contaId: z.uuid("Selecione uma conta válida.").nullable(),
});

export function canViewFinance(actor: Actor, section: FinanceSection) {
  return (actor.scope === "campo" || !!actor.congregacaoId) && actor.grants.has("finance:manage")
    || Boolean(section === "relatorios" && (actor.scope === "campo" || actor.congregacaoId)
      && ["finance:report", "finance:review", "finance:publish"].some((grant) => actor.grants.has(grant)));
}

async function financeCongregation(actor: Actor, section: FinanceSection, client?: PoolClient) {
  if (!canViewFinance(actor, section)) {
    throw new ApiError(403, "Você não tem acesso a esta seção financeira na congregação selecionada.");
  }
  return actor.congregacaoId ?? (await headquarters(client)).id;
}

function inPeriod(day: string, { de, ate }: FinancePeriod) {
  return (!de || day >= de) && (!ate || day <= ate);
}

function toCents(value: number) {
  return Math.round(value * 100);
}

function totals(rows: FinanceMovement[]): FinanceTotals {
  let income = 0;
  let expense = 0;
  for (const row of rows) {
    if (row.tipo === "receita") income += toCents(row.valor);
    else expense += toCents(row.valor);
  }

  return { receitas: income / 100, despesas: expense / 100, saldo: (income - expense) / 100, registros: rows.length };
}

function groups(movements: FinanceMovement[], keyFor: (row: FinanceMovement) => string) {
  const result = new Map<string, FinanceMovement[]>();
  for (const row of movements) {
    const key = keyFor(row);
    const group = result.get(key);
    if (group) group.push(row);
    else result.set(key, [row]);
  }
  return result;
}

function monthlyTotals(movements: FinanceMovement[]): FinanceReport["meses"] {
  return [...groups(movements, ({ data }) => data.slice(0, 7))]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([mes, rows]) => ({ mes, ...totals(rows) }));
}

function makeReport(movements: FinanceMovement[], categories: FinanceCategory[]): FinanceReport {
  const names = new Map(categories.map(({ id, nome }) => [id, nome]));
  const byCategory = groups(movements, ({ categoriaId }) => names.get(categoriaId) ?? "Sem categoria");

  return {
    totais: totals(movements),
    categorias: [...byCategory].map(([nome, rows]) => ({ nome, ...totals(rows) }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    meses: monthlyTotals(movements),
  };
}

function statement(account: FinanceAccount, allRows: FinanceMovement[], period: FinancePeriod): FinanceStatement {
  const { de } = period;
  const preceding = de ? allRows.filter(({ data }) => data < de) : [];
  const current = allRows.filter(({ data }) => inPeriod(data, period));
  let running = toCents(account.saldoInicial) + toCents(totals(preceding).saldo);
  const saldoAnterior = running / 100;
  const lancamentos = current.map((movement) => {
    const sign = movement.tipo === "receita" ? 1 : -1;
    running += sign * toCents(movement.valor);
    return { ...movement, saldo: running / 100 };
  });

  return { ...account, lancamentos, saldoAnterior, totais: totals(current), saldoFinal: running / 100 };
}

async function financialMovements(
  client: PoolClient,
  congregationId: string,
  readAllocations: boolean,
): Promise<FinanceMovement[]> {
  const { rows } = await client.query<Omit<FinanceMovement, "valor"> & { valor: string }>(`
    SELECT r.id, r.data->>'data' AS data, r.data->>'descricao' AS descricao,
      r.data->>'tipo' AS tipo, r.data->>'valor' AS valor, r.data->>'categoriaId' AS "categoriaId",
      a.segment AS segmento, a.bank_account_id AS "contaId"
    FROM icsv_records r LEFT JOIN icsv_finance_allocations a
      ON $2::boolean AND a.movement_id = r.id AND a.congregation_id = r.congregation_id
    WHERE r.resource = 'movimentacoes' AND r.congregation_id = $1 AND r.deleted_at IS NULL
    ORDER BY r.data->>'data', r.created_at, r.id
  `, [congregationId, readAllocations]);
  return rows.map((row) => ({ ...row, valor: Number(row.valor) }));
}

async function accounts(client: PoolClient, congregationId: string): Promise<FinanceAccount[]> {
  const { rows } = await client.query<{ id: string; name: string; reference: string; opening_cents: string }>(`
    SELECT id, name, reference, opening_cents FROM icsv_finance_accounts
    WHERE congregation_id = $1 ORDER BY name, id
  `, [congregationId]);

  return rows.map(({ id, name, reference, opening_cents }) => ({
    id, nome: name, referencia: reference, saldoInicial: Number(opening_cents) / 100,
  }));
}

async function financeCategories(client: PoolClient, congregationId: string): Promise<FinanceCategory[]> {
  const { rows } = await client.query<FinanceCategory>(`
    SELECT id, data->>'nome' AS nome, data->>'tipo' AS tipo, (data->>'ativo' = 'true') AS ativo
    FROM icsv_records WHERE resource = 'categorias' AND congregation_id = $1 AND deleted_at IS NULL
    ORDER BY created_at, id
  `, [congregationId]);
  return rows;
}

export function readFinance(request: Request, section: FinanceSection): Promise<FinanceData> {
  return readSnapshot((client) => financeInSnapshot(client, request, section));
}

async function financeInSnapshot(client: PoolClient, request: Request, section: FinanceSection): Promise<FinanceData> {
  const actor = await requireUser(client);
  const congregationId = await financeCongregation(actor, section, client);
  const query = new URL(request.url).searchParams;
  if (query.has("congregacaoId") && query.get("congregacaoId") !== congregationId) {
    throw new ApiError(403, "Consulte os dados da congregação selecionada.");
  }
  const period = periodSchema.parse({ de: query.get("de") || undefined, ate: query.get("ate") || undefined });
  if (period.de && period.ate && period.de > period.ate) {
    throw new ApiError(400, "A data final deve ser igual ou posterior à data inicial.");
  }

  if (section === "cadastros") {
    return { secao: section, categorias: await financeCategories(client, congregationId) };
  }

  if (section === "relatorios") {
    const fluxo = {
      elaborar: actor.grants.has("finance:manage"),
      revisar: actor.grants.has("finance:review"),
      publicar: actor.grants.has("finance:publish"),
    };
    const interno = fluxo.elaborar;
    const publicacoes = await financePublications(client, congregationId, period,
      fluxo.elaborar || fluxo.revisar || fluxo.publicar);
    const relatorio = interno
      ? makeReport((await financialMovements(client, congregationId, false)).filter(({ data }) => inPeriod(data, period)),
        await financeCategories(client, congregationId))
      : publicacoes.find(({ situacao }) => situacao === "publicado")?.relatorio ?? makeReport([], []);
    return { secao: section, interno, relatorio, publicacoes, fluxo };
  }

  const usesCategories = section === "painel";
  const usesAccounts = section === "prestacao-de-contas" || section === "extratos-e-saldos";
  const allRows = await financialMovements(client, congregationId, true);
  const categories = usesCategories ? await financeCategories(client, congregationId) : [];
  const bankAccounts = usesAccounts ? await accounts(client, congregationId) : [];
  const movements = allRows.filter(({ data }) => inPeriod(data, period));

  if (section === "painel") {
    const segments: ({ nome: string } & FinanceTotals)[] = Object.entries(financeSegments).map(([key, nome]) => ({
      nome, ...totals(movements.filter(({ segmento }) => segmento === key)),
    }));
    segments.push({ nome: "Sem classificação", ...totals(movements.filter(({ segmento }) => !segmento)) });
    return { secao: section, relatorio: makeReport(movements, categories), segmentos: segments };
  }
  if (section === "prestacao-de-contas") {
    return { secao: section, movimentos: movements, contas: bankAccounts, totais: totals(movements) };
  }
  if (section === "extratos-e-saldos") {
    const byAccount = groups(allRows, ({ contaId }) => contaId ?? "");
    return {
      secao: section,
      extratos: bankAccounts.map((account) => statement(account, byAccount.get(account.id) ?? [], period)),
      semConta: totals(movements.filter(({ contaId }) => !contaId)),
    };
  }
  const selected = movements.filter(({ segmento }) => segmento === section);
  return { secao: section, movimentos: selected, totais: totals(selected) };
}

export async function createFinanceAccount(section: string, input: unknown) {
  return recordTransaction(async (client) => {
    const actor = await requireUser(client);
    const congregationId = await financeCongregation(actor, "extratos-e-saldos", client);
    if (section !== "extratos-e-saldos") throw new ApiError(405, "Operação indisponível nesta seção.");
    const data = accountSchema.parse(input);
    const id = randomUUID();
    await client.query(`
      INSERT INTO icsv_finance_accounts (id, congregation_id, name, reference, opening_cents)
      VALUES ($1, $2, $3, $4, $5)
    `, [id, congregationId, data.nome, data.referencia, toCents(data.saldoInicial)]);
    return { id };
  });
}

export async function allocateMovement(section: string, input: unknown) {
  await recordTransaction(async (client) => {
    const actor = await requireUser(client);
    const congregationId = await financeCongregation(actor, "prestacao-de-contas", client);
    if (section !== "prestacao-de-contas") throw new ApiError(405, "Operação indisponível nesta seção.");
    const { movimentoId, segmento, contaId } = allocationSchema.parse(input);

    const movement = await client.query(`
      SELECT 1 FROM icsv_records
      WHERE id = $1 AND resource = 'movimentacoes' AND congregation_id = $2 AND deleted_at IS NULL
    `, [movimentoId, congregationId]);
    if (!movement.rowCount) throw new ApiError(404, "Movimentação não encontrada.");
    if (contaId) {
      const account = await client.query(`
        SELECT 1 FROM icsv_finance_accounts WHERE id = $1 AND congregation_id = $2
      `, [contaId, congregationId]);
      if (!account.rowCount) throw new ApiError(404, "Conta simulada não encontrada.");
    }

    await client.query(`
      INSERT INTO icsv_finance_allocations (movement_id, congregation_id, segment, bank_account_id, updated_by)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (movement_id) DO UPDATE SET
        congregation_id = EXCLUDED.congregation_id, segment = EXCLUDED.segment,
        bank_account_id = EXCLUDED.bank_account_id, updated_by = EXCLUDED.updated_by, updated_at = now()
    `, [movimentoId, congregationId, segmento, contaId, actor.id]);
  });
}

const publicationTransitions = {
  enviar: { from: "rascunho", to: "em_revisao", grant: "finance:manage" },
  aprovar: { from: "em_revisao", to: "aprovado", grant: "finance:review" },
  devolver: { from: "em_revisao", to: "devolvido", grant: "finance:review" },
  publicar: { from: "aprovado", to: "publicado", grant: "finance:publish" },
  retirar: { from: "publicado", to: "retirado", grant: "finance:publish" },
} as const;
const dateRangeSchema = z.strictObject({
  de: z.iso.date("Informe a data inicial do relatório."),
  ate: z.iso.date("Informe a data final do relatório."),
}).refine(({ de, ate }) => de <= ate, "A data final deve ser igual ou posterior à data inicial.");
const publicationActionSchema = z.strictObject({
  id: z.uuid("Selecione um relatório válido."),
  acao: z.enum(["enviar", "aprovar", "devolver", "publicar", "retirar"]),
});

function publishedSnapshot(rows: FinanceMovement[]): FinanceReport {
  const bySegment = groups(rows, ({ segmento }) => segmento ?? "");
  return {
    totais: totals(rows),
    categorias: [...Object.entries(financeSegments), ["", "Sem classificação"]].flatMap(([segment, nome]) => {
      const movements = bySegment.get(segment);
      return movements?.length ? [{ nome, ...totals(movements) }] : [];
    }),
    meses: monthlyTotals(rows),
  };
}

function publicTotals({ receitas, despesas, saldo, registros }: FinanceTotals): FinanceTotals {
  return { receitas, despesas, saldo, registros };
}

async function financePublications(
  client: PoolClient,
  congregationId: string,
  { de, ate }: FinancePeriod,
  workflow: boolean,
): Promise<FinancePublication[]> {
  const { rows } = await client.query<Omit<FinancePublication, "publicadoEm"> & { publicadoEm: Date | null }>(`
    SELECT id, period_start::text AS de, period_end::text AS ate, status AS situacao,
      snapshot AS relatorio, published_at AS "publicadoEm"
    FROM icsv_finance_publications
    WHERE congregation_id = $1 AND ($2::boolean OR status = 'publicado')
      AND ($3::date IS NULL OR period_end >= $3) AND ($4::date IS NULL OR period_start <= $4)
    ORDER BY period_end DESC, period_start DESC, created_at DESC, id
  `, [congregationId, workflow, de ?? null, ate ?? null]);

  const permittedLabels = new Set([...Object.values(financeSegments), "Sem classificação"]);
  return rows.map(({ id, de, ate, situacao, publicadoEm, relatorio }) => ({
    id, de, ate, situacao, publicadoEm: publicadoEm?.toISOString() ?? null,
    relatorio: {
      totais: publicTotals(relatorio.totais),
      categorias: relatorio.categorias.filter(({ nome }) => permittedLabels.has(nome))
        .map(({ nome, ...category }) => ({ nome, ...publicTotals(category) })),
      meses: relatorio.meses.filter(({ mes }) => /^\d{4}-\d{2}$/.test(mes))
        .map(({ mes, ...month }) => ({ mes, ...publicTotals(month) })),
    },
  }));
}

export function createFinancePublication(input: unknown) {
  return recordTransaction(async (client) => {
    const actor = await requireUser(client);
    const congregationId = await financeCongregation(actor, "relatorios", client);
    if (!actor.grants.has("finance:manage")) throw new ApiError(403, "Você não pode elaborar relatórios.");
    const { de, ate } = dateRangeSchema.parse(input);
    const rows = (await financialMovements(client, congregationId, true)).filter(({ data }) => inPeriod(data, { de, ate }));
    const id = randomUUID();
    await client.query(`
      INSERT INTO icsv_finance_publications (id, congregation_id, period_start, period_end, snapshot, created_by)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [id, congregationId, de, ate, JSON.stringify(publishedSnapshot(rows)), actor.id]);
    await client.query(`
      INSERT INTO icsv_finance_publication_events (publication_id, actor_id, action)
      VALUES ($1, $2, 'criar')
    `, [id, actor.id]);
    return { id };
  });
}

export async function transitionFinancePublication(input: unknown) {
  await recordTransaction(async (client) => {
    const actor = await requireUser(client);
    const congregationId = await financeCongregation(actor, "relatorios", client);
    const { id, acao } = publicationActionSchema.parse(input);
    const transition = publicationTransitions[acao];
    if (!actor.grants.has(transition.grant)) throw new ApiError(403, "Você não pode realizar esta etapa do relatório.");
    const { rowCount } = await client.query(`
      UPDATE icsv_finance_publications
      SET status = $3, published_at = CASE WHEN $3 = 'publicado' THEN now() ELSE published_at END
      WHERE id = $1 AND congregation_id = $2 AND status = $4
    `, [id, congregationId, transition.to, transition.from]);
    if (!rowCount) {
      const publication = await client.query(`
        SELECT 1 FROM icsv_finance_publications WHERE id = $1 AND congregation_id = $2
      `, [id, congregationId]);
      if (!publication.rowCount) throw new ApiError(404, "Relatório não encontrado.");
      throw new ApiError(409, "O relatório mudou de situação. Atualize a página para continuar.");
    }
    await client.query(`
      INSERT INTO icsv_finance_publication_events (publication_id, actor_id, action) VALUES ($1, $2, $3)
    `, [id, actor.id, acao]);
  });
}
