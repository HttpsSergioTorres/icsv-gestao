import { isIP } from "node:net";
import type { PoolClient } from "pg";
import { z } from "zod";
import type { RadioSettings, RadioStation } from "@/lib/domain/radio";
import { headquarters } from "./access-admin";
import { requireUser } from "./auth";
import { readSnapshot, recordTransaction } from "./db";
import { ApiError } from "./http";

const defaults: RadioSettings = {
  name: "Rádio Web ICSV", description: "", streamUrl: "", enabled: false, revision: 0,
};

const maximumUrlLength = 2048;
const localSuffixes = new Set(["arpa", "home", "internal", "lan", "local", "localhost", "onion", "test"]);
const domainLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const streamAddress = z.string().trim().max(maximumUrlLength, "O endereço de transmissão deve ter até 2048 caracteres.")
  .transform((value, context) => {
    if (value === "") return value;
    const address = /^https:\/\//i.test(value) && !/[\p{Cc}#]/u.test(value) ? URL.parse(value) : null;
    const hostname = address?.hostname.replace(/\.$/, "") ?? "";
    const labels = hostname.split(".");
    if (!address || address.username || address.password || address.href.length > maximumUrlLength ||
        hostname.length > 253 || isIP(hostname) || labels.length < 2 || !labels.every((label) => domainLabel.test(label)) ||
        localSuffixes.has(labels.at(-1) ?? "")) {
      context.addIssue({ code: "custom", message: "Informe um endereço de transmissão HTTPS com domínio público, sem credenciais ou fragmento." });
      return z.NEVER;
    }
    return address.href;
  });

const settingsInput = z.strictObject({
  name: z.string().trim().min(1, "Informe o nome da rádio.").max(100, "Use até 100 caracteres no nome da rádio.")
    .refine((value) => !/\p{Cc}/u.test(value), "Use apenas texto no nome da rádio."),
  description: z.string().trim().max(500, "Use até 500 caracteres na descrição.")
    .refine((value) => !/\p{Cc}/u.test(value.replace(/[\t\n\r]/g, "")), "Use apenas texto na descrição."),
  streamUrl: streamAddress,
  enabled: z.boolean(),
  revision: z.number().int().min(0).max(2_147_483_646),
}).refine(({ enabled, streamUrl }) => !enabled || Boolean(streamUrl), {
  message: "Informe o endereço de transmissão antes de ativar a rádio.", path: ["streamUrl"],
});

async function radioAccess(client: PoolClient, permission: "listen" | "manage") {
  const actor = await requireUser(client);
  const canManage = actor.grants.has("radio:manage");
  if (!canManage && (permission === "manage" || !actor.grants.has("radio:listen"))) {
    throw new ApiError(403, "Seu perfil não permite este acesso à Rádio Web.");
  }
  const { id: congregationId } = await headquarters(client);
  if (actor.scope !== "campo" && actor.congregacaoId !== congregationId) {
    throw new ApiError(403, "A Rádio Web está disponível para os perfis autorizados da ICSV San Vale.");
  }
  return { actor, congregationId };
}

export function readRadioStation() {
  return readSnapshot(async (client): Promise<RadioStation | null> => {
    const { congregationId } = await radioAccess(client, "listen");
    const { rows } = await client.query<RadioStation>(`
      SELECT name, description, stream_url AS "streamUrl", enabled
      FROM icsv_radio_settings
      WHERE congregation_id = $1 AND enabled AND stream_url IS NOT NULL
    `, [congregationId]);
    return rows[0] ?? null;
  });
}

export function readRadioSettings() {
  return readSnapshot(async (client): Promise<RadioSettings> => {
    const { congregationId } = await radioAccess(client, "manage");
    const { rows } = await client.query<RadioSettings>(`
      SELECT name, description, COALESCE(stream_url, '') AS "streamUrl", enabled, revision
      FROM icsv_radio_settings WHERE congregation_id = $1
    `, [congregationId]);
    return rows[0] ?? defaults;
  });
}

export function writeRadioSettings(input: unknown) {
  return recordTransaction(async (client): Promise<RadioSettings> => {
    const { actor, congregationId } = await radioAccess(client, "manage");
    const { name, description, streamUrl, enabled, revision } = settingsInput.parse(input);
    const { rows } = await client.query<RadioSettings>(`
      INSERT INTO icsv_radio_settings AS radio (
        congregation_id, name, description, stream_url, enabled, updated_by, revision
      )
      SELECT $1, $2, $3, $4, $5, $6, 1
      WHERE $7::int = 0 OR EXISTS (
        SELECT 1 FROM icsv_radio_settings WHERE congregation_id = $1 AND revision = $7
      )
      ON CONFLICT (congregation_id) DO UPDATE SET
        name = EXCLUDED.name, description = EXCLUDED.description, stream_url = EXCLUDED.stream_url,
        enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = now(), revision = radio.revision + 1
      WHERE radio.revision = $7
      RETURNING name, description, COALESCE(stream_url, '') AS "streamUrl", enabled, revision
    `, [congregationId, name, description, streamUrl || null, enabled, actor.id, revision]);
    if (!rows[0]) throw new ApiError(409, "Outra pessoa alterou a configuração da rádio. Recarregue antes de salvar novamente.");
    return rows[0];
  });
}
