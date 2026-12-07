import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { captureEvidence, create, demoPassword, label, login, loginAs } from "./support";

const headquartersId = "10000000-0000-4000-8000-000000000100";

test("membro entra pela central no celular e consulta cultos, avisos e seu próprio contato", async ({ page }) => {
  const email = `contato-qa-${randomUUID().slice(0, 8)}@icsv.example`;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByLabel("E-mail", { exact: true }).fill("comum@icsv.example");
  await page.getByLabel("Senha", { exact: true }).fill(demoPassword);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Central de módulos" })).toBeVisible();

  const profile = page.getByRole("region", { name: "Usuário comum" });
  await expect(profile.getByRole("button", { name: "Área do Membro" })).toBeVisible();
  await expect(profile.getByRole("button", { name: "Conecta ICSV" })).toBeVisible();
  await expect(profile.getByRole("button", { name: "Transparência financeira" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Gestão administrativa", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Gestão financeira", exact: true })).toHaveCount(0);
  await captureEvidence(page, "01-central-mobile.png");

  await profile.getByRole("button", { name: "Área do Membro" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/membro$/);
  await expect(page.getByRole("heading", { name: "Área do Membro", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Próximo culto", exact: true })).toBeVisible();
  await expect(page.getByText("Culto da família", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Próximo culto" })).toContainText("Unidos em oração");
  await expect(page.getByRole("heading", { name: "Programação da igreja" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cultos anteriores" })).toBeVisible();
  await expect(page.getByText("Culto de gratidão", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mural de lembretes e avisos" })).toBeVisible();
  const shortcuts = page.getByRole("navigation", { name: "Acessos da Área do Membro" });
  await expect(shortcuts.getByRole("link", { name: "Rádio Web" })).toHaveAttribute("href", "/radio");
  await shortcuts.getByRole("link", { name: "Avisos" }).click();
  await expect(page).toHaveURL(/#mural-avisos$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  await captureEvidence(page, "02-membro-mobile.png");

  const phone = page.getByLabel("Telefone", { exact: true });
  const contact = page.getByLabel("E-mail de contato", { exact: true });
  await phone.fill("(85) 90000-0001");
  await contact.fill(email);
  const saving = page.waitForResponse((response) =>
    response.url().endsWith("/api/membro/contato") && response.request().method() === "PATCH");
  await page.getByRole("button", { name: "Salvar contato" }).click();
  expect((await saving).ok()).toBeTruthy();
  await page.reload();
  await expect(phone).toHaveValue("(85) 90000-0001");
  await expect(contact).toHaveValue(email);

  const session = await page.request.get("/api/auth/session");
  await expect(session).toBeOK();
  expect((await session.json()).user.email).toBe("comum@icsv.example");
  expect((await page.request.patch("/api/membro/contato", {
    data: { phone: "(85) 90000-0002", email, id: randomUUID() },
  })).status()).toBe(400);
  expect((await page.request.get("/api/pessoas")).status()).toBe(403);
  expect((await page.request.get("/api/membro/cultos")).status()).toBe(403);

  await page.setViewportSize({ width: 640, height: 900 });
  await page.addStyleTag({ content: "html { zoom: 2; }" });
  await phone.focus();
  await page.keyboard.press("Tab");
  await expect(contact).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Salvar contato" })).toBeFocused();
  const widths = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(widths.content).toBeLessThanOrEqual(widths.viewport);
});

test("administração publica histórico pela interface sem divulgar fotografia não autorizada", async ({
  page, playwright, baseURL,
}) => {
  await login(page.request);
  const internalTitle = label("Culto interno");
  const title = label("Mensagem publicada");
  const theme = label("Cuidado com o próximo");
  const privatePhoto = "https://example.org/fotografia-sem-autorizacao.jpg";
  const day = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  const event = await create(page.request, "eventos", {
    congregacaoId: headquartersId, titulo: internalTitle, tipo: "culto",
    inicio: `${day}T19:00:00-03:00`, fim: `${day}T21:00:00-03:00`,
  });
  const member = await playwright.request.newContext({ baseURL });
  try {
    await loginAs(member, "comum@icsv.example", "Usuário comum");
    const memberHome = async () => {
      const response = await member.get("/api/membro");
      await expect(response).toBeOK();
      return await response.json();
    };

    expect(JSON.stringify(await memberHome())).not.toContain(internalTitle);
    await page.goto("/membro/cultos");
    await expect(page.getByRole("heading", { name: "Publicações da programação" })).toBeVisible();
    await page.getByRole("button", { name: new RegExp(internalTitle) }).click();
    const editor = page.getByRole("dialog");
    await editor.getByLabel("Título", { exact: true }).fill(title);
    await editor.getByLabel("Tema", { exact: true }).fill(theme);
    await editor.getByLabel("Pregador ou responsável").fill("Pregador fictício");
    await editor.getByLabel("Referências bíblicas").fill("Lucas 10:25–37");
    await editor.getByLabel("Resumo da mensagem").fill("Relato fictício sobre cuidar do próximo.");
    await editor.getByLabel("Endereço da fotografia").fill(privatePhoto);
    await page.getByRole("button", { name: "Salvar como rascunho" }).click();
    await expect(editor).toBeHidden();
    expect(JSON.stringify(await memberHome())).not.toContain(title);

    await page.getByRole("button", { name: new RegExp(title) }).click();
    await page.getByRole("button", { name: "Publicar para membros" }).click();
    await expect(editor).toBeHidden();
    const data = await memberHome();
    expect(data.history).toContainEqual(expect.objectContaining({
      id: expect.stringContaining(String(event.id)),
      title, theme, preacher: "Pregador fictício", bibleReferences: "Lucas 10:25–37", photoUrl: null,
    }));
    expect(JSON.stringify(data)).not.toContain(privatePhoto);
  } finally {
    await member.dispose();
  }
});

test("liderança consulta pelo painel somente os indicadores autorizados na sua congregação", async ({ page, request }) => {
  const email = `lideranca-${randomUUID()}@icsv.example`;
  await login(request);
  const other = await create(request, "congregacoes", { nome: label("Congregação de outro escopo") });
  await create(request, "usuarios", {
    nome: label("Liderança fictícia"), email, senha: demoPassword, congregacaoId: headquartersId,
    acessos: ["10000000-0000-4000-8000-000000000004"],
  });
  await loginAs(page.request, email, "Pastor ou liderança");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Indicadores" })).toBeVisible();
  await page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: "Relatórios", exact: true })
    .and(page.locator('a[href="/relatorios"]')).click();
  await expect(page.getByRole("heading", { name: "Resultados por congregação" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "ICSV San Vale" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: String(other.nome) })).toHaveCount(0);
  const outside = await page.request.get("/api/reports", { params: { congregacaoId: other.id } });
  await expect(outside).toBeOK();
  expect(await outside.json()).toMatchObject({
    byCongregation: [], byMinistry: [], upcomingEvents: [], summary: { congregacoes: 0, membros: 0, despesas: null },
  });
  expect((await page.request.get("/api/financeiro/extratos-e-saldos")).status()).toBe(403);
});
