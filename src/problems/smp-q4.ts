import type { Problem } from "../core/types";
import { SAMPLE_SOURCE_URL } from "./smp-q1";

const choices: Record<string, { loop: boolean; xGreater: boolean }> = {
  ア: { loop: false, xGreater: false }, // if (x ≠ y) / x ＜ y / endif
  イ: { loop: false, xGreater: true }, //  if (x ≠ y) / x ＞ y / endif
  ウ: { loop: true, xGreater: false }, //  while (x ≠ y) / x ＜ y / endwhile
  エ: { loop: true, xGreater: true }, //   while (x ≠ y) / x ＞ y / endwhile
};

export const smpq4: Problem = {
  id: "smp-q4",
  kind: "ipa",
  title: "引き算で最大公約数を求める",
  stage: 2,
  format: "fill",
  source: { label: "基本情報技術者試験(科目B試験) サンプル問題セット 問4", url: SAMPLE_SOURCE_URL },
  modified: true,
  description: [
    "関数 gcd は，引数で与えられた二つの正の整数 num1 と num2 の最大公約数を，次の(1)～(3) の性質を利用して求める。",
    "(1) num1 と num2 が等しいとき，num1 と num2 の最大公約数は num1 である。",
    "(2) num1 が num2 より大きいとき，num1 と num2 の最大公約数は，(num1 － num2) と num2 の最大公約数と等しい。",
    "(3) num2 が num1 より大きいとき，num1 と num2 の最大公約数は，(num2 － num1) と num1 の最大公約数と等しい。",
  ],
  code: [
    "○整数型: gcd(整数型: num1, 整数型: num2)", //   1
    "  整数型: x ← num1", //                         2
    "  整数型: y ← num2", //                         3
    "  【a】", //                                    4
    "    if (【b】)", //                             5
    "      x ← x － y", //                           6
    "    else", //                                   7
    "      y ← y － x", //                           8
    "    endif", //                                  9
    "  【c】", //                                    10
    "  return x", //                                 11
  ],
  blanks: ["a", "b", "c"],
  choices: {
    ア: ["if (x ≠ y)", "x ＜ y", "endif"],
    イ: ["if (x ≠ y)", "x ＞ y", "endif"],
    ウ: ["while (x ≠ y)", "x ＜ y", "endwhile"],
    エ: ["while (x ≠ y)", "x ＞ y", "endwhile"],
  },
  answer: "エ",
  purpose: {
    options: ["大きいほうから小さいほうを引き続けて、最大公約数を求める", "2つの数の最小公倍数を求める", "2つの数の差を求める"],
    answer: 0,
  },
  examples: [
    // メインの例。ア と ウ はここで合わない（ウ は負の数になり終わらない）。イ は1回の引き算で偶然 4 になる
    { args: [12, 8], expected: 4, label: "num1 = 12, num2 = 8" },
    { args: [8, 12], expected: 4, label: "num1 = 8, num2 = 12" }, // イ が合わない
    { args: [9, 6], expected: 3, label: "num1 = 9, num2 = 6" },
  ],
  run(args, choiceId, t) {
    const [num1, num2] = args as [number, number];
    const c = choices[choiceId];
    if (!c) throw new Error(`選択肢 ${choiceId} がない`);
    let x = num1;
    t.step(2, { x });
    let y = num2;
    t.step(3, { x, y });
    const body = () => {
      const cond = c.xGreater ? x > y : x < y;
      t.step(5, { x, y, "【b】": cond });
      if (cond) {
        x = x - y;
        t.step(6, { x, y });
      } else {
        y = y - x;
        t.step(8, { x, y });
      }
    };
    if (c.loop) {
      for (;;) {
        const go = x !== y;
        t.step(4, { x, y, "x ≠ y": go });
        if (!go) break;
        body();
      }
    } else {
      const go = x !== y;
      t.step(4, { x, y, "x ≠ y": go });
      if (go) body();
    }
    t.step(11, { return: x });
    return x;
  },
  oracle: (args) => {
    let [a, b] = args as [number, number];
    while (b !== 0) [a, b] = [b, a % b];
    return a;
  },
};
