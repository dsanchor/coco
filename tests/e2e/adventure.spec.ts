import { expect, test } from "@playwright/test";

test("una familia crea un perfil y completa una aventura", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /vamos a jugar/i }).click();
  await page.getByRole("link", { name: /crear perfil/i }).click();
  await page.getByLabel("PIN parental").fill("123456");
  await page.getByRole("button", { name: "Desbloquear" }).click();
  await page.getByLabel("Nuevo perfil").fill("Exploradora");
  await page.getByLabel("Nivel educativo", { exact: true }).selectOption("1");
  await page.getByRole("button", { name: "Añadir" }).click();
  await page.getByRole("link", { name: "← Volver" }).click();
  await page.getByRole("button", { name: /Exploradora/ }).click();
  await page.getByRole("link", { name: /paseo cortito.*bosque misterioso/i }).click();
  await expect(page.getByRole("link", { name: "Cambiar jugador" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Volver a los mundos/ })).toBeVisible();
  await page.getByRole("button", { name: "4", exact: true }).click();
  await expect(page.getByText("¡Buen intento! 💜")).toBeVisible();
  await page.getByRole("button", { name: "Intentarlo otra vez" }).click();
  await page.getByRole("button", { name: "5", exact: true }).click();
  await page.getByRole("button", { name: /Continuar/ }).click();
  await page.getByRole("button", { name: "Junto al árbol" }).click();
  await page.getByRole("button", { name: /Continuar/ }).click();
  await page.getByRole("button", { name: "Red", exact: true }).click();
  await expect(page.getByRole("heading", { name: /lo has conseguido/i })).toBeVisible();
  await page.getByRole("link", { name: /seguir explorando/i }).click();
  await expect(page.getByText("⭐", { exact: false }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("Exploradora")).toBeVisible();
  await expect(page.getByText(/51/)).toBeVisible();
});

test("una ruta avanza entre paradas y continúa donde se dejó", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/familia");
  await page.getByLabel("PIN parental").fill("123456");
  await page.getByRole("button", { name: "Desbloquear" }).click();
  await page.getByLabel("Nuevo perfil").fill("Viajera de prueba");
  await page.locator("#new-level").selectOption("2");
  await page.getByRole("button", { name: "Añadir" }).click();
  await page.getByRole("link", { name: "← Volver" }).click();
  await page.getByRole("button", { name: /Viajera de prueba/ }).click();
  await expect(page.getByRole("heading", { name: "¡La aventura nos espera!" })).toBeVisible();
  await page.getByRole("navigation", { name: "Explorar Coco" }).getByRole("link", { name: "Viajes" }).click();
  await expect(page).toHaveURL(/#viajes$/);
  await expect(page.getByRole("heading", { name: "Elige tu viaje" })).toBeVisible();
  for (const name of ["Coco aventurera con mochila y brújula", "Coco detective con lupa", "Coco astronauta", "Coco profesora de inglés"]) {
    const image = page.getByRole("img", { name }).first();
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  await page.getByRole("link", { name: /El río luminoso/ }).first().click();
  await expect(page.getByRole("region", { name: /Camino de El río luminoso/ })).toBeVisible();
  await expect(page.getByText("Parada 1 de 6")).toBeVisible();
  const challenges = [
    { answer: "5", coco: "Coco aventurera con mochila y brújula" },
    { answer: "Un puente", coco: "Coco detective con lupa" },
    { answer: "Green", coco: "Coco profesora de inglés" },
    { answer: "Agua y luz", coco: "Coco científica" },
  ];
  for (const { answer, coco } of challenges) {
    const image = page.getByRole("img", { name: coco });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    await page.getByRole("button", { name: answer, exact: true }).click();
    await page.getByRole("button", { name: /Continuar/ }).click();
  }
  await expect(page.getByText("Parada 2 de 6")).toBeVisible();
  await page.getByRole("link", { name: /Volver a los mundos/ }).click();
  await page.getByRole("link", { name: /El río luminoso/ }).first().click();
  await expect(page.getByText("Parada 2 de 6")).toBeVisible();
  await expect(page.getByRole("heading", { name: /7 hojas/ })).toBeVisible();
});

test("Coco lee las opciones y acepta una respuesta hablada autorizada", async ({ page }) => {
  const spoken: string[] = [];
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.resolve(); });
  await page.route("**/api/voice/synthesize", async (route) => {
    spoken.push((route.request().postDataJSON() as { text: string }).text);
    await route.fulfill({ status: 200, contentType: "audio/mpeg", body: "test" });
  });
  await page.route("**/src/recognition.ts*", (route) => route.fulfill({
    contentType: "text/javascript",
    body: 'export async function recognizeAnswer() { return "cinco"; }',
  }));
  await page.goto("/familia");
  await page.getByLabel("PIN parental").fill("123456");
  await page.getByRole("button", { name: "Desbloquear" }).click();
  await page.getByLabel("Nuevo perfil").fill("Voz de prueba");
  await page.getByRole("button", { name: "Añadir" }).click();
  const familyProfile = page.locator(".family-profile").filter({ hasText: "Voz de prueba" });
  await familyProfile.getByRole("button", { name: "Micrófono: desactivado" }).click();
  await expect(familyProfile.getByRole("button", { name: "Micrófono: activado" })).toBeVisible();
  await page.getByRole("link", { name: "← Volver" }).click();
  await page.getByRole("button", { name: /Voz de prueba/ }).click();
  await page.getByRole("link", { name: /paseo cortito.*bosque misterioso/i }).click();
  await expect.poll(() => spoken.some((text) => text.includes("Opciones:"))).toBe(true);
  await page.getByRole("button", { name: /Responder hablando/ }).click();
  await expect(page.getByText("¡Genial! 🌟")).toBeVisible();
  await expect.poll(() => spoken.some((text) => text.includes("Has elegido 5") && text.includes("Tres y dos"))).toBe(true);
});

test("Coco conversa sobre el reto por texto y voz sin cambiar la respuesta", async ({ page }) => {
  const spoken: string[] = [];
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.resolve(); });
  await page.route("**/api/voice/synthesize", async (route) => {
    spoken.push((route.request().postDataJSON() as { text: string }).text);
    await route.fulfill({ status: 200, contentType: "audio/mpeg", body: "test" });
  });
  await page.route("**/src/recognition.ts*", (route) => route.fulfill({
    contentType: "text/javascript",
    body: 'export async function recognizeAnswer() { return "hola"; }',
  }));
  await page.goto("/familia");
  await page.getByLabel("PIN parental").fill("123456");
  await page.getByRole("button", { name: "Desbloquear" }).click();
  await page.getByLabel("Nuevo perfil").fill("Conversación de prueba");
  await page.getByRole("button", { name: "Añadir" }).click();
  const familyProfile = page.locator(".family-profile").filter({ hasText: "Conversación de prueba" });
  await familyProfile.getByRole("button", { name: "Micrófono: desactivado" }).click();
  await expect(familyProfile.getByRole("button", { name: "Micrófono: activado" })).toBeVisible();
  await page.getByRole("link", { name: "← Volver" }).click();
  await page.getByRole("button", { name: /Conversación de prueba/ }).click();
  await page.getByRole("link", { name: /paseo cortito.*bosque misterioso/i }).click();
  await page.getByText("💬 Hablar con Coco").click();
  await page.getByLabel("Tu pregunta").fill("¿Me ayudas?");
  await page.getByRole("button", { name: "Preguntar", exact: true }).click();
  await expect(page.getByText(/Vamos paso a paso/).last()).toBeVisible();
  await page.getByRole("button", { name: /Preguntar hablando/ }).click();
  await expect(page.getByText(/Estoy aquí para ayudarte/)).toBeVisible();
  await expect.poll(() => spoken.some((text) => text.includes("Estoy aquí para ayudarte"))).toBe(true);
  await page.getByRole("button", { name: "5", exact: true }).click();
  await expect(page.getByText("¡Genial! 🌟")).toBeVisible();
  await page.getByRole("button", { name: /Continuar/ }).click();
  await expect(page.getByText("¿Me ayudas?")).toHaveCount(0);
});

test("la navegación y una aventura se adaptan a móvil, tablet y escritorio", async ({ page }) => {
  for (const width of [320, 768, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    const assertControlsFit = async () => {
      const clipped = await page.locator("a, button, input, select").evaluateAll((elements) =>
        elements.filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && (rect.left < -1 || rect.right > window.innerWidth + 1);
        }).map((element) => element.textContent?.trim() || element.getAttribute("id")),
      );
      expect(clipped).toEqual([]);
    };
    await page.goto("/");
    await assertControlsFit();
    await page.getByRole("link", { name: /vamos a jugar/i }).click();
    await page.getByRole("link", { name: /crear perfil/i }).click();
    if (width === 320) {
      await page.getByLabel("PIN parental").fill("123456");
      await page.getByRole("button", { name: "Desbloquear" }).click();
    }
    await assertControlsFit();
    await page.getByLabel("Nuevo perfil").fill(`Exploradora ${width}`);
    await page.getByRole("button", { name: "Añadir" }).click();
    await expect(page.getByText(`Exploradora ${width}`)).toBeVisible();
    await assertControlsFit();
    await page.getByRole("link", { name: "← Volver" }).click();
    await page.getByRole("button", { name: new RegExp(`Exploradora ${width}`) }).click();
    await assertControlsFit();
    await page.getByRole("link", { name: /paseo cortito.*bosque misterioso/i }).click();
    await expect(page.getByRole("button", { name: "5", exact: true })).toBeVisible();
    await assertControlsFit();
  }
});
