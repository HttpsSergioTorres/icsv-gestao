import { expect, test, type APIRequestContext } from "@playwright/test";
import { captureEvidence, demoPassword, login } from "./support";

async function authenticate(request: APIRequestContext, email: string) {
  await expect(await request.post("/api/auth/login", { data: { email, password: demoPassword } })).toBeOK();
}

async function activeRole(request: APIRequestContext) {
  const response = await request.get("/api/auth/session");
  await expect(response).toBeOK();
  const { user } = await response.json() as { user: { role: string } | null };
  return user?.role;
}

test("preserva o início do perfil interno no portal de vínculos e em rotas Kids restritas", async ({ page }) => {
  await page.goto("/responsavel");
  await expect(page.getByRole("heading", { name: "Acesso restrito" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Entrar", exact: true })).toHaveAttribute("href", "/login");

  await page.goto("/kids");
  await expect(page).toHaveURL(/\/login$/);

  await authenticate(page.request, "comum@icsv.example");
  await page.goto("/responsavel");
  await expect(page.getByRole("link", { name: "Escolher perfil" })).toHaveAttribute("href", "/selecionar-perfil");
  await page.goto("/kids");
  await expect(page).toHaveURL(/\/selecionar-perfil$/);
  expect((await page.request.get("/api/kids/vinculos")).status()).toBe(401);

  await page.getByRole("button", { name: /Usuário comum/ }).click();
  await expect(page).toHaveURL(/\/membro$/);
  await page.getByRole("link", { name: "Meus vínculos Kids" }).click();
  await expect(page).toHaveURL(/\/responsavel$/);
  await expect(page.getByRole("heading", { name: "Vínculos Kids", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Voltar ao início" }).click();
  await expect(page).toHaveURL(/\/membro$/);
  expect(await activeRole(page.request)).toBe("Usuário comum");

  for (const route of ["/kids", "/kids/vinculos"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: "Acesso restrito" })).toBeVisible();
    await page.getByRole("link", { name: "Voltar ao início" }).click();
    await expect(page).toHaveURL(/\/membro$/);
    expect(await activeRole(page.request)).toBe("Usuário comum");
  }
  expect((await page.request.get("/api/kids/administracao")).status()).toBe(403);

  await page.goto("/responsavel");
  await page.getByRole("link", { name: "Trocar perfil" }).click();
  await page.getByRole("button", { name: /Tutorial do Sistema/ }).click();
  await expect(page).toHaveURL(/\/tutorial$/);
  await page.goto("/responsavel");
  await page.getByRole("link", { name: "Voltar ao início" }).click();
  await expect(page).toHaveURL(/\/tutorial$/);
  expect(await activeRole(page.request)).toBe("Tutorial do Sistema");
});

test("trocar entre Responsável externo e Kids exige escolha explícita e senha para sair do Kids", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await authenticate(page.request, "responsavel@icsv.example");
  await page.goto("/selecionar-perfil");
  await page.getByRole("button", { name: /Responsável Kids/ }).click();
  await expect(page).toHaveURL(/\/responsavel$/);
  await expect(page.getByRole("link", { name: "Voltar ao início" })).toHaveCount(0);
  expect(await activeRole(page.request)).toBe("Responsável Kids");
  expect((await page.request.get("/api/pessoas")).status()).toBe(403);

  await page.getByRole("link", { name: "Selecionar Kids" }).click();
  await expect(page).toHaveURL(/\/selecionar-perfil$/);
  expect(await activeRole(page.request)).toBe("Responsável Kids");
  await page.getByRole("button", { name: /^Kids / }).click();
  await expect(page).toHaveURL(/\/kids$/);
  await expect(page.getByRole("heading", { name: "Espaço Kids", exact: true })).toBeVisible();
  expect((await page.request.get("/api/kids/vinculos")).status()).toBe(403);

  await page.goto("/responsavel");
  await expect(page.getByRole("heading", { name: "Acesso restrito" })).toBeVisible();
  await page.getByRole("link", { name: "Voltar ao início" }).click();
  await expect(page).toHaveURL(/\/kids$/);
  expect(await activeRole(page.request)).toBe("Kids");

  const locked = await page.request.get("/api/auth/profile");
  await expect(locked).toBeOK();
  const { kidsLocked, profiles } = await locked.json() as {
    kidsLocked: boolean;
    profiles: { id: string; nome: string }[];
  };
  expect(kidsLocked).toBe(true);
  const guardian = profiles.find(({ nome }) => nome === "Responsável Kids");
  expect(guardian).toBeDefined();
  const denied = await page.request.post("/api/auth/profile", { data: { assignmentId: guardian?.id } });
  expect(denied.status()).toBe(403);
  expect(await activeRole(page.request)).toBe("Kids");

  await page.getByRole("main").getByRole("link", { name: "Trocar perfil" }).click();
  await page.getByLabel(/Senha do responsável/i).fill("Senha-incorreta-do-responsavel!");
  await page.getByRole("button", { name: /Responsável Kids/ }).click();
  await expect(page.getByText("A senha do responsável está incorreta.", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/selecionar-perfil$/);
  expect(await activeRole(page.request)).toBe("Kids");
  await page.getByLabel(/Senha do responsável/i).fill(demoPassword);
  await page.getByRole("button", { name: /Responsável Kids/ }).click();
  await expect(page).toHaveURL(/\/responsavel$/);
  expect(await activeRole(page.request)).toBe("Responsável Kids");
  await expect(page.getByRole("heading", { name: "Vínculos Kids" })).toBeVisible();
  await captureEvidence(page, "05-kids-responsavel-mobile.png");
});

test("administração de vínculos volta ao início sem trocar o perfil administrativo", async ({ page }) => {
  await login(page.request);
  await page.goto("/kids/vinculos");
  await expect(page.getByRole("heading", { name: "Vínculos Kids", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Voltar ao início" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await activeRole(page.request)).toBe("Administrador geral do campo");
});
