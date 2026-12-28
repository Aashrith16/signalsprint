import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const a = await browser.newPage(),
    b = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors: string[] = [];
  for (const p of [a, b]) {
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    p.on("request", (r) => {
      if (
        process.env.BASE_URL?.startsWith("https://") &&
        /localhost|127\.0\.0\.1/.test(r.url())
      )
        errors.push("Local request");
    });
    await p.goto(process.env.BASE_URL || "http://127.0.0.1:3001");
    await expect(p.getByText(/Connected/)).toBeVisible();
  }
  await a.getByRole("button", { name: /Quick Play/ }).click();
  await a.getByLabel("Display name").fill("Asha");
  await a.getByText(/Create & enter/).click();
  const code = await a.getByTestId("code").innerText();
  await b.getByText("Join room").click();
  await b.getByLabel("Display name").fill("Sam");
  await b.getByLabel("Room code").fill(code);
  await b.getByText(/Enter room/).click();
  await expect(a.getByText("Sam")).toBeVisible();
  await a.getByText(/Start game/).click();
  await expect(a.locator(".clue")).toHaveCount(3);
  await a.screenshot({
    path: (process.env.CAPTURE_DIR || "docs/screenshots") + "/quick-play.png",
    fullPage: true,
  });
  let total = 0;
  for (let round = 1; round <= 5; round++) {
    for (const p of [a, b]) await expect(p.locator(".clue")).toHaveCount(3);
    const left = await a.locator(".clue").allTextContents();
    await b.reload();
    await expect(b.locator(".clue")).toHaveCount(3);
    const right = await b.locator(".clue").allTextContents();
    expect(left.some((l) => right.includes(l))).toBe(false);
    const digits: Record<string, number> = {};
    const [x, , , , diff] = right[1].split(" ");
    const [u, , v, , sum] = left[0].split(" ");
    expect(x).toBe(u);
    digits[u] = (+sum + +diff) / 2;
    digits[v] = +sum - digits[u];
    for (const line of [left[1], right[0]]) {
      const [i, op, j, , n] = line.split(" ");
      const first = digits[i.slice(-1)] * (i.startsWith("2") ? 2 : 1);
      digits[j] = op === "+" ? +n - first : first - Number(n);
    }
    const answer = "ABCD"
      .split("")
      .map((k) => digits[k])
      .join("");
    if (round === 1) {
      await a
        .getByLabel(/Team answer/)
        .fill(answer === "0000" ? "0001" : "0000");
      await a.getByText("Submit answer").click();
      await expect(b.getByText(/Incorrect guess/)).toBeVisible();
    }
    await b.getByLabel(/Team answer/).fill(answer);
    await b.getByText("Submit answer").click();
    for (const p of [a, b])
      await expect(p.getByText(/Code .*\+1\d\d pts/)).toBeVisible();
    const result = await b.getByText(/Code .*\+1\d\d pts/).innerText();
    total += Number(result.match(/\+(\d+)/)![1]);
    for (const p of [a, b])
      await expect(p.locator("article b")).toHaveText(total + " pts");
    if (round < 5) await a.getByText(/Next round/).click();
  }
  for (const p of [a, b])
    await expect(p.getByText("Game complete")).toBeVisible();
  expect(
    await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  expect(errors).toEqual([]);
  console.log(
    "Edge desktop + mobile viewport passed: lobby, hands, refresh, penalty, five rounds, total",
    total,
  );
} finally {
  await browser.close();
}
