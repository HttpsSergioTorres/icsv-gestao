import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { authenticate, create, demoPassword, label, login, selectAssignment } from "./support";

const hq = "10000000-0000-4000-8000-000000000100";

test("um módulo não autorizado não pode ser selecionado pela API", async ({ request }) => {
  await authenticate(request, "comum@icsv.example");
  const role = await selectAssignment(request, "Usuário comum");
  const { profiles } = await (await request.get("/api/auth/profile")).json();
  const current = profiles.find(({ selected }: { selected: boolean }) => selected);
  expect(current.id).toBeTruthy();
  expect(current.modules.map(({ id }: { id: string }) => id)).not.toContain("financeiro");
  expect((await request.post("/api/auth/profile", {
    data: { assignmentId: current.id, moduleId: "financeiro" },
  })).status()).toBe(403);
  expect((await (await request.get("/api/auth/session")).json()).user.id).toBe(role.id);
});

test("alterar um perfil secundário invalida sessão e código de recuperação emitido", async ({ request, playwright, baseURL }) => {
  await login(request);
  const secondary = await create(request, "perfis", { nome: label("Acesso secundário"), escopo: "congregacao", permissoes: [] });
  const primary = await create(request, "perfis", { nome: label("Acesso primário"), escopo: "congregacao", permissoes: [] });
  const email = `perfil-secundario-${randomUUID()}@icsv.example`;
  await create(request, "usuarios", { nome: label("Conta"), email, senha: demoPassword, congregacaoId: hq, acessos: [primary.id, secondary.id] });
  const target = await playwright.request.newContext({ baseURL });
  try {
    await authenticate(target, email);
    await selectAssignment(target, String(primary.nome));
    const recovery = await request.post("/api/auth/recovery", { data: { email } });
    await expect(recovery).toBeOK();
    const { token } = await recovery.json();
    await expect(await request.patch(`/api/perfis/${secondary.id}`, {
      data: { permissoes: ["eventos:read"] },
    })).toBeOK();
    expect((await (await target.get("/api/auth/session")).json()).user).toBeNull();
    const reset = await target.post("/api/auth/reset", { data: { token, password: "Outro-acesso-ficticio-123!" } });
    expect(reset.status()).toBe(400);
  } finally {
    await target.dispose();
  }
});
