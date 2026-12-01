import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { financeSections } from "../../src/lib/domain/finance";
import { captureEvidence, create, demoPassword, label, login, loginAs } from "./support";

async function financeLogin(request: APIRequestContext, email: string, profileName: string) {
  await expect(await request.post("/api/auth/login", { data: { email, password: demoPassword } })).toBeOK();
  const response = await request.get("/api/auth/profile");
  await expect(response).toBeOK();
  const { profiles } = await response.json() as { profiles: { id: string; nome: string; congregacaoId: string }[] };
  const profile = profiles.find(({ nome }) => nome === profileName);
  if (!profile) throw new Error(`Perfil de demonstração indisponível: ${profileName}`);
  await expect(await request.post("/api/auth/profile", { data: { assignmentId: profile.id } })).toBeOK();
  return profile.congregacaoId;
}

test("perfil comum consulta só o relatório financeiro da sua congregação", async ({ page }) => {
  await financeLogin(page.request, "comum@icsv.example", "Usuário comum");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/financeiro/relatorios");
  await expect(page.getByRole("heading", { name: "Resultado mensal" })).toBeVisible();
  const published = page.getByRole("region", { name: "Relatórios publicados" }).getByRole("article").first();
  await expect(published).toBeVisible();
  const download = page.waitForEvent("download");
  await published.getByRole("button", { name: "Exportar CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^icsv-financeiro-.*\.csv$/);
  await captureEvidence(page, "07-transparencia-mobile.png");
  await page.getByRole("button", { name: "Abrir menu" }).click();
  const menu = page.getByRole("navigation", { name: "Navegação principal" });
  const section = menu.locator("section").filter({ has: page.getByRole("heading", { name: "Financeiro", exact: true }) });
  await expect(section.getByRole("link")).toHaveCount(1);
  await expect(section.getByRole("link", { name: "Relatórios" })).toHaveAttribute("href", "/financeiro/relatorios");

  const report = await page.request.get("/api/financeiro/relatorios");
  await expect(report).toBeOK();
  const result = await report.json();
  expect(result.secao).toBe("relatorios");
  expect(result.relatorio.totais.registros).toBeGreaterThan(0);
  expect(result).not.toHaveProperty("contas");
  expect(result).not.toHaveProperty("movimentos");
  expect(result).not.toHaveProperty("extratos");
  expect((await page.request.get("/api/financeiro/relatorios", {
    params: { congregacaoId: randomUUID() },
  })).status()).toBe(403);

  for (const { slug } of financeSections.filter(({ slug }) => slug !== "relatorios")) {
    expect((await page.request.get(`/api/financeiro/${slug}`)).status()).toBe(403);
  }
  expect((await page.request.get("/api/movimentacoes")).status()).toBe(403);
  expect((await page.request.post("/api/financeiro/extratos-e-saldos", {
    data: { nome: "Conta bloqueada", referencia: "BLOQUEADA", saldoInicial: 0 },
  })).status()).toBe(403);
  expect((await page.request.patch("/api/financeiro/prestacao-de-contas", {
    data: { movimentoId: randomUUID(), segmento: "campo", contaId: null },
  })).status()).toBe(403);
  await page.goto("/financeiro/painel");
  await expect(page.getByRole("heading", { name: "Acesso restrito" })).toBeVisible();
});

test("administrador financeiro vê as oito seções e concilia lançamentos no extrato", async ({ page }) => {
  const request = page.request;
  const congregacaoId = await financeLogin(request, "financeiro@icsv.example", "Financeiro");
  await page.goto("/selecionar-perfil");
  await page.getByRole("region", { name: "Usuário comum" }).getByRole("button", { name: "Área do Membro" }).click();
  await expect(page.getByRole("heading", { name: "Área do Membro" })).toBeVisible();
  await page.getByRole("link", { name: "Central de módulos" }).click();
  await page.getByRole("region", { name: "Financeiro", exact: true }).getByRole("button", { name: "Gestão financeira" }).click();
  await expect(page).toHaveURL(/\/financeiro\/painel$/);
  await expect(page.getByRole("heading", { name: "Resultado por segmento" })).toBeVisible();
  await captureEvidence(page, "04-financeiro-desktop.png");
  const menu = page.getByRole("navigation", { name: "Navegação principal" });
  const section = menu.locator("section").filter({ has: page.getByRole("heading", { name: "Financeiro", exact: true }) });
  await expect(section.getByRole("link")).toHaveCount(8);

  for (const { slug } of financeSections) {
    await expect(await request.get(`/api/financeiro/${slug}`)).toBeOK();
    await expect(section.locator(`a[href="/financeiro/${slug}"]`)).toHaveCount(1);
  }

  const conta = await request.post("/api/financeiro/extratos-e-saldos", {
    data: { nome: label("Conta simulada"), referencia: `FIC-${randomUUID().slice(0, 8)}`, saldoInicial: 50 },
  });
  expect(conta.status()).toBe(201);
  const { id: contaId } = await conta.json();
  const receita = await create(request, "categorias", { nome: label("Receita"), congregacaoId, tipo: "receita" });
  const despesa = await create(request, "categorias", { nome: label("Despesa"), congregacaoId, tipo: "despesa" });
  const entrada = await create(request, "movimentacoes", {
    congregacaoId, descricao: label("Crédito simulado"), categoriaId: receita.id, tipo: "receita", valor: 210.45, data: "2048-06-05",
  });
  const saida = await create(request, "movimentacoes", {
    congregacaoId, descricao: label("Débito simulado"), categoriaId: despesa.id, tipo: "despesa", valor: 40.19, data: "2048-06-06",
  });

  for (const { id: movimentoId } of [entrada, saida]) {
    await expect(await request.patch("/api/financeiro/prestacao-de-contas", {
      data: { movimentoId, segmento: "caeb", contaId },
    })).toBeOK();
  }
  const response = await request.get("/api/financeiro/extratos-e-saldos", { params: { de: "2048-06-06", ate: "2048-06-30" } });
  await expect(response).toBeOK();
  const { extratos } = await response.json() as { extratos: { id: string }[] };
  expect(extratos.find(({ id }) => id === contaId)).toMatchObject({
    saldoAnterior: 260.45,
    totais: { receitas: 0, despesas: 40.19, saldo: -40.19, registros: 1 },
    saldoFinal: 220.26,
    lancamentos: [{ id: saida.id, saldo: 220.26 }],
  });

  const caeb = await request.get("/api/financeiro/caeb");
  await expect(caeb).toBeOK();
  expect((await caeb.json()).movimentos).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: entrada.id, segmento: "caeb" }),
    expect.objectContaining({ id: saida.id, segmento: "caeb" }),
  ]));
});

test("separa elaboração, revisão e publicação e só entrega o relatório publicado ao membro", async ({
  page, request, playwright, baseURL, browser,
}) => {
  await login(request);
  const headquarters = "10000000-0000-4000-8000-000000000100";
  const { congregacaoId } = await loginAs(page.request, "financeiro@icsv.example", "Financeiro");
  expect(congregacaoId).toBe(headquarters);
  const draftYear = 2085 + parseInt(randomUUID().slice(0, 4), 16) % 75;
  const draftMonth = String(1 + parseInt(randomUUID().slice(0, 2), 16) % 12).padStart(2, "0");
  const de = `${draftYear}-${draftMonth}-01`;
  const ate = `${draftYear}-${draftMonth}-20`;
  const periodLabel = `Relatório de 01/${draftMonth}/${draftYear} a 20/${draftMonth}/${draftYear}`;
  const categoria = await create(page.request, "categorias", {
    nome: label("Categoria do relatório publicado"), congregacaoId, tipo: "receita",
  });
  const internalMemo = label("Descrição financeira restrita");
  await create(page.request, "movimentacoes", {
    congregacaoId, descricao: internalMemo, categoriaId: categoria.id, tipo: "receita", valor: 110.37, data: de,
  });

  const member = await playwright.request.newContext({ baseURL });
  const reviewer = await browser.newContext({ baseURL });
  const publisher = await browser.newContext({ baseURL });
  try {
    await loginAs(member, "comum@icsv.example", "Usuário comum");
    for (const [context, permission] of [[reviewer, "finance:review"], [publisher, "finance:publish"]] as const) {
      const role = label("Controle de publicação");
      const profile = await create(request, "perfis", { nome: role, escopo: "congregacao", permissoes: [permission] });
      const email = `financeiro-publicacao-${randomUUID()}@icsv.example`;
      await create(request, "usuarios", { nome: role, email, senha: demoPassword, congregacaoId, acessos: [profile.id] });
      await loginAs(context.request, email, role);
      expect((await context.request.get("/api/movimentacoes")).status()).toBe(403);
      expect((await context.request.get("/api/financeiro/extratos-e-saldos")).status()).toBe(403);
    }
    await page.goto("/financeiro/relatorios");
    await page.getByRole("button", { name: "Elaborar relatório" }).click();
    const editor = page.getByRole("dialog");
    await editor.getByLabel("Início do relatório").fill(de);
    await editor.getByLabel("Fim do relatório").fill(ate);
    const draftCreated = page.waitForResponse((response) =>
      response.url().endsWith("/api/financeiro/publicacoes") && response.request().method() === "POST");
    await editor.getByRole("button", { name: "Criar rascunho" }).click();
    const created = await draftCreated;
    expect(created.status()).toBe(201);
    const { id } = await created.json() as { id: string };
    const authorCard = page.getByRole("article", { name: periodLabel });
    await expect(authorCard).toContainText("Rascunho");

    const action = (client: APIRequestContext, acao: string) =>
      client.patch("/api/financeiro/publicacoes", { data: { id, acao } });
    const memberFeed = async () => {
      const response = await member.get("/api/financeiro/relatorios");
      await expect(response).toBeOK();
      return await response.json();
    };
    expect((await memberFeed()).publicacoes).not.toContainEqual(expect.objectContaining({ id }));
    expect((await action(member, "aprovar")).status()).toBe(403);
    expect((await action(page.request, "aprovar")).status()).toBe(403);
    expect((await action(reviewer.request, "aprovar")).status()).toBe(409);

    await authorCard.getByRole("button", { name: "Enviar para revisão" }).click();
    await expect(authorCard).toContainText("Em revisão");
    const reviewPage = await reviewer.newPage();
    await reviewPage.goto("/financeiro/relatorios");
    const reviewCard = reviewPage.getByRole("article", { name: periodLabel });
    await reviewCard.getByRole("button", { name: "Aprovar", exact: true }).click();
    await expect(reviewCard).toContainText("Aprovado");
    expect((await memberFeed()).publicacoes).not.toContainEqual(expect.objectContaining({ id }));
    expect((await action(reviewer.request, "publicar")).status()).toBe(403);

    const publishPage = await publisher.newPage();
    await publishPage.goto("/financeiro/relatorios");
    const publishCard = publishPage.getByRole("article", { name: periodLabel });
    await publishCard.getByRole("button", { name: "Publicar", exact: true }).click();
    await publishPage.getByRole("dialog", { name: "Confirmar publicação" })
      .getByRole("button", { name: "Publicar relatório", exact: true }).click();
    await expect(publishCard).toContainText("Publicado");

    const result = await memberFeed();
    expect(result.publicacoes).toContainEqual(expect.objectContaining({
      id, de, ate, situacao: "publicado", relatorio: expect.objectContaining({
        totais: expect.objectContaining({ receitas: 110.37 }),
      }),
    }));
    expect(JSON.stringify(result)).not.toContain(internalMemo);
  } finally {
    await member.dispose();
    await reviewer.close();
    await publisher.close();
  }
});
