import { expect, test } from "@playwright/test";
import { captureEvidence, loginAs } from "./support";

test("professor acompanha somente a turma atribuída e responsável vê a participação vinculada", async ({
  page, playwright, baseURL,
}) => {
  const guardian = await playwright.request.newContext({ baseURL });
  const external = await playwright.request.newContext({ baseURL });
  try {
    await loginAs(page.request, "professor@icsv.example", "Professor Kids");
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/kids/turmas");
    const assigned = page.getByRole("region", { name: "Turma Sementes" });
    await expect(assigned).toBeVisible();
    await expect(page.getByRole("heading", { name: "Turma Esperança" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Criar turma" })).toHaveCount(0);

    const data = await page.request.get("/api/kids/turmas");
    await expect(data).toBeOK();
    const { turmas } = await data.json();
    expect(turmas).toHaveLength(1);
    expect(turmas[0].criancas).toHaveLength(1);

    const outsiderActivity = "10000000-0000-4000-8000-000000001153";
    const outsiderChild = "10000000-0000-4000-8000-000000001141";
    expect((await page.request.post("/api/kids/turmas", { data: {
      acao: "registrarPresenca", atividadeId: outsiderActivity, criancaId: outsiderChild, presenca: "ausente",
    } })).status()).toBe(404);
    expect((await page.request.get("/api/pessoas")).status()).toBe(403);
    await assigned.getByRole("button", { name: /Marcar ausência de Lia/ }).click();
    await expect(page.getByRole("status")).toContainText("Participação registrada.");
    await page.reload();
    await expect(assigned.getByRole("button", { name: /Marcar ausência de Lia/ })).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
    await captureEvidence(page, "06-kids-turmas-tablet.png");
    await page.getByRole("main").getByRole("link", { name: "Central de módulos" }).click();
    await expect(page.getByRole("heading", { name: "Central de módulos" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Professor Kids" })).toContainText("Em uso");

    await loginAs(guardian, "comum@icsv.example", "Usuário comum");
    const linked = await guardian.get("/api/kids/vinculos");
    await expect(linked).toBeOK();
    const own = JSON.stringify(await linked.json());
    expect(own).toContain("Encontro das Sementes");
    expect(own).toContain("ausente");
    expect(own).not.toContain("Encontro da Esperança");
    expect((await guardian.get("/api/kids/turmas")).status()).toBe(403);

    await loginAs(external, "responsavel@icsv.example", "Responsável Kids");
    const other = await external.get("/api/kids/vinculos");
    await expect(other).toBeOK();
    expect(JSON.stringify(await other.json())).not.toContain("Encontro das Sementes");
  } finally {
    await guardian.dispose();
    await external.dispose();
  }
});
