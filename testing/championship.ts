import { chromium, expect, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { createRequire } from "node:module";
const jsQR: typeof import("jsqr").default = createRequire(import.meta.url)(
  "jsqr",
);
const browser = await chromium.launch({ channel: "msedge" });
const base = process.env.BASE_URL || "http://127.0.0.1:3001";
const errors: string[] = [];
async function page(width: number, height: number) {
  const p = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  p.on("request", (r) => {
    if (base.startsWith("https://") && /localhost|127\.0\.0\.1/.test(r.url()))
      errors.push("Local request");
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return p;
}
async function capture(p: Page, name: string) {
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(120);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name,
  ).toBe(true);
  await p.screenshot({
    path: (process.env.CAPTURE_DIR || "docs/screenshots") + "/" + name + ".png",
    fullPage: true,
  });
}
async function read(p: Page) {
  await expect(p.locator(".clue")).toHaveCount(3);
  return p.locator(".clue").allTextContents();
}
function solve(left: string[], right: string[]) {
  const d: Record<string, number> = {};
  const [a, , b, , sum] = left[0].split(" ");
  d[a] = (+sum + Number(right[1].split(" ")[4])) / 2;
  d[b] = +sum - d[a];
  for (const line of [left[1], right[0]]) {
    const [u, op, v, , n] = line.split(" ");
    const x = d[u.slice(-1)] * (u.length > 1 ? 2 : 1);
    d[v] = op === "+" ? +n - x : x - Number(n);
  }
  return [..."ABCD"].map((i) => d[i]).join("");
}
try {
  const host = await page(1440, 900);
  await host.goto(base);
  await expect(host.getByText("Connected")).toBeVisible();
  await host.getByRole("button", { name: "How to play" }).press("Enter");
  await expect(host.locator("dialog")).toBeVisible();
  await host.keyboard.press("Escape");
  await expect(host.locator("dialog")).not.toBeVisible();
  await capture(host, "home");
  await host.setViewportSize({ width: 360, height: 800 });
  await capture(host, "phone-home");
  await host.setViewportSize({ width: 1280, height: 850 });
  await host.getByRole("button", { name: /Tournament/ }).click();
  await capture(host, "setup");
  await host.getByLabel("Display name").fill("Asha");
  await host.getByText(/Create & enter/).click();
  const code = await host.getByTestId("code").innerText();
  const link = await host.getByText(/Open join link/).getAttribute("href");
  const png = PNG.sync.read(await host.locator(".invite>svg").screenshot());
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  expect(decoded?.data).toBe(base + "/?room=" + code);
  expect(decoded?.data).toBe(link);
  const players: Page[] = [];
  for (const [i, name] of ["Maya", "Ishan", "Zoya", "Ravi"].entries()) {
    const p = await page(
      ...([
        [360, 800],
        [390, 844],
        [768, 1024],
        [1280, 840],
      ][i] as [number, number]),
    );
    players.push(p);
    await p.goto(link!);
    await expect(p.getByLabel("Room code")).toHaveValue(code);
    await p.getByLabel("Display name").fill(name);
    if (i === 1) await capture(p, "phone-join");
    await p.getByText(/Enter room/).click();
    await expect(p.getByTestId("code")).toHaveText(code);
  }
  await expect(host.getByText("Ravi")).toBeVisible();
  await capture(host, "lobby");
  await capture(players[2], "tablet-lobby");
  await host.getByText(/Start game/).click();
  for (let round = 1; round <= 5; round++) {
    const [a, b, c, d] = await Promise.all(players.map(read));
    expect(a).toEqual(b);
    expect(c).toEqual(d);
    expect(a.some((x) => c.includes(x))).toBe(false);
    expect(await host.locator(".clue").count()).toBe(0);
    if (round === 1) {
      await host.reload();
      await expect(host.getByText("Round in progress")).toBeVisible();
      await players[1].reload();
      expect(await read(players[1])).toEqual(b);
      await capture(host, "organizer");
      await capture(players[0], "phone-arena");
      await capture(players[1], "phone-390");
      await capture(players[2], "tablet-arena");
      await capture(players[3], "arena");
    }
    const answer = solve(a, c);
    for (const i of [0, 1]) {
      const p = players[i];
      if (i === 1) {
        await expect(players[0].getByText("Team finished")).toBeVisible();
        await expect(
          host.getByText("1 of 2 teams finished.", { exact: false }),
        ).toBeVisible();
        if (round === 1) await capture(host, "live");
        await p
          .getByLabel(/Team answer/)
          .fill(answer === "0000" ? "1111" : "0000");
        await p.getByText("Submit answer").click();
        await expect(p.getByText(/Incorrect guess/)).toBeVisible();
      }
      await p.getByLabel(/Team answer/).fill(answer);
      await p.getByText("Submit answer").click();
    }
    for (const p of [host, ...players])
      await expect(
        p.getByText("Code " + answer, { exact: false }),
      ).toBeVisible();
    if (round === 1) await capture(players[3], "round-result");
    if (round === 1) {
      await players[2].goto("about:blank");
      const proceed = host.getByRole("button", { name: /Continue without/ });
      // Allow the server heartbeat to detect a silent network loss.
      await expect(proceed).toBeDisabled({ timeout: 15000 });
      await capture(host, "reconnect");
      await expect(proceed).toBeEnabled({ timeout: 25000 });
      await proceed.click();
      await expect(host.getByText("Round in progress")).toBeVisible();
      await players[2].goto(base);
      await expect(players[2].locator(".clue")).toHaveCount(3);
    } else if (round < 5) await host.getByText(/Next round/).click();
  }
  for (const p of [host, ...players])
    await expect(p.getByText("Nova wins!")).toBeVisible();
  await capture(host, "championship");
  await capture(players[0], "phone-final");
  console.log(
    "5 contexts, QR decoded, 4 competitors, 5 rounds, winner Nova, console errors",
    errors,
  );
  expect(errors).toEqual([]);
} finally {
  await browser.close();
}
