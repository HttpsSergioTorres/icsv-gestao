import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { database } from "./db";
import { ApiError } from "./http";

export function rateKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

export async function consumeRateLimit(key: string, limit: number) {
  const { rows } = await database().query<{ attempts: number }>(`
    INSERT INTO icsv_login_attempts AS a (email_hash, attempts, window_start)
    VALUES ($1, 1, now())
    ON CONFLICT (email_hash) DO UPDATE SET
      attempts = CASE WHEN a.window_start < now() - interval '1 minute' THEN 1 ELSE a.attempts + 1 END,
      window_start = CASE WHEN a.window_start < now() - interval '1 minute' THEN now() ELSE a.window_start END
    RETURNING attempts
  `, [rateKey(key)]);
  if (rows[0].attempts > limit) {
    throw new ApiError(429, "Muitas tentativas. Aguarde um minuto e tente novamente.");
  }
}

export async function limitPublicRequest(request: Request, action: string, perSource: number, total: number) {
  const address = process.env.ICSV_TRUST_PROXY === "true" ? request.headers.get("x-real-ip")?.trim() : null;
  if (address && isIP(address)) await consumeRateLimit(`public:${action}:source:${address}`, perSource);
  await consumeRateLimit(`public:${action}:all`, total);
}
