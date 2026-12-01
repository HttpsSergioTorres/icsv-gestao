import { readdir } from "node:fs/promises";
import { withDatabase } from "./db.mjs";

class ProductionConfigError extends Error {}

function configuration() {
  let origin, database;
  try {
    origin = new URL(process.env.ICSV_APP_ORIGIN);
  } catch {
    throw new ProductionConfigError("Defina ICSV_APP_ORIGIN com a origem HTTPS pública.");
  }
  if (origin.protocol !== "https:" || origin.origin !== process.env.ICSV_APP_ORIGIN) {
    throw new ProductionConfigError("Use somente a origem HTTPS, sem caminho nem barra final.");
  }
  if (process.env.SESSION_COOKIE_SECURE !== undefined && process.env.SESSION_COOKIE_SECURE !== "true") {
    throw new ProductionConfigError("A publicação exige cookies de sessão seguros.");
  }
  if (process.env.ICSV_KIDS_DEMO === "true") throw new ProductionConfigError("Desative ICSV_KIDS_DEMO para publicar.");
  try {
    database = new URL(process.env.DATABASE_URL);
  } catch {
    throw new ProductionConfigError("Defina DATABASE_URL para a base institucional.");
  }
  if (!["postgres:", "postgresql:"].includes(database.protocol) || !database.hostname ||
    database.searchParams.has("host") || database.searchParams.has("hostaddr")) {
    throw new ProductionConfigError("Use uma URL PostgreSQL com um servidor explícito e sem redirecionamento de host.");
  }
  const password = decodeURIComponent(database.password);
  if (!password || ["icsv", "icsv_local"].includes(password)) {
    throw new ProductionConfigError("Use uma credencial PostgreSQL própria para produção.");
  }
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(database.hostname);
  if (!local && database.searchParams.get("sslmode") !== "verify-full") {
    throw new ProductionConfigError("Uma base remota exige TLS com sslmode=verify-full.");
  }
}

async function verifyDatabase(client) {
  const migrations = (await readdir(new URL("../db/migrations/", import.meta.url))).filter((file) => file.endsWith(".sql"));
  let applied;
  try {
    const { rows } = await client.query("SELECT name FROM icsv_migrations");
    applied = new Set(rows.map(({ name }) => name));
  } catch {
    throw new ProductionConfigError("Execute as migrações na base institucional antes de iniciar.");
  }
  if (migrations.some((name) => !applied.has(name))) {
    throw new ProductionConfigError("Há migrações pendentes na base institucional.");
  }
  const { rows: [checks] } = await client.query(`
    SELECT EXISTS (
      SELECT 1 FROM icsv_records
      WHERE resource = 'usuarios' AND deleted_at IS NULL AND data->>'email' LIKE '%@icsv.example'
    ) AS demo,
    EXISTS (
      SELECT 1 FROM pg_class c CROSS JOIN pg_roles r
      WHERE c.relnamespace = current_schema()::regnamespace
        AND c.relname LIKE 'icsv_%' AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
        AND r.rolname IN ('anon', 'authenticated')
        AND (has_table_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, DELETE'))
    ) AS exposed
  `);
  if (checks.demo) throw new ProductionConfigError("A base contém contas fictícias. Prepare uma base institucional separada.");
  if (checks.exposed) throw new ProductionConfigError("Os papéis anon/authenticated têm acesso às tabelas do ICSV. Use um esquema privado.");
}

try {
  configuration();
  await withDatabase(verifyDatabase);
  console.log("Configuração e banco verificados para iniciar o servidor de produção.");
} catch (error) {
  // Driver and URL errors can contain operational data. Show only application errors.
  console.error(error instanceof ProductionConfigError
    ? error.message : "Falha ao verificar a configuração ou a conexão PostgreSQL.");
  process.exitCode = 1;
}
