import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, type APIRequestContext, type Page } from "@playwright/test";

// Contas fictícias criadas pelo seed de desenvolvimento.
export const adminEmail = "admin@icsv.example";
export const secretaryEmail = "secretaria@icsv.example";
export const demoPassword = "ICSV-demo-2026!";

export function label(prefix: string) {
  return `${prefix} QA ${randomUUID().slice(0, 8)}`;
}

type SessionUser = {
  id: string;
  email: string;
  congregacaoId: string | null;
};

export async function login(request: APIRequestContext, email = adminEmail, password = demoPassword) {
  await authenticate(request, email, password);
  return selectAssignment(request);
}

export async function authenticate(request: APIRequestContext, email: string, password = demoPassword) {
  const response = await request.post("/api/auth/login", {
    data: { email, password },
  });
  await expect(response).toBeOK();
}

export async function selectAssignment(request: APIRequestContext, profileName?: string) {
  const choices = await request.get("/api/auth/profile");
  await expect(choices).toBeOK();
  const { profiles } = await choices.json() as {
    profiles: { id: string; nome: string; congregacaoId: string | null }[];
  };
  if (!profileName) expect(profiles).toHaveLength(1);
  const assignment = profileName ? profiles.find(({ nome }) => nome === profileName) : profiles[0];
  if (!assignment) throw new Error(`Perfil de teste não disponível: ${profileName}`);
  const selected = await request.post("/api/auth/profile", { data: { assignmentId: assignment.id } });
  await expect(selected).toBeOK();
  return (await selected.json()).user as SessionUser;
}

export async function loginAs(request: APIRequestContext, email: string, role: string) {
  await authenticate(request, email);
  return selectAssignment(request, role);
}

export async function captureEvidence(page: Page, fileName: string) {
  const directory = process.env.ICSV_QA_EVIDENCE_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: join(directory, fileName), fullPage: true, animations: "disabled" });
}

type Item = Record<string, unknown> & { id: string };

export async function list(request: APIRequestContext, resource: string) {
  const response = await request.get(`/api/${resource}`);
  await expect(response).toBeOK();
  return (await response.json()).items as Item[];
}

export async function create(request: APIRequestContext, resource: string, data: Record<string, unknown>) {
  const response = await request.post(`/api/${resource}`, { data });
  await expect(response).toBeOK();
  return (await response.json()).item as Item;
}
