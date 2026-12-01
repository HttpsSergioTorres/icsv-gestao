import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { captureEvidence, create, demoPassword, label, login, loginAs } from "./support";

async function readConecta(request: APIRequestContext) {
  const response = await request.get("/api/conecta");
  await expect(response).toBeOK();
  return await response.json();
}

test("membro em busca de trabalho compartilha só os campos que autoriza no Conecta", async ({
  page, request, playwright, baseURL,
}) => {
  const name = label("Nome profissional fictício");
  const privateContact = label("Contato privado");
  const managing = await playwright.request.newContext({ baseURL });
  try {
    expect((await request.get("/api/conecta")).status()).toBe(401);
    await loginAs(page.request, "comum@icsv.example", "Usuário comum");
    expect((await page.request.post("/api/conecta", { data: {
      acao: "perfil", detalhes: { curriculo: "link inválido" }, participa: true, listar: false, camposVisiveis: [],
    } })).status()).toBe(400);
    await loginAs(request, "voluntario@icsv.example", "Voluntário");
    await login(managing);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/conecta");
    await expect(page.getByRole("heading", { name: "Conecta ICSV", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Meu perfil profissional" }).click();

    await page.getByLabel("Nome profissional", { exact: true }).fill(name);
    await page.getByLabel("Profissão", { exact: true }).fill("Costureira");
    await page.getByRole("combobox", { name: "Situação profissional", exact: true }).selectOption({ label: "Desempregado" });
    await page.getByLabel("Contato profissional", { exact: true }).fill(privateContact);
    await page.getByRole("checkbox", { name: "Quero participar do Conecta ICSV" }).check();
    await page.getByRole("checkbox", { name: "Exibir meu perfil no diretório" }).check();
    await page.getByRole("checkbox", { name: "Exibir Nome profissional", exact: true }).check();
    await page.getByRole("checkbox", { name: "Exibir Profissão", exact: true }).check();
    await page.getByRole("checkbox", { name: "Exibir Situação profissional", exact: true }).uncheck();
    await page.getByRole("checkbox", { name: "Exibir Contato profissional", exact: true }).uncheck();
    const save = page.waitForResponse((response) =>
      response.url().endsWith("/api/conecta") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Salvar perfil profissional" }).click();
    expect((await save).status()).toBe(204);
    await expect(page.getByRole("button", { name: "Indicadores", exact: true })).toHaveCount(0);

    const own = await readConecta(page.request);
    expect(own.profile.details).toMatchObject({ nome: name, situacao: "desempregado", contato: privateContact });
    const colleague = await readConecta(request);
    const publicProfile = colleague.professionals.find(
      (profile: { details: { nome?: string } }) => profile.details.nome === name);
    expect(publicProfile?.details).toMatchObject({ nome: name, profissao: "Costureira" });
    expect(publicProfile?.details).not.toHaveProperty("situacao");
    expect(JSON.stringify(colleague)).not.toContain(privateContact);
    expect(colleague.metrics).toBeNull();

    const aggregates = await readConecta(managing);
    expect(aggregates.metrics.emBusca).toBeGreaterThan(0);
    expect(JSON.stringify(aggregates)).not.toContain(privateContact);
    await page.getByRole("button", { name: "Explorar", exact: true }).click();
    await captureEvidence(page, "03-conecta-mobile.png");
  } finally {
    await managing.dispose();
  }
});

test("autônomo divulga serviços e retira a divulgação quando deixa de participar", async ({ page, request }) => {
  const service = label("Reparos em instrumentos");
  const email = `autonomo-${randomUUID()}@icsv.example`;
  await login(request);
  await create(request, "usuarios", {
    nome: label("Autônoma fictícia"), email, senha: demoPassword,
    congregacaoId: "10000000-0000-4000-8000-000000000100",
    acessos: ["10000000-0000-4000-8000-000000000010"],
  });
  await loginAs(page.request, email, "Usuário comum");
  await loginAs(request, "comum@icsv.example", "Usuário comum");
  await page.goto("/conecta");
  await page.getByRole("button", { name: "Meu perfil profissional" }).click();
  await page.getByLabel("Serviços oferecidos", { exact: true }).fill(service);
  await page.getByRole("combobox", { name: "Situação profissional", exact: true }).selectOption("autonomo");
  const participation = page.getByRole("checkbox", { name: "Quero participar do Conecta ICSV" });
  await participation.check();
  await page.getByRole("checkbox", { name: "Exibir meu perfil no diretório" }).check();
  await page.getByRole("checkbox", { name: "Exibir Serviços oferecidos", exact: true }).check();
  await page.getByRole("button", { name: "Salvar perfil profissional" }).click();
  await expect(page.getByText("Perfil profissional salvo.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Explorar", exact: true }).click();
  await page.getByRole("searchbox", { name: "Buscar no Conecta" }).fill(service);
  await expect(page.getByRole("region", { name: "Diretório profissional" })).toContainText(service);
  expect(JSON.stringify((await readConecta(request)).professionals)).toContain(service);

  await page.getByRole("button", { name: "Meu perfil profissional" }).click();
  await participation.uncheck();
  await page.getByRole("button", { name: "Salvar perfil profissional" }).click();
  await expect.poll(async () => JSON.stringify((await readConecta(request)).professionals)).not.toContain(service);
});

test("empreendedor divulga empresa e oportunidade e recebe apenas o interesse consentido", async ({
  page, request, browser, baseURL,
}) => {
  const employer = page.request;
  await loginAs(employer, "voluntario@icsv.example", "Voluntário");
  await loginAs(request, "comum@icsv.example", "Usuário comum");
  await page.goto("/conecta");
  const company = label("Empresa de costura");
  const opportunity = label("Vaga de assistente");
  const contact = "contato-profissional@icsv.example";
  await page.getByRole("button", { name: "Minhas publicações" }).click();
  await page.getByRole("button", { name: "Nova empresa" }).click();
  await page.getByLabel("Nome da empresa").fill(company);
  await page.getByLabel("Segmento", { exact: true }).fill("Costura");
  await page.getByLabel("Produtos e serviços").fill("Pequenos reparos em roupas.");
  await page.getByLabel("Contato da empresa").fill("empresa-ficticia@icsv.example");
  await page.getByRole("button", { name: "Salvar empresa" }).click();
  await expect(page.getByText(company, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Nova oportunidade" }).click();
  await page.getByLabel("Título da oportunidade").fill(opportunity);
  await page.getByLabel("Tipo de oportunidade").selectOption("emprego");
  await page.getByLabel("Descrição da oportunidade").fill("Apoio no atendimento da empresa fictícia.");
  await page.getByLabel("Requisitos").fill("Disponibilidade pela manhã.");
  await page.getByLabel("Empresa vinculada").selectOption({ label: company });
  await page.getByRole("button", { name: "Salvar oportunidade" }).click();
  await expect(page.getByText(opportunity, { exact: true })).toBeVisible();

  const commonFeed = await readConecta(request);
  expect(commonFeed.opportunities).toContainEqual(expect.objectContaining({ title: opportunity, company }));
  const item = commonFeed.opportunities.find(({ title }: { title: string }) => title === opportunity);
  const interest = await request.post("/api/conecta", { data: {
    acao: "interesse", oportunidadeId: item.id, contato: contact, mensagem: "Interesse em participar da seleção.",
  } });
  expect(interest.status()).toBe(204);

  const employerView = await readConecta(employer);
  expect(employerView.myOpportunities).toContainEqual(expect.objectContaining({
    id: item.id, interests: [expect.objectContaining({ contact })],
  }));
  expect(JSON.stringify((await readConecta(request)).opportunities)).not.toContain(contact);
  const common = await browser.newContext({ baseURL });
  try {
    await loginAs(common.request, "comum@icsv.example", "Usuário comum");
    const commonPage = await common.newPage();
    await commonPage.goto("/conecta");
    await expect(commonPage.getByText(opportunity, { exact: true })).toBeVisible();
  } finally {
    await common.close();
  }
});
