import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { requireUser, type Actor } from "./auth";
import { readSnapshot, recordTransaction } from "./db";
import { ApiError } from "./http";
import { eligibleChild } from "./kids-access";
import { kidsCongregation } from "./kids";

const id = z.uuid("Selecione um registro válido.").toLowerCase();
const smallText = z.string().trim().max(500).default("");

const turmaInput = z.discriminatedUnion("acao", [
  z.strictObject({ acao: z.literal("criarTurma"), nome: z.string().trim().min(1).max(100), descricao: smallText }),
  z.strictObject({ acao: z.literal("atribuirProfessor"), turmaId: id, usuarioId: id, ativo: z.boolean() }),
  z.strictObject({ acao: z.literal("matricularCrianca"), turmaId: id, criancaId: id, ativo: z.boolean() }),
  z.strictObject({
    acao: z.literal("programar"), turmaId: id, titulo: z.string().trim().min(1).max(120),
    inicio: z.iso.datetime({ offset: true }), descricao: smallText,
  }),
  z.strictObject({
    acao: z.literal("registrarPresenca"), atividadeId: id, criancaId: id, presenca: z.enum(["presente", "ausente"]),
  }),
]);

type Named = { id: string; nome: string };
type AttendanceState = "presente" | "ausente";

export type KidsActivity = { id: string; titulo: string; descricao: string; inicio: string };
export type KidsParticipation = KidsActivity & { turma: string; presenca: AttendanceState | null };
export type KidsTurma = Named & {
  descricao: string;
  criancas: (Named & { matriculadaEm: string })[];
  professores: Named[];
  atividades: Array<KidsActivity & { presencas: Array<{ criancaId: string; presenca: AttendanceState }> }>;
};
export type KidsTurmasData = { turmas: KidsTurma[]; gerencia: boolean; criancas: Named[]; professores: Named[] };

async function authorization(client: PoolClient) {
  const actor = await requireUser(client);
  const gerencia = actor.grants.has("kids:manage");
  if (!gerencia && !actor.grants.has("kids:staff")) {
    throw new ApiError(403, "Seu perfil não tem acesso às turmas Kids.");
  }
  return { actor, gerencia, scope: await kidsCongregation(actor, client) };
}

const activeStaff = `
  u.resource = 'usuarios' AND u.deleted_at IS NULL AND u.data->>'ativo' = 'true'
  AND NOT EXISTS (
    SELECT 1 FROM icsv_managed_accounts m WHERE m.user_id = u.id AND m.external_guardian
  )
  AND EXISTS (
    SELECT 1 FROM icsv_account_access a
    JOIN icsv_records p ON p.id = a.profile_id AND p.resource = 'perfis'
    WHERE a.user_id = u.id AND a.congregation_id = $1
      AND p.deleted_at IS NULL AND p.data->>'ativo' = 'true'
      AND p.data->'permissoes' ? 'kids:staff' AND NOT (p.data->'permissoes' ?| ARRAY['kids:play', 'kids:guardian'])
  )
`;

export function readKidsTurmas(): Promise<KidsTurmasData> {
  return readSnapshot(async (client) => {
    const { actor, gerencia, scope } = await authorization(client);
    const { rows } = await client.query<Named & { descricao: string }>(`
      SELECT c.id, c.name AS nome, c.description AS descricao FROM icsv_kids_classes c
      WHERE c.congregation_id = $1 AND ($2 OR EXISTS (
        SELECT 1 FROM icsv_kids_class_staff s WHERE s.class_id = c.id AND s.user_id = $3 AND s.removed_at IS NULL
      )) ORDER BY c.name, c.id`,
    [scope, gerencia, actor.id]);
    const classes = rows.map(({ id }) => id);

    const { rows: enrolled } = await client.query<Named & { class_id: string; enrolled_at: Date }>(`
      SELECT e.class_id, e.enrolled_at, p.id, p.data->>'nome' AS nome FROM icsv_kids_enrollments e
      JOIN icsv_records p ON p.id = e.child_id AND p.congregation_id = $1
      WHERE e.class_id = ANY($2::uuid[]) AND e.removed_at IS NULL AND (${eligibleChild})
      ORDER BY p.data->>'nome', p.id`, [scope, classes]);

    const { rows: activities } = await client.query<{
      id: string; titulo: string; descricao: string; inicio: Date; class_id: string;
      presencas: Array<{ criancaId: string; presenca: AttendanceState }>;
    }>(`
      SELECT a.id, a.title AS titulo, a.description AS descricao, a.starts_at AS inicio, a.class_id,
        coalesce((
          SELECT jsonb_agg(jsonb_build_object('criancaId', m.child_id, 'presenca',
            CASE WHEN m.present THEN 'presente' ELSE 'ausente' END))
          FROM icsv_kids_attendance m
          JOIN icsv_kids_enrollments e ON e.class_id = m.class_id AND e.child_id = m.child_id
          JOIN icsv_records p ON p.id = e.child_id AND p.congregation_id = $1
          WHERE m.activity_id = a.id AND e.removed_at IS NULL AND e.enrolled_at <= a.starts_at AND (${eligibleChild})
        ), '[]'::jsonb) AS presencas
      FROM icsv_kids_activities a WHERE a.class_id = ANY($2::uuid[])
      ORDER BY a.starts_at DESC, a.id`, [scope, classes]);

    const { rows: staffByClass } = gerencia ? await client.query<Named & { class_id: string }>(`
      SELECT s.class_id, u.id, u.data->>'nome' AS nome FROM icsv_kids_class_staff s
      JOIN icsv_records u ON u.id = s.user_id
      WHERE s.class_id = ANY($2::uuid[]) AND s.removed_at IS NULL AND (${activeStaff})
      ORDER BY nome, u.id`, [scope, classes]) : { rows: [] };
    const { rows: availableChildren } = gerencia ? await client.query<Named>(`
      SELECT p.id, p.data->>'nome' AS nome FROM icsv_records p
      WHERE p.congregation_id = $1 AND (${eligibleChild})
      ORDER BY nome, p.id`, [scope]) : { rows: [] };
    const { rows: availableStaff } = gerencia ? await client.query<Named>(`
      SELECT u.id, u.data->>'nome' AS nome FROM icsv_records u WHERE (${activeStaff})
      ORDER BY nome, u.id`, [scope]) : { rows: [] };

    return { gerencia, criancas: availableChildren, professores: availableStaff, turmas: rows.map((turma) => ({
      ...turma,
      criancas: enrolled.filter(({ class_id }) => class_id === turma.id).map(({ id, nome, enrolled_at }) => ({ id, nome, matriculadaEm: enrolled_at.toISOString() })),
      professores: staffByClass.filter(({ class_id }) => class_id === turma.id).map(({ id, nome }) => ({ id, nome })),
      atividades: activities.filter(({ class_id }) => class_id === turma.id)
        .map(({ id, titulo, descricao, inicio, presencas }) => ({ id, titulo, descricao, inicio: inicio.toISOString(), presencas })),
    })) };
  });
}

type Access = { actor: Actor; gerencia: boolean; scope: string };

async function authorizedClass(client: PoolClient, access: Access, classId: string) {
  const { rowCount } = await client.query(`
    SELECT 1 FROM icsv_kids_classes c WHERE c.id = $1 AND c.congregation_id = $2 AND ($3 OR EXISTS (
      SELECT 1 FROM icsv_kids_class_staff s WHERE s.class_id = c.id AND s.user_id = $4 AND s.removed_at IS NULL
    ))`, [classId, access.scope, access.gerencia, access.actor.id]);
  if (!rowCount) throw new ApiError(404, "Turma não encontrada no seu acesso.");
}

export async function updateKidsTurmas(input: unknown) {
  const action = turmaInput.parse(input);
  await recordTransaction(async (client) => {
    const access = await authorization(client);
    const { actor, scope, gerencia } = access;
    if (action.acao === "registrarPresenca") {
      const { rows: [activity] } = await client.query<{ class_id: string }>(`
        SELECT a.class_id FROM icsv_kids_activities a
        JOIN icsv_kids_classes c ON c.id = a.class_id
        WHERE a.id = $1 AND c.congregation_id = $2`, [action.atividadeId, scope]);
      if (!activity) throw new ApiError(404, "Atividade não encontrada.");
      await authorizedClass(client, access, activity.class_id);
      const { rowCount } = await client.query(`
        INSERT INTO icsv_kids_attendance (activity_id, class_id, child_id, present, marked_by)
        SELECT a.id, a.class_id, e.child_id, $4, $5 FROM icsv_kids_activities a
        JOIN icsv_kids_enrollments e ON e.class_id = a.class_id AND e.child_id = $3
        JOIN icsv_records p ON p.id = e.child_id AND p.congregation_id = $2
        WHERE a.id = $1 AND e.removed_at IS NULL AND e.enrolled_at <= a.starts_at
          AND a.starts_at <= now() AND (${eligibleChild})
        ON CONFLICT (activity_id, child_id) DO UPDATE
          SET present = EXCLUDED.present, marked_by = EXCLUDED.marked_by, marked_at = now()`,
      [action.atividadeId, scope, action.criancaId, action.presenca === "presente", actor.id]);
      if (!rowCount) throw new ApiError(409, "Registre a presença após o início da atividade e para uma criança matriculada na data.");
      return;
    }

    if (action.acao !== "programar" && !gerencia) {
      throw new ApiError(403, "Somente a administração Kids pode criar turmas e gerenciar vínculos.");
    }
    if (action.acao === "criarTurma") {
      await client.query(`
        INSERT INTO icsv_kids_classes (id, congregation_id, name, description)
        VALUES ($1, $2, $3, $4)`, [randomUUID(), scope, action.nome, action.descricao]);
      return;
    }
    await authorizedClass(client, access, action.turmaId);

    if (action.acao === "programar") {
      await client.query(`
        INSERT INTO icsv_kids_activities (id, class_id, title, starts_at, description, created_by)
        VALUES ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), action.turmaId, action.titulo, action.inicio, action.descricao, actor.id]);
      return;
    }
    if (action.acao === "atribuirProfessor") {
      if (!action.ativo) {
        await client.query(`
          UPDATE icsv_kids_class_staff SET removed_at = now(), removed_by = $3
          WHERE class_id = $1 AND user_id = $2 AND removed_at IS NULL`, [action.turmaId, action.usuarioId, actor.id]);
        return;
      }
      const { rowCount } = await client.query(`
        INSERT INTO icsv_kids_class_staff (class_id, user_id, assigned_by)
        SELECT $2, u.id, $4 FROM icsv_records u WHERE u.id = $3 AND (${activeStaff})
        ON CONFLICT (class_id, user_id) DO UPDATE
          SET removed_at = NULL, removed_by = NULL, assigned_at = now(), assigned_by = EXCLUDED.assigned_by`,
      [scope, action.turmaId, action.usuarioId, actor.id]);
      if (!rowCount) throw new ApiError(404, "Selecione um professor ativo da congregação.");
      return;
    }
    if (!action.ativo) {
      await client.query("UPDATE icsv_kids_enrollments SET removed_at = now() WHERE class_id = $1 AND child_id = $2 AND removed_at IS NULL",
        [action.turmaId, action.criancaId]);
      return;
    }
    const { rowCount } = await client.query(`
      INSERT INTO icsv_kids_enrollments (class_id, child_id)
      SELECT $2, p.id FROM icsv_records p
      WHERE p.id = $3 AND p.congregation_id = $1 AND (${eligibleChild})
      ON CONFLICT (class_id, child_id) DO UPDATE
        SET removed_at = NULL, enrolled_at = CASE
          WHEN icsv_kids_enrollments.removed_at IS NOT NULL THEN now()
          ELSE icsv_kids_enrollments.enrolled_at
        END`, [scope, action.turmaId, action.criancaId]);
    if (!rowCount) throw new ApiError(404, "Selecione um cadastro infantil ativo da congregação.");
  });
}
