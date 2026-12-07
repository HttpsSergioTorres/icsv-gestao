import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { authenticate, captureEvidence, create, demoPassword, label, login, loginAs } from "./support";

const configuration = "/api/radio/configuracao";
const streamUrl = "https://stream.icsv.example/emissora-qa.wav";

type RadioSettings = {
  name: string;
  description: string;
  streamUrl: string;
  enabled: boolean;
  revision: number;
};

async function getSettings(request: APIRequestContext): Promise<RadioSettings> {
  const response = await request.get(configuration);
  await expect(response).toBeOK();
  return (await response.json()).settings;
}

function audioFixture() {
  const sampleRate = 8_000;
  const samples = sampleRate * 6;
  const dataLength = samples * 2;
  const wav = Buffer.alloc(44 + dataLength);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + dataLength, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataLength, 40);
  for (let sample = 0; sample < samples; sample++) {
    wav.writeInt16LE(Math.round(220 * Math.sin(2 * Math.PI * 440 * sample / sampleRate)), 44 + sample * 2);
  }
  return wav;
}

test("aplica permissões da rádio e valida a configuração antes de gravar", async ({ request, playwright, baseURL }) => {
  expect((await request.get("/api/radio")).status()).toBe(401);
  expect((await request.get(configuration)).status()).toBe(401);
  await login(request);
  const before = await getSettings(request);

  for (const invalidUrl of ["", "http://stream.icsv.example/emissora", "https://localhost/emissora"]) {
    const response = await request.put(configuration, {
      data: { ...before, streamUrl: invalidUrl, enabled: true },
    });
    expect(response.status()).toBe(400);
  }
  expect(await getSettings(request)).toEqual(before);

  const concurrent = await Promise.all([
    request.put(configuration, { data: before }),
    request.put(configuration, { data: before }),
  ]);
  expect(concurrent.map((response) => response.status()).sort()).toEqual([200, 409]);
  expect(await getSettings(request)).toEqual({ ...before, revision: before.revision + 1 });

  const congregation = await create(request, "congregacoes", { nome: label("Congregação de fora da sede") });
  const profile = await create(request, "perfis", {
    nome: label("Gestão de rádio de outra congregação"), escopo: "congregacao", permissoes: ["radio:manage"],
  });
  const email = `radio-fora-da-sede-${randomUUID()}@icsv.example`;
  await create(request, "usuarios", {
    nome: label("Operador fictício"), email, senha: demoPassword, congregacaoId: congregation.id, perfilId: profile.id,
  });
  const access = await request.get("/api/auth/access");
  await expect(access).toBeOK();
  const { congregation: headquarters } = await access.json();
  const combined = await create(request, "perfis", {
    nome: label("Moderação e rádio"), escopo: "congregacao", permissoes: ["communications:moderate", "radio:listen"],
  });
  const combinedEmail = `radio-moderacao-${randomUUID()}@icsv.example`;
  await create(request, "usuarios", {
    nome: label("Moderação fictícia"), email: combinedEmail, senha: demoPassword,
    congregacaoId: headquarters.id, acessos: [combined.id],
  });

  const other = await playwright.request.newContext({ baseURL });
  try {
    await loginAs(other, "comum@icsv.example", "Usuário comum");
    await expect(await other.get("/api/radio")).toBeOK();
    expect((await other.get(configuration)).status()).toBe(403);
    expect((await other.put(configuration, { data: before })).status()).toBe(403);

    await loginAs(other, email, String(profile.nome));
    expect((await other.get("/api/radio")).status()).toBe(403);
    expect((await other.get(configuration)).status()).toBe(403);
    expect((await other.put(configuration, { data: before })).status()).toBe(403);

    await authenticate(other, combinedEmail);
    const choices = await other.get("/api/auth/profile");
    await expect(choices).toBeOK();
    const { profiles } = await choices.json();
    expect(profiles).toHaveLength(1);
    const assignmentId = profiles[0].id;
    for (const selection of [{ assignmentId }, { assignmentId, moduleId: "comunicacao" }]) {
      const response = await other.post("/api/auth/profile", { data: selection });
      await expect(response).toBeOK();
      expect(await response.json()).toMatchObject({ destination: "/" });
    }
  } finally {
    await other.dispose();
  }
});

test("administração testa e publica a rádio e o membro recupera falha e pausa pelo celular", async ({
  page, browser, baseURL,
}) => {
  const admin = page.request;
  await login(admin);
  const before = await getSettings(admin);
  const listener = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });

  try {
    // Keep this scenario independent of the station state left by previous test runs.
    await expect(await admin.put(configuration, { data: { ...before, enabled: false, streamUrl: "" } })).toBeOK();
    await loginAs(listener.request, "comum@icsv.example", "Usuário comum");
    expect(await (await listener.request.get("/api/radio")).json()).toEqual({ station: null });
    const member = await listener.newPage();
    await member.goto("/selecionar-perfil");
    await member.getByRole("region", { name: "Usuário comum" }).getByRole("button", { name: "Rádio Web" }).click();
    await expect(member).toHaveURL(/\/radio$/);
    await expect(member.getByRole("heading", { name: "Rádio indisponível", exact: true })).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/radio");
    await page.getByRole("link", { name: "Configurar rádio", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Configuração da rádio", exact: true })).toBeVisible();
    const name = label("Rádio Web San Vale");
    const description = "Músicas e mensagens da igreja. Estação fictícia de validação.";
    await page.getByLabel("Nome da emissora").fill(name);
    await page.getByLabel("Descrição", { exact: true }).fill(description);
    await page.getByLabel("URL HTTPS da transmissão").fill(streamUrl);
    const enabled = page.getByRole("checkbox", { name: "Disponibilizar a rádio para os membros" });
    const save = page.getByRole("button", { name: "Salvar configurações" });
    const confirmation = page.getByText("Configurações da rádio salvas.", { exact: true });
    const preview = page.getByRole("region", { name: "Teste da transmissão" });
    const audio = audioFixture();
    let previewRequests = 0;
    await page.route(streamUrl, async (route) => {
      previewRequests++;
      await route.fulfill({ status: 200, contentType: "audio/wav", body: audio });
    });
    await expect(enabled).not.toBeChecked();
    await expect(preview).toHaveCount(0);
    await save.click();
    await expect(confirmation).toBeVisible();
    expect(await (await listener.request.get("/api/radio")).json()).toEqual({ station: null });
    await expect(preview).toBeVisible();
    expect(previewRequests).toBe(0);
    await preview.getByRole("button", { name: "Testar transmissão", exact: true }).click();
    const previewAudio = preview.locator("audio");
    await expect.poll(() => previewAudio.evaluate((element) => (element as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
    await expect(preview.getByText("Áudio do teste em reprodução.", { exact: true })).toBeVisible();
    await preview.getByRole("button", { name: "Pausar", exact: true }).click();
    await expect.poll(() => previewAudio.evaluate((element) => (element as HTMLAudioElement).paused)).toBe(true);
    expect(previewRequests).toBeGreaterThanOrEqual(1);

    await enabled.check();
    await save.click();
    await expect(confirmation).toBeVisible();
    expect(await (await listener.request.get("/api/radio")).json()).toEqual({
      station: { name, description, streamUrl, enabled: true },
    });
    await page.reload();
    await expect(page.getByLabel("Nome da emissora")).toHaveValue(name);
    await expect(enabled).toBeChecked();
    await captureEvidence(page, "radio-configuracao-desktop.png");

    let unavailable = true;
    let mediaRequests = 0;
    await member.route(streamUrl, async (route) => {
      mediaRequests++;
      if (unavailable) {
        await route.fulfill({ status: 503, body: "Emissora fictícia fora do ar" });
      } else {
        await route.fulfill({ status: 200, contentType: "audio/wav", body: audio });
      }
    });
    await member.reload();
    await expect(member.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(member.getByText(description, { exact: true })).toBeVisible();
    await expect(member.getByRole("link", { name: "Configurar rádio", exact: true })).toHaveCount(0);
    expect(mediaRequests).toBe(0);
    expect(await member.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await member.getByRole("button", { name: "Ouvir agora" }).click();
    await expect(member.getByText("Não foi possível ouvir a rádio. Confira sua conexão e tente novamente.", {
      exact: true,
    })).toBeVisible();

    unavailable = false;
    await member.getByRole("button", { name: "Tentar novamente" }).click();
    const player = member.locator("audio");
    await expect.poll(() => player.evaluate((element) => (element as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
    await expect(member.getByText("Ao vivo", { exact: true })).toBeVisible();
    await captureEvidence(member, "radio-player-mobile.png");
    await member.getByRole("button", { name: "Pausar", exact: true }).click();
    await expect.poll(() => player.evaluate((element) => (element as HTMLAudioElement).paused)).toBe(true);
    expect(mediaRequests).toBeGreaterThanOrEqual(2);

    await enabled.uncheck();
    await save.click();
    await expect(confirmation).toBeVisible();
    await member.bringToFront();
    await member.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(member.getByRole("heading", { name: "Rádio indisponível", exact: true })).toBeVisible();
    expect(await (await listener.request.get("/api/radio")).json()).toEqual({ station: null });
    await member.goto("/radio/configuracao");
    await expect(member.getByRole("heading", { name: "Acesso restrito" })).toBeVisible();
  } finally {
    await listener.close();
    const { revision } = await getSettings(admin);
    await expect(await admin.put(configuration, { data: { ...before, revision } })).toBeOK();
  }
});
