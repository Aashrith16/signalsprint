import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const a = await browser.newPage(),
    b = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const p of [a, b]) {
    await p.goto(process.env.BASE_URL || "http://127.0.0.1:3001");
    await expect(p.getByText(/Connected/)).toBeVisible();
  }
  await a.getByLabel("Display name").fill("Asha");
  await a.getByText(/Create & enter/).click();
  const code = await a.getByTestId("code").innerText();
  await b.getByText("Join room").click();
  await b.getByLabel("Display name").fill("Sam");
  await b.getByLabel("Room code").fill(code);
  await b.getByText(/Enter room/).click();
  await expect(a.getByText("Sam")).toBeVisible();
  await a.getByText(/Start game/).click();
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
      const [i, , j, , n] = line.split(" ");
      digits[j] = +n - digits[i];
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
  console.log(
    "Edge desktop + mobile viewport passed: lobby, hands, refresh, penalty, five rounds, total",
    total,
  );
} finally {
  await browser.close();
}
