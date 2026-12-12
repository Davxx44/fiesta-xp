import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = "http://localhost:3000";
const out = "/tmp/fiesta-shots";
mkdirSync(out, { recursive: true });
const photo = "/workspace/public/icons/icon-192.png";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "es-ES" });
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));

const tabs = () => page.getByRole("navigation", { name: "Secciones" });

async function shot(name) {
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
}

async function register(username, password) {
  await page.goto(`${base}/register`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Nombre").fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByLabel("Repite la contraseña").fill(password);
  await page.locator('input[type="file"]').setInputFiles(photo);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.waitForURL(`${base}/`);
}

await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
if (!page.url().includes("/login")) throw new Error(`expected login, got ${page.url()}`);
await shot("01-login");
await page.getByLabel("Nombre").fill("Nadie");
await page.getByLabel("Contraseña").fill("malmal");
await page.getByRole("button", { name: "Entrar" }).click();
await page.getByText("Usuario o contraseña incorrectos.").waitFor();
await shot("01b-login-error");

await register("Nuria", "noche123");
await page.getByRole("heading", { name: "Nuria" }).waitFor();
await shot("02-home");

await tabs().getByRole("link", { name: "Canjear" }).click();
await page.waitForURL(`${base}/canjear`);
await page.getByRole("button", { name: /Cerveza/ }).click();
for (let i = 0; i < 4; i += 1) await page.getByLabel("Más").click();
await page.locator('input[type="file"]').setInputFiles(photo);
await page.getByRole("button", { name: /Canjear · \+50 XP/ }).click();
await page.getByText("Nuria ha canjeado x5 cervezas").first().waitFor();
const seguimos = page.getByRole("button", { name: "Seguimos" });
await seguimos.waitFor();
await shot("03b-rankup");
await seguimos.click();
await page.getByRole("tab", { name: "Muro" }).waitFor();
if ((await page.locator('.seg [aria-selected="true"]').innerText()) !== "Muro") {
  throw new Error("el muro no quedó seleccionado");
}
await shot("03-muro");

await tabs().getByRole("link", { name: "Ranking" }).click();
await page.waitForURL(`${base}/ranking`);
await page.getByText("Colega de Previa").waitFor();
await shot("04-ranking");
await page.getByRole("link", { name: /Nuria/ }).first().click();
await page.getByText("Cervezas", { exact: true }).waitFor();
await shot("05-ficha");

await tabs().getByRole("link", { name: "Rango" }).click();
await page.getByText("estás aquí").waitFor();
await shot("06-rango");
await page.getByText("Rey de la Discoteca").scrollIntoViewIfNeeded();
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
const rankBox = await page.getByText("Rey de la Discoteca").boundingBox();
const navBox = await page.locator(".tabbar").boundingBox();
if (!rankBox || !navBox || rankBox.y + rankBox.height > navBox.y + 2) {
  throw new Error(`el último rango queda bajo la barra (${rankBox?.y}, ${navBox?.y})`);
}
await page.screenshot({ path: `${out}/06b-rango-bottom.png` });

await tabs().getByRole("link", { name: "Perfil" }).click();
await page.getByRole("switch", { name: "En relación" }).waitFor();
await shot("07-perfil");
await page.getByRole("button", { name: "Cerrar sesión" }).click();
await page.waitForURL(`${base}/login`);

await register("Mario", "noche123");
await tabs().getByRole("link", { name: "Canjear" }).click();
await page.getByRole("button", { name: /MVP de la noche/ }).click();
await page.locator('input[type="file"]').setInputFiles(photo);
await page.getByRole("button", { name: /Canjear · \+300 XP/ }).click();
await page.getByText("Mario quiere el MVP de la noche").first().waitFor();
await shot("08-mvp-proposer");
await tabs().getByRole("link", { name: "Perfil" }).click();
await page.getByRole("button", { name: "Cerrar sesión" }).click();
await page.waitForURL(`${base}/login`);

await page.getByLabel("Nombre").fill("Nuria");
await page.getByLabel("Contraseña").fill("noche123");
await page.getByRole("button", { name: "Entrar" }).click();
await page.waitForURL(`${base}/`);
await page.getByText("Te toca votar").waitFor();
await shot("09-vote");
const ranking = await page.request.get(`${base}/api/ranking`);
const body = await ranking.json();
if (JSON.stringify(body).includes("passwordHash")) throw new Error("ranking leaked a password hash");
await page.getByRole("button", { name: "A favor" }).click();
await page.getByText("Concedido").waitFor();
await shot("10-accepted");

await tabs().getByRole("link", { name: "Perfil" }).click();
await page.getByRole("switch", { name: "En relación" }).click();
await page.getByRole("button", { name: "Mario" }).click();
await page.getByText("Estáis en relación.").waitFor();
await shot("11-relacion");

await tabs().getByRole("link", { name: "Canjear" }).click();
const lio = page.getByRole("button", { name: /Lío/ });
if (await lio.isEnabled()) throw new Error("lío should be disabled in a relationship");
await shot("12-lio-off");

if (errors.length) throw new Error(errors.join("\n"));
await browser.close();
console.log("smoke ok");
