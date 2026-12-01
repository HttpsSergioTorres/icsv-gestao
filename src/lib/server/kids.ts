import { randomBytes, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { createExternalGuardian, grantKidsProfile, headquarters } from "./access-admin";
import { assertGrant, hashPassword, hashToken, requireUser, type Actor } from "./auth";
import { database, readSnapshot, recordTransaction } from "./db";
import { ApiError } from "./http";
import type { KidsParticipation } from "./kids-turmas";
import { eligibleChild, hasKidsAccess, kidsTerm } from "./kids-access";

const uuid = z.uuid("Identificador inválido.").toLowerCase();
const inviteCode = z.strictObject({
  codigo: z.string().trim().regex(/^[A-Za-z0-9_-]{32}$/, "Informe o código entregue pela ICSV."),
});
const register = z.strictObject({
  nome: z.string().trim().min(2, "Informe seu nome.").max(200),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Informe um e-mail válido.")),
  senha: z.string().min(8, "Use uma senha com pelo menos 8 caracteres.").max(128),
});

export async function kidsCongregation(actor: Actor, client?: PoolClient) {
  if (actor.congregacaoId) return actor.congregacaoId;
  if (actor.scope === "campo") return (await headquarters(client)).id;
  throw new ApiError(403, "Selecione a congregação para continuar.");
}

function guardianScope(actor: Actor, client?: PoolClient) {
  if (actor.grants.has("kids:play")) throw new ApiError(403, "Troque de perfil para gerenciar seus vínculos.");
  return kidsCongregation(actor, client);
}

export async function registerGuardian(input: unknown) {
  const { nome, email, senha } = register.parse(input);
  const passwordHash = await hashPassword(senha);
  try {
    await recordTransaction(async (client) => {
      const { rowCount } = await client.query(`
        SELECT 1 FROM icsv_records
        WHERE resource = 'usuarios' AND deleted_at IS NULL AND lower(data->>'email') = $1
        LIMIT 1`, [email]);
      if (!rowCount) await createExternalGuardian(client, { name: nome, email, passwordHash });
    });
  } catch (error) {
    // Return the same result for an existing email, including a duplicate inserted concurrently.
    if (error instanceof Error && "code" in error && error.code === "23505"
      && "constraint" in error && error.constraint === "icsv_users_email") return;
    throw error;
  }
}

export async function getMyKidsLinks() {
  return readSnapshot(async (client) => {
    const actor = await requireUser(client);
    const congregationId = await guardianScope(actor, client);
    const term = kidsTerm();
    const { rows } = await client.query<{
      id: string; status: string; crianca: string | null; solicitadoEm: Date;
      aceiteEm: Date | null; elegivel: boolean;
    }>(`
      SELECT l.id, l.status, l.requested_at AS "solicitadoEm",
        CASE WHEN l.status = 'confirmado' AND (${eligibleChild}) THEN p.data->>'nome' END AS crianca,
        a.accepted_at AS "aceiteEm",
        coalesce((${eligibleChild}), false) AS elegivel
      FROM icsv_kids_links l
      LEFT JOIN icsv_records p ON p.id = l.child_id AND p.congregation_id = l.congregation_id
      LEFT JOIN icsv_kids_acceptances a ON a.link_id = l.id AND a.guardian_id = l.guardian_id
        AND a.term_version = $3 AND a.term_hash = $4 AND a.demo = $5
      WHERE l.guardian_id = $1 AND l.congregation_id = $2
      ORDER BY l.requested_at DESC, l.id`, [actor.id, congregationId, term?.version, term?.hash, term?.demo]);

    const enabled = rows.filter(({ elegivel, status, aceiteEm }) => elegivel && status === "confirmado" && aceiteEm)
      .map(({ id }) => id);
    const participation = new Map<string, KidsParticipation[]>();
    if (enabled.length) {
      const { rows: meetings } = await client.query<Omit<KidsParticipation, "inicio"> & { inicio: Date; link_id: string }>(`
        SELECT l.id AS link_id, c.name AS turma, a.id, a.title AS titulo, a.description AS descricao,
          a.starts_at AS inicio, CASE m.present WHEN true THEN 'presente' WHEN false THEN 'ausente' ELSE NULL END AS presenca
        FROM icsv_kids_links l
        JOIN icsv_kids_enrollments e ON e.child_id = l.child_id AND e.removed_at IS NULL
        JOIN icsv_kids_classes c ON c.id = e.class_id AND c.congregation_id = l.congregation_id
        JOIN icsv_kids_activities a ON a.class_id = c.id AND a.starts_at >= e.enrolled_at
        LEFT JOIN icsv_kids_attendance m ON m.activity_id = a.id AND m.child_id = l.child_id
        WHERE l.id = ANY($1::uuid[]) AND (a.starts_at >= now() OR m.activity_id IS NOT NULL)
        ORDER BY a.starts_at DESC, a.id`, [enabled]);
      for (const { link_id, inicio, ...meeting } of meetings) {
        const list = participation.get(link_id) ?? [];
        list.push({ ...meeting, inicio: inicio.toISOString() });
        participation.set(link_id, list);
      }
    }
    return {
      termo: term && { versao: term.version, texto: term.text, demo: term.demo, identificador: term.hash },
      vinculos: rows.map(({ elegivel, ...link }) => ({
        ...link, habilitado: elegivel && link.status === "confirmado" && !!link.aceiteEm,
        programacao: participation.get(link.id) ?? [],
      })),
    };
  });
}

export async function getKidsAdministration(actor: Actor) {
  assertGrant(actor, "kids:manage");
  const scope = await kidsCongregation(actor);
  const [children, links] = await Promise.all([
    database().query<{ id: string; nome: string }>(`
      SELECT p.id, p.data->>'nome' AS nome FROM icsv_records p
      WHERE p.congregation_id = $1 AND (${eligibleChild}) ORDER BY p.data->>'nome', p.id`, [scope]),
    database().query(`
      SELECT l.id, l.status, l.requested_at AS "solicitadoEm", l.reviewed_at AS "revisadoEm",
        coalesce(p.data->>'nome', 'Cadastro infantil indisponível') AS crianca,
        u.data->>'nome' AS responsavel, u.data->>'email' AS email,
        l.guardian_id = $2 AS "proprioVinculo"
      FROM icsv_kids_links l
      LEFT JOIN icsv_records p ON p.id = l.child_id AND p.congregation_id = l.congregation_id
        AND p.resource = 'pessoas' AND p.deleted_at IS NULL
      JOIN icsv_records u ON u.id = l.guardian_id AND u.resource = 'usuarios'
      WHERE l.congregation_id = $1 ORDER BY l.requested_at DESC, l.id`, [scope, actor.id]),
  ]);
  return { criancas: children.rows, vinculos: links.rows };
}

export async function createKidsInvitation(input: unknown) {
  const { criancaId } = z.strictObject({ criancaId: uuid }).parse(input);
  const codigo = randomBytes(24).toString("base64url");
  const codeHash = hashToken(codigo);
  const expires = await recordTransaction(async (client) => {
    const actor = await requireUser(client);
    assertGrant(actor, "kids:manage");
    const scope = await kidsCongregation(actor, client);
    const { rows } = await client.query<{ expires_at: Date }>(`
      INSERT INTO icsv_kids_invites (id, congregation_id, child_id, created_by, code_hash, expires_at)
      SELECT $1, p.congregation_id, p.id, $2, $3, clock_timestamp() + interval '72 hours' FROM icsv_records p
      WHERE p.id = $4 AND p.congregation_id = $5 AND (${eligibleChild})
      RETURNING expires_at`, [randomUUID(), actor.id, codeHash, criancaId, scope]);
    if (!rows[0]) throw new ApiError(404, "Cadastro infantil ativo não encontrado.");
    return rows[0].expires_at;
  });
  return { codigo, expiraEm: expires.toISOString() };
}

export async function requestKidsLink(input: unknown) {
  const { codigo } = inviteCode.parse(input);
  await recordTransaction(async (client) => {
    const actor = await requireUser(client);
    const scope = await guardianScope(actor, client);
    const { rows } = await client.query<{ id: string; child_id: string }>(`
      UPDATE icsv_kids_invites i SET used_at = clock_timestamp()
      FROM icsv_records p
      WHERE i.code_hash = $1 AND i.congregation_id = $2 AND i.used_at IS NULL AND i.expires_at > clock_timestamp()
        AND p.id = i.child_id AND p.congregation_id = i.congregation_id AND (${eligibleChild})
      RETURNING i.id, i.child_id`, [hashToken(codigo), scope]);
    const invite = rows[0];
    if (!invite) throw new ApiError(400, "Código inválido, expirado ou já utilizado. Solicite outro código à administração.");
    await client.query(`
      INSERT INTO icsv_kids_links (id, congregation_id, child_id, guardian_id, invite_id, status)
      VALUES ($1, $2, $3, $4, $5, 'pendente')`, [randomUUID(), scope, invite.child_id, actor.id, invite.id]);
  });
}

async function clearKidsSelections(client: PoolClient, guardianId: string, scope: string) {
  if (await hasKidsAccess(guardianId, scope, client)) return;

  await client.query(`
    UPDATE icsv_sessions s SET assignment_id = NULL
    FROM icsv_account_access a
    JOIN icsv_records p ON p.id = a.profile_id AND p.resource = 'perfis'
    WHERE s.user_id = $1 AND a.user_id = s.user_id AND s.assignment_id = a.id
      AND a.congregation_id = $2 AND p.data->'permissoes' ? 'kids:play'`,
  [guardianId, scope]);
}

const reviewActions = { confirmar: "confirmado", rejeitar: "rejeitado", revogar: "revogado" } as const;

export async function reviewKidsLink(linkId: string, input: unknown) {
  const id = uuid.parse(linkId);
  const { acao } = z.strictObject({ acao: z.enum(["confirmar", "rejeitar", "revogar"]) }).parse(input);
  await recordTransaction(async (client) => {
    const actor = await requireUser(client);
    assertGrant(actor, "kids:manage");
    const scope = await kidsCongregation(actor, client);
    const { rows: [link] } = await client.query<{ guardian_id: string }>(`
      UPDATE icsv_kids_links l
      SET status = $1, reviewed_at = now(), reviewed_by = $2
      FROM icsv_records u
      WHERE l.id = $3 AND l.congregation_id = $4 AND l.status = $5
        AND u.id = l.guardian_id AND u.resource = 'usuarios'
        AND ($1 <> 'confirmado' OR (
          l.guardian_id <> $2 AND u.deleted_at IS NULL AND u.data->>'ativo' = 'true'
          AND EXISTS (
            SELECT 1 FROM icsv_records p
            WHERE p.id = l.child_id AND p.congregation_id = l.congregation_id AND (${eligibleChild})
          )
        ))
      RETURNING l.guardian_id`,
    [reviewActions[acao], actor.id, id, scope, acao === "revogar" ? "confirmado" : "pendente"]);
    if (!link) throw new ApiError(409, "Vínculo indisponível para esta revisão. Confira o estado e a autorização.");
    if (acao === "revogar") await clearKidsSelections(client, link.guardian_id, scope);
  });
}

export async function withdrawKidsLink(linkId: string) {
  const id = uuid.parse(linkId);
  await recordTransaction(async (client) => {
    const actor = await requireUser(client);
    const scope = await guardianScope(actor, client);
    const { rowCount } = await client.query(`
      UPDATE icsv_kids_links SET status = 'revogado', reviewed_at = now(), reviewed_by = $2
      WHERE id = $1 AND guardian_id = $2 AND congregation_id = $3
        AND status IN ('pendente', 'confirmado')`, [id, actor.id, scope]);
    if (rowCount !== 1) throw new ApiError(404, "Vínculo ativo não encontrado.");
    await clearKidsSelections(client, actor.id, scope);
  });
}

export async function acceptKidsTerm(linkId: string, input: unknown) {
  const id = uuid.parse(linkId);
  const { versao, identificador } = z.strictObject({
    aceite: z.literal(true),
    versao: z.string().min(1).max(96),
    identificador: z.string().regex(/^[a-f0-9]{64}$/, "Recarregue para consultar o termo de acesso vigente."),
  }).parse(input);
  const term = kidsTerm();
  if (!term || versao !== term.version || identificador !== term.hash) {
    throw new ApiError(409, "O termo vigente está indisponível ou foi alterado. Recarregue para consultar.");
  }

  await recordTransaction(async (client) => {
    const actor = await requireUser(client);
    const scope = await guardianScope(actor, client);
    const { rowCount } = await client.query(`
      SELECT 1 FROM icsv_kids_links l
      JOIN icsv_records p ON p.id = l.child_id AND p.congregation_id = l.congregation_id
      WHERE l.id = $1 AND l.guardian_id = $2 AND l.congregation_id = $3 AND l.status = 'confirmado'
        AND (${eligibleChild})`, [id, actor.id, scope]);
    if (rowCount !== 1) throw new ApiError(409, "O aceite exige um vínculo confirmado para esta conta.");
    await client.query(`
      INSERT INTO icsv_kids_acceptances (
        link_id, term_version, term_hash, guardian_id, guardian_name, guardian_email, demo
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (link_id, term_version, term_hash) DO NOTHING`,
    [id, term.version, term.hash, actor.id, actor.name, actor.email, term.demo]);
    await grantKidsProfile(client, actor.id, scope);
  });
}
