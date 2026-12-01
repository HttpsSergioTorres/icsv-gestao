import type { PoolClient } from "pg";
import { z } from "zod";
import { eventTime, iterateOccurrences, type RecurringEvent } from "@/lib/domain/occurrences";
import { headquarters } from "./access-admin";
import { assertGrant, requireUser, type Actor } from "./auth";
import { readSnapshot, recordTransaction } from "./db";
import { ApiError } from "./http";
import type { MemberContact, MemberEditorial, MemberEdition, MemberHome, MemberProgramItem } from "./member-types";

type Event = RecurringEvent & {
  id: string;
  tipo: "culto" | "evento";
  titulo: string;
  local?: string | null;
};
type Publication = MemberEditorial & { event_id: string; starts_at: Date };
type Grant = "member:read" | "member:manage";

const day = 86_400_000;
const localDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit",
});

function text(max: number) {
  return z.string().trim().max(max, `Use até ${max} caracteres.`);
}

const httpsLink = z.union([
  z.literal(""),
  z.url({ protocol: /^https$/ }).max(1000).refine((value) => {
    const url = URL.parse(value);
    return Boolean(url?.hostname && !url.username && !url.password);
  }, "Use um endereço HTTPS sem credenciais."),
]);
const edition = z.strictObject({
  eventId: z.uuid(),
  start: z.iso.datetime({ offset: true }),
  revision: z.number().int().min(0),
  title: text(160).min(1, "Informe o título."),
  location: text(160),
  theme: text(160),
  preacher: text(160),
  bibleReferences: text(400),
  summary: text(4000),
  photoUrl: httpsLink,
  photoAuthorized: z.boolean(),
  recordingUrl: httpsLink,
  published: z.boolean(),
});
const contact = z.strictObject({
  phone: text(40).refine((value) => {
    if (!value) return true;
    const digits = value.replace(/\D/g, "").length;
    return /^[0-9+() .-]+$/.test(value) && digits >= 8 && digits <= 15;
  }, "Informe um telefone válido."),
  email: z.union([z.literal(""), z.email("Informe um e-mail de contato válido.").max(254)]),
});

async function memberScope(client: PoolClient, grant: Grant) {
  const actor = await requireUser(client);
  assertGrant(actor, grant);
  const scoped = actor.congregacaoId;
  if (!scoped) {
    if (actor.scope === "campo") return { actor, congregation: await headquarters(client) };
    throw new ApiError(403, "Selecione um perfil de congregação.");
  }
  const { rows } = await client.query<{ id: string; nome: string }>(`
    SELECT id, data->>'nome' AS nome FROM icsv_records
    WHERE id = $1 AND resource = 'congregacoes' AND deleted_at IS NULL AND data->>'ativo' = 'true'
  `, [scoped]);
  if (!rows[0]) throw new ApiError(403, "Selecione uma congregação ativa.");
  return { actor, congregation: rows[0] };
}

const publicationFields = `
  event_id, starts_at, title, location, theme, preacher, bible_references AS "bibleReferences", summary,
  COALESCE(photo_url, '') AS "photoUrl", photo_authorized AS "photoAuthorized",
  COALESCE(recording_url, '') AS "recordingUrl", published, revision
`;
const programEventFilter = `
  e.resource = 'eventos' AND e.congregation_id = $1 AND e.deleted_at IS NULL
  AND e.data->>'status' <> 'cancelado' AND e.data->>'tipo' IN ('culto', 'evento')
`;

function occurrenceOn(event: Event, date: Date) {
  const until = new Date(date.getTime() + 1);
  for (const occurrence of iterateOccurrences(event, date, until)) {
    if (eventTime(occurrence.inicio) === date.getTime()) return occurrence;
  }
  return null;
}

function publishedItem(event: Event, item: Publication): MemberProgramItem | null {
  const occurrence = occurrenceOn(event, item.starts_at);
  if (!occurrence) return null;
  return {
    id: `${event.id}:${occurrence.inicio}`, start: occurrence.inicio, end: occurrence.fim,
    type: event.tipo, title: item.title, location: item.location, theme: item.theme, preacher: item.preacher,
    bibleReferences: item.bibleReferences, summary: item.summary,
    photoUrl: item.photoAuthorized ? item.photoUrl || null : null, recordingUrl: item.recordingUrl || null,
  };
}

async function publishedProgram(client: PoolClient, congregationId: string, past: boolean) {
  const { rows } = await client.query<Publication & { event: Event }>(`
    SELECT ${publicationFields}, jsonb_build_object('id', e.id) || e.data AS event
    FROM icsv_member_publications p JOIN icsv_records e ON e.id = p.event_id
    WHERE ${programEventFilter} AND p.congregation_id = $1 AND p.published
      AND p.starts_at ${past ? "<" : ">="} now()
      AND ${past ? "e.data->>'tipo' = 'culto'" : "e.data->>'status' = 'agendado'"}
    ORDER BY p.starts_at ${past ? "DESC" : "ASC"}, p.event_id LIMIT 100
  `, [congregationId]);
  return rows.flatMap(({ event, ...publication }) => {
    const item = publishedItem(event, publication);
    return item ? [item] : [];
  });
}

async function ownContact(client: PoolClient, actor: Actor, congregationId: string) {
  if (!actor.pessoaId) return null;
  const { rows } = await client.query<MemberContact>(`
    SELECT data->>'nome' AS name, COALESCE(data->>'telefone', '') AS phone, COALESCE(data->>'email', '') AS email
    FROM icsv_records WHERE id = $1 AND congregation_id = $2 AND resource = 'pessoas'
      AND deleted_at IS NULL AND data->>'ativo' = 'true'
      AND data->>'tipo' IN ('membro', 'voluntario', 'lideranca')
  `, [actor.pessoaId, congregationId]);
  return rows[0] ?? null;
}

export function readMemberHome() {
  return readSnapshot(async (client): Promise<MemberHome> => {
    const { actor, congregation } = await memberScope(client, "member:read");
    const [upcoming, history, contactDetails] = await Promise.all([
      publishedProgram(client, congregation.id, false),
      publishedProgram(client, congregation.id, true),
      ownContact(client, actor, congregation.id),
    ]);
    const nextService = upcoming.find(({ type }) => type === "culto") ?? null;
    return {
      congregation: congregation.nome,
      nextService,
      events: upcoming.filter(({ id }) => id !== nextService?.id).slice(0, 12),
      history: history.slice(0, 60),
      contact: contactDetails,
    };
  });
}

export function updateMemberContact(input: unknown) {
  return recordTransaction(async (client) => {
    const { actor, congregation } = await memberScope(client, "member:read");
    const previous = await ownContact(client, actor, congregation.id);
    if (!previous) throw new ApiError(404, "Seu perfil ainda não está vinculado a um cadastro ativo. Procure a secretaria.");
    const { email, phone } = contact.parse(input);
    const emailChanged = email !== previous.email;
    const phoneChanged = phone !== previous.phone;
    if (emailChanged || phoneChanged) {
      await client.query(`
        UPDATE icsv_records SET data = data || $2::jsonb, updated_at = now()
        WHERE id = $1
      `, [actor.pessoaId, { email: email || null, telefone: phone || null }]);
      await client.query(`
        INSERT INTO icsv_record_history (resource, record_id, actor_id, action, changed_fields)
        VALUES ('pessoas', $1, $2, 'update', $3)
      `, [actor.pessoaId, actor.id, [...(emailChanged ? ["email"] : []), ...(phoneChanged ? ["telefone"] : [])]]);
    }
    return { name: previous.name, phone, email };
  });
}

function defaultEdition(event: Event): MemberEditorial {
  return {
    title: event.titulo, location: event.local || "", theme: "", preacher: "",
    bibleReferences: "", summary: "", photoUrl: "", photoAuthorized: false, recordingUrl: "",
    published: false, revision: 0,
  };
}

const dates = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() });

export function readMemberEditions(query: URLSearchParams) {
  return readSnapshot(async (client) => {
    const { congregation } = await memberScope(client, "member:manage");
    const now = Date.now();
    const { from, to } = dates.parse({ from: query.get("from") || undefined, to: query.get("to") || undefined });
    const start = new Date(`${from || localDay.format(now - 30 * day)}T00:00:00-03:00`);
    const end = new Date(new Date(`${to || localDay.format(now + 90 * day)}T00:00:00-03:00`).getTime() + day);
    if (end <= start || end.getTime() - start.getTime() > 366 * day) {
      throw new ApiError(400, "Escolha um período válido de até 365 dias.");
    }
    const [events, edits] = await Promise.all([
      client.query<{ event: Event }>(`
        SELECT jsonb_build_object('id', e.id) || e.data AS event FROM icsv_records e
        WHERE ${programEventFilter} ORDER BY e.created_at, e.id
      `, [congregation.id]),
      client.query<Publication>(`
        SELECT ${publicationFields} FROM icsv_member_publications
        WHERE congregation_id = $1 AND starts_at >= $2 AND starts_at < $3
      `, [congregation.id, start, end]),
    ]);
    const authored = new Map(edits.rows.map(({ event_id, starts_at, ...item }) => [`${event_id}:${starts_at.toISOString()}`, item]));
    const items: MemberEdition[] = [];
    for (const { event } of events.rows) {
      for (const occurrence of iterateOccurrences(event, start, end)) {
        if (eventTime(occurrence.inicio) < start.getTime()) continue;
        items.push({
          eventId: event.id, start: occurrence.inicio, type: event.tipo,
          editorial: authored.get(`${event.id}:${occurrence.inicio}`) ?? defaultEdition(event),
        });
      }
    }
    items.sort((left, right) => left.start.localeCompare(right.start) || left.eventId.localeCompare(right.eventId));
    return { items, from: localDay.format(start), to: localDay.format(end.getTime() - 1) };
  });
}

export function writeMemberEdition(input: unknown) {
  return recordTransaction(async (client) => {
    const { actor, congregation } = await memberScope(client, "member:manage");
    const item = edition.parse(input);
    const { rows } = await client.query<{ event: Event }>(`
      SELECT jsonb_build_object('id', e.id) || e.data AS event FROM icsv_records e
      WHERE ${programEventFilter} AND e.id = $2
    `, [congregation.id, item.eventId]);
    const start = new Date(item.start);
    if (!rows[0] || !occurrenceOn(rows[0].event, start)) {
      throw new ApiError(404, "A atividade ou o horário não está disponível na congregação.");
    }
    const { rowCount } = await client.query(`
      INSERT INTO icsv_member_publications AS p (
        event_id, starts_at, congregation_id, title, location, theme, preacher, bible_references,
        summary, photo_url, photo_authorized, recording_url, published, updated_by
      ) SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
      WHERE $15::int = 0 OR EXISTS (
        SELECT 1 FROM icsv_member_publications
        WHERE event_id = $1 AND starts_at = $2 AND congregation_id = $3 AND revision = $15
      )
      ON CONFLICT (event_id, starts_at, congregation_id) DO UPDATE SET
        title = excluded.title, location = excluded.location, theme = excluded.theme, preacher = excluded.preacher,
        bible_references = excluded.bible_references, summary = excluded.summary, photo_url = excluded.photo_url,
        photo_authorized = excluded.photo_authorized, recording_url = excluded.recording_url,
        published = excluded.published, updated_by = excluded.updated_by, updated_at = now(), revision = p.revision + 1
      WHERE p.congregation_id = $3 AND p.revision = $15
    `, [
      item.eventId, start, congregation.id, item.title, item.location, item.theme, item.preacher, item.bibleReferences,
      item.summary, item.photoUrl || null, item.photoAuthorized, item.recordingUrl || null, item.published, actor.id, item.revision,
    ]);
    if (rowCount !== 1) throw new ApiError(409, "A publicação foi alterada. Recarregue a lista antes de salvar.");
  });
}
