import { expect, test } from "@playwright/test";

const profile = { id: "reviewer-child", name: "Exploradora de borradores", educationLevel: 2, xp: 0, stars: 0, voiceEnabled: false };
const route = {
  icon: "🧭", color: "mint",
  stops: [
    { name: "El bosque", icon: "🌳", story: "Seguimos las huellas de los dinosaurios.", startStep: 0 },
    { name: "La laguna", icon: "💧", story: "Descubrimos quién vive junto al agua.", startStep: 5 },
  ],
};
const activity = { id: "challenge", type: "multiple_choice", subject: "mathematics", prompt: "¿Cuántas huellas hay?", visual: ["👣", "👣"], options: ["2", "3"], hint: "Cuenta paso a paso." };
const draft = {
  id: "generated-draft", title: "Dinosaurios curiosos", description: "Una expedición para descubrir y aprender.",
  educationLevel: 2, subjects: ["mathematics", "science"], route,
  activities: [{ ...activity, answer: "2", explanation: "Solución exclusiva para revisión adulta." }],
};
const publishedAdventure = {
  id: draft.id, world: "mixed", title: draft.title, description: draft.description,
  educationLevel: draft.educationLevel, length: 20, route,
};
const hiddenAdventure = { ...publishedAdventure, id: "other-level", title: "Aventura de otro nivel", educationLevel: 3 };

test("la familia genera, revisa y publica un borrador con galería y sin servicios externos", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let parent = false;
  let pending: typeof draft[] = [];
  let published = false;
  let listRequests = 0;
  let generationRequests = 0;
  let polls = 0;
  let publishRequests = 0;
  let gameRequests = 0;
  let releaseGeneration!: () => void;
  const generationGate = new Promise<void>((resolve) => { releaseGeneration = resolve; });
  await page.route("**/api/**", async (request) => {
    const path = new URL(request.request().url()).pathname;
    const method = request.request().method();
    let body: unknown;
    if (path === "/api/session") body = { parent };
    else if (path === "/api/profiles") body = [profile];
    else if (path.endsWith("/progress")) body = [];
    else if (path === "/api/parent/unlock") {
      expect(request.request().postDataJSON()).toEqual({ pin: "123456" });
      parent = true; body = { ok: true };
    } else if (path === "/api/parent/lock") { parent = false; body = { ok: true }; }
    else if (path === "/api/parent/adventure-drafts" && method === "GET") { listRequests++; body = pending; }
    else if (path === "/api/parent/adventure-jobs" && method === "POST") {
      generationRequests++;
      expect(request.request().postDataJSON()).toEqual({ theme: "Dinosaurios", educationLevel: 2, subjects: ["mathematics", "science"], perSubject: 10 });
      if (generationRequests === 1) {
        await request.fulfill({ status: 503, json: { error: "Coco necesita un momento. Vuelve a intentarlo." } }); return;
      }
      await request.fulfill({ status: 202, json: { id: "job-1", status: "queued" } }); return;
    } else if (path === "/api/parent/adventure-jobs/job-1") {
      polls++;
      if (polls === 1) body = { id: "job-1", status: "running" };
      else { await generationGate; pending = [draft]; body = { id: "job-1", status: "succeeded", draftId: draft.id }; }
    } else if (path === `/api/parent/adventure-drafts/${draft.id}/publish`) {
      publishRequests++;
      expect(request.request().postDataJSON()).toEqual({ reviewed: true });
      if (publishRequests === 1) {
        await request.fulfill({ status: 503, json: { error: "No se pudo publicar. Inténtalo otra vez." } }); return;
      }
      published = true; pending = []; body = publishedAdventure;
    } else if (path === "/api/adventures") body = published ? [publishedAdventure, hiddenAdventure] : [];
    else if (path === "/api/worlds") body = [];
    else if (path === "/api/game-sessions") { gameRequests++; body = {}; }
    else { await request.fulfill({ status: 404, json: { error: "Ruta simulada no disponible" } }); return; }
    await request.fulfill({ json: body });
  });

  await page.goto("/familia");
  await expect(page.getByLabel("PIN parental")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Crear una aventura" })).toHaveCount(0);
  expect(listRequests).toBe(0);
  await page.getByLabel("PIN parental").fill("123456");
  await page.getByRole("button", { name: "Desbloquear", exact: true }).click();
  await expect(page.getByText("No hay borradores pendientes.")).toBeVisible();
  await page.getByText("Galería de iconos para imaginar tu aventura", { exact: true }).click();
  for (const category of ["Aventura", "Paisajes", "Investigación", "Juegos infantiles"]) {
    await expect(page.getByRole("heading", { name: category, exact: true })).toBeVisible();
  }
  await page.getByLabel("Categoría de iconos").selectOption({ label: "Investigación" });
  await expect(page.getByRole("region", { name: "Investigación", exact: true }).getByRole("listitem").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Paisajes", exact: true })).toHaveCount(0);
  await page.getByLabel("Tema de la aventura").fill("Dinosaurios");
  await page.getByLabel("Nivel de la aventura").selectOption("2");
  await page.getByLabel("Retos por materia").selectOption("10");
  await page.getByRole("checkbox", { name: "Lectura", exact: true }).uncheck();
  await page.getByRole("checkbox", { name: "Inglés", exact: true }).uncheck();
  const initialListRequests = listRequests;
  await page.getByRole("button", { name: "Generar aventura", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Coco necesita un momento. Vuelve a intentarlo.");
  await page.getByRole("button", { name: "Generar aventura", exact: true }).click();
  await expect.poll(() => generationRequests).toBe(2);
  await expect(page.getByRole("button", { name: "Generando aventura…" })).toBeDisabled();
  await expect(page.getByLabel("Tema de la aventura")).toBeDisabled();
  await expect(page.getByRole("status").filter({ hasText: /está en cola/ })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /está preparando tu aventura/ })).toBeVisible({ timeout: 8000 });
  releaseGeneration();
  const preview = page.getByRole("article", { name: `Borrador: ${draft.title}` });
  await expect(preview).toBeVisible({ timeout: 8000 });
  expect(polls).toBe(2);
  expect(listRequests).toBe(initialListRequests + 1);
  await preview.getByText("Revisar narrativa, paradas, retos y soluciones", { exact: true }).click();
  await expect(preview.getByText(route.stops[0].story)).toBeVisible();
  await expect(preview.getByRole("heading", { name: activity.prompt })).toBeVisible();
  await expect(preview.getByText(draft.activities[0].explanation, { exact: false })).toBeVisible();
  await expect(preview.getByText("Solución:", { exact: true })).toBeVisible();
  await expect(preview.getByRole("button", { name: "Publicar aventura" })).toBeDisabled();
  await preview.getByRole("checkbox", { name: "He revisado la narrativa, los retos y las soluciones." }).check();
  await preview.getByRole("button", { name: "Publicar aventura" }).click();
  await expect(page.getByRole("alert")).toHaveText("No se pudo publicar. Inténtalo otra vez.");
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Publicar aventura" }).click();
  await expect(page.getByRole("status").filter({ hasText: /publicada para perfiles de nivel 2/ })).toBeVisible();
  await expect(preview).toHaveCount(0);
  await page.getByRole("button", { name: "Bloquear panel" }).click();
  await expect(page.getByLabel("PIN parental")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Crear una aventura" })).toHaveCount(0);
  await page.getByRole("link", { name: "← Volver", exact: true }).click();
  await page.getByRole("button", { name: /Exploradora de borradores/ }).click();
  await expect(page.getByRole("link", { name: /Dinosaurios curiosos/ }).first()).toBeVisible();
  await expect(page.getByText(hiddenAdventure.title)).toHaveCount(0);
  await expect(page.getByText(draft.activities[0].explanation)).toHaveCount(0);
  await page.goto("/aventura/other-level");
  await expect(page.getByRole("alert")).toHaveText("Esta aventura no está disponible para tu nivel educativo.");
  expect(gameRequests).toBe(0);
});

test("una generación fallida permite reintentar y la sesión caducada vuelve a pedir el PIN", async ({ page }) => {
  let jobs = 0;
  let expired = false;
  let parent = true;
  await page.route("**/api/**", async (request) => {
    const path = new URL(request.request().url()).pathname;
    if (path === "/api/session") await request.fulfill({ json: { parent } });
    else if (path === "/api/parent/unlock") { parent = true; await request.fulfill({ json: { ok: true } }); }
    else if (path === "/api/profiles") await request.fulfill({ json: [profile] });
    else if (path.endsWith("/progress")) await request.fulfill({ json: [] });
    else if (path === "/api/parent/adventure-drafts") await request.fulfill({ json: [draft] });
    else if (path === "/api/parent/adventure-jobs") {
      jobs++;
      await request.fulfill({ status: 202, json: { id: `job-${jobs}`, status: "queued" } });
    } else if (path === "/api/parent/adventure-jobs/job-1") {
      await request.fulfill({ json: { id: "job-1", status: "failed", error: "No pudimos crear esta aventura." } });
    } else if (path === "/api/parent/adventure-jobs/job-2") {
      if (!expired) { expired = true; parent = false; await request.fulfill({ status: 403, json: { error: "Sesión caducada" } }); }
      else await request.fulfill({ json: { id: "job-2", status: "succeeded", draftId: draft.id } });
    } else await request.fulfill({ status: 404, json: {} });
  });
  await page.goto("/familia");
  await page.getByLabel("Tema de la aventura").fill("Dinosaurios");
  await page.getByRole("button", { name: "Generar aventura", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("No pudimos crear esta aventura.", { timeout: 8000 });
  await expect(page.getByRole("article", { name: `Borrador: ${draft.title}` })).toBeVisible();
  await page.getByRole("button", { name: "Generar aventura", exact: true }).click();
  await expect(page.getByLabel("PIN parental")).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole("alert")).toHaveText(/sesión parental ha caducado/i);
  await expect(page.getByRole("article", { name: `Borrador: ${draft.title}` })).toHaveCount(0);
  await page.reload();
  await page.getByLabel("PIN parental").fill("123456");
  await page.getByRole("button", { name: "Desbloquear", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /Borrador generado/ })).toBeVisible({ timeout: 8000 });
  expect(jobs).toBe(2);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("coco-parent-adventure-job"))).toBeNull();
});

test("al salir del panel se detiene el polling de la generación", async ({ page }) => {
  let polls = 0;
  await page.route("**/api/**", async (request) => {
    const path = new URL(request.request().url()).pathname;
    if (path === "/api/session") await request.fulfill({ json: { parent: true } });
    else if (path === "/api/profiles") await request.fulfill({ json: [profile] });
    else if (path.endsWith("/progress")) await request.fulfill({ json: [] });
    else if (path === "/api/parent/adventure-drafts") await request.fulfill({ json: [] });
    else if (path === "/api/parent/adventure-jobs") await request.fulfill({ status: 202, json: { id: "job-1", status: "queued" } });
    else if (path === "/api/parent/adventure-jobs/job-1") { polls++; await request.fulfill({ json: { id: "job-1", status: "running" } }); }
    else await request.fulfill({ status: 404, json: {} });
  });
  await page.goto("/familia");
  await page.getByLabel("Tema de la aventura").fill("Dinosaurios");
  await page.getByRole("button", { name: "Generar aventura", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /está preparando tu aventura/ })).toBeVisible({ timeout: 8000 });
  expect(polls).toBe(1);
  await page.getByRole("link", { name: "← Volver", exact: true }).click();
  await page.waitForTimeout(3500);
  expect(polls).toBe(1);
  await page.goto("/familia");
  await expect(page.getByRole("status").filter({ hasText: /está preparando tu aventura/ })).toBeVisible({ timeout: 8000 });
  expect(polls).toBe(2);
});

test("una ruta publicada usa startStep para el mapa y el aviso de nueva parada", async ({ page }) => {
  await page.addInitScript((id) => sessionStorage.setItem("coco-profile", id), profile.id);
  await page.route("**/api/**", async (request) => {
    const path = new URL(request.request().url()).pathname;
    if (path === "/api/profiles") await request.fulfill({ json: [profile] });
    else if (path === "/api/adventures") await request.fulfill({ json: [publishedAdventure] });
    else if (path === "/api/game-sessions") await request.fulfill({ json: { id: "session", step: 4, total: 20, activity } });
    else if (path === "/api/game-sessions/session/attempts") await request.fulfill({ json: { correct: true, message: "¡Bien!", hint: null, earned: 10, completed: false, step: 5, total: 20, activity: { ...activity, id: "next-challenge" } } });
    else await request.fulfill({ status: 404, json: {} });
  });
  await page.goto(`/aventura/${draft.id}`);
  await expect(page.getByText("Parada 1 de 2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "2", exact: true }).click();
  await expect(page.getByText(/Has llegado a una nueva parada/)).toBeVisible();
  await page.getByRole("button", { name: "Continuar →" }).click();
  await expect(page.getByText("Parada 2 de 2", { exact: true })).toBeVisible();
  await expect(page.getByText(route.stops[1].story)).toBeVisible();
});

test("una ruta larga muestra la parada final del reto 41", async ({ page }) => {
  const stops = Array.from({ length: 11 }, (_, index) => ({ name: `Parada ${index + 1}`, icon: "🌳", story: `Historia de la parada ${index + 1}`, startStep: index * 4 }));
  const longAdventure = { ...publishedAdventure, length: 41, route: { ...route, stops } };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((id) => sessionStorage.setItem("coco-profile", id), profile.id);
  await page.route("**/api/**", async (request) => {
    const path = new URL(request.request().url()).pathname;
    if (path === "/api/profiles") await request.fulfill({ json: [profile] });
    else if (path === "/api/adventures") await request.fulfill({ json: [longAdventure] });
    else if (path === "/api/game-sessions") await request.fulfill({ json: { id: "session", step: 39, total: 41, activity } });
    else if (path === "/api/game-sessions/session/attempts") await request.fulfill({ json: { correct: true, message: "¡Bien!", hint: null, earned: 10, completed: false, step: 40, total: 41, activity: { ...activity, id: "last-challenge" } } });
    else await request.fulfill({ status: 404, json: {} });
  });
  await page.goto(`/aventura/${draft.id}`);
  const map = page.getByRole("region", { name: `Camino de ${draft.title}` });
  await expect(map.getByRole("listitem")).toHaveCount(11);
  await expect(map.getByText("Parada 10 de 11", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "2", exact: true }).click();
  await expect(page.getByText(/Has llegado a una nueva parada/)).toBeVisible();
  await page.getByRole("button", { name: "Continuar →" }).click();
  await expect(map.getByText("Parada 11 de 11", { exact: true })).toBeVisible();
  await expect(map.getByText("Historia de la parada 11", { exact: true })).toBeVisible();
  await expect(page.getByText("41 / 41", { exact: true })).toBeVisible();
  await expect(map.locator('[aria-current="step"]')).toHaveText(/Parada 11/);
});
