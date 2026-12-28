type Rule = { line: string; test: (d: number[]) => boolean };
const codes = Array.from({ length: 10000 }, (_, i) =>
  String(i).padStart(4, "0").split("").map(Number),
);
export function build(answer: string, order: number[]) {
  const digits = answer.split("").map(Number);
  const [a, b, c, d] = order;
  const label = (i: number) => "ABCD"[i];
  function sum(i: number, j: number): Rule {
    const n = digits[i] + digits[j];
    return {
      line: label(i) + " + " + label(j) + " = " + n,
      test: (x) => x[i] + x[j] === n,
    };
  }
  const delta = digits[a] - digits[b];
  const rules: Rule[] = [
    sum(a, b),
    sum(c, d),
    sum(b, c),
    {
      line: label(a) + " − " + label(b) + " = " + delta,
      test: (x) => x[a] - x[b] === delta,
    },
    {
      line: label(d) + " is " + (digits[d] % 2 ? "odd" : "even"),
      test: (x) => x[d] % 2 === digits[d] % 2,
    },
    {
      line:
        label(c) +
        (digits[c] > digits[d]
          ? " > "
          : digits[c] < digits[d]
            ? " < "
            : " = ") +
        label(d),
      test: (x) => Math.sign(x[c] - x[d]) === Math.sign(digits[c] - digits[d]),
    },
  ];
  return { answer, rules };
}
export function matches(rules: Rule[]) {
  return codes
    .filter((x) => rules.every((r) => r.test(x)))
    .map((x) => x.join(""));
}
export function generate(seed: number, count: number) {
  let s = seed >>> 0;
  function random(n: number) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  }
  const bank: ReturnType<typeof build>[] = [];
  while (bank.length < count) {
    const order = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = random(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const p = build(codes[random(10000)].join(""), order);
    if (
      bank.some((x) => x.answer === p.answer) ||
      matches(p.rules).length !== 1
    )
      continue;
    // Every possible hand must leave at least two candidates.
    if (
      [2, 3, 4, 5, 6].some((n) =>
        deal(p, n).some((hand) => matches(hand).length < 2),
      )
    )
      continue;
    bank.push(p);
  }
  return bank;
}
export function deal(p: ReturnType<typeof build>, n: number) {
  return Array.from({ length: n }, (_, i) =>
    p.rules.filter((_, j) => j % n === i),
  );
}
