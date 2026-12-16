import { mod } from "../core/pseudo";
import type { Problem } from "../core/types";
import { SAMPLE_SOURCE_URL } from "./smp-q1";

type Label = "3" | "5" | "3と5";
const divisible = (num: number, l: Label) =>
  l === "3" ? mod(num, 3) === 0 : l === "5" ? mod(num, 5) === 0 : mod(num, 3) === 0 && mod(num, 5) === 0;
const text = (l: Label) => (l === "3と5" ? "3 と 5 で割り切れる" : `${l} で割り切れる`);

const choices: Record<string, [Label, Label, Label]> = {
  ア: ["3", "3と5", "5"],
  イ: ["3", "5", "3と5"],
  ウ: ["3と5", "3", "5"],
  エ: ["5", "3", "3と5"],
  オ: ["5", "3と5", "3"],
};

export const smpq2: Problem = {
  id: "smp-q2",
  kind: "ipa",
  title: "3 と 5 で割り切れるか（fizzBuzz）",
  stage: 1,
  format: "fill",
  source: { label: "基本情報技術者試験(科目B試験) サンプル問題セット 問2", url: SAMPLE_SOURCE_URL },
  modified: true,
  description: [
    "関数 fizzBuzz は，引数で与えられた値が，3 で割り切れて 5 で割り切れない場合は“3 で割り切れる”を，5 で割り切れて 3 で割り切れない場合は“5 で割り切れる”を，3 と 5 で割り切れる場合は“3 と 5 で割り切れる”を返す。それ以外の場合は“3 でも 5 でも割り切れない”を返す。",
  ],
  code: [
    "○文字列型: fizzBuzz(整数型: num)", //               1
    "  文字列型: result", //                             2
    "  if (num が 【a】 で割り切れる)", //                3
    "    result ← \"【a】 で割り切れる\"", //             4
    "  elseif (num が 【b】 で割り切れる)", //            5
    "    result ← \"【b】 で割り切れる\"", //             6
    "  elseif (num が 【c】 で割り切れる)", //            7
    "    result ← \"【c】 で割り切れる\"", //             8
    "  else", //                                         9
    "    result ← \"3 でも 5 でも割り切れない\"", //      10
    "  endif", //                                        11
    "  return result", //                                12
  ],
  blanks: ["a", "b", "c"],
  choices: Object.fromEntries(Object.entries(choices).map(([k, v]) => [k, [...v]])),
  answer: "ウ",
  purpose: {
    options: ["数が 3 や 5 で割り切れるかを調べて、言葉で返す", "3 と 5 の倍数を全部集める", "数を 3 と 5 で割った余りを足し合わせる"],
    answer: 0,
  },
  examples: [
    // メインの例。ウ 以外は最初の if で「3 で割り切れる」か「5 で割り切れる」になってしまう
    { args: [15], expected: "3 と 5 で割り切れる", label: "num = 15" },
    { args: [9], expected: "3 で割り切れる", label: "num = 9" },
    { args: [10], expected: "5 で割り切れる", label: "num = 10" },
    { args: [7], expected: "3 でも 5 でも割り切れない", label: "num = 7" },
  ],
  run(args, choiceId, t) {
    const num = args[0] as number;
    const c = choices[choiceId];
    if (!c) throw new Error(`選択肢 ${choiceId} がない`);
    const [a, b, cc] = c;
    let result: string;
    t.step(2, { num, result: null });
    const ca = divisible(num, a);
    t.step(3, { num, [`${a} で割り切れる`]: ca });
    if (ca) {
      result = text(a);
      t.step(4, { result });
    } else {
      const cb = divisible(num, b);
      t.step(5, { num, [`${b} で割り切れる`]: cb });
      if (cb) {
        result = text(b);
        t.step(6, { result });
      } else {
        const ccv = divisible(num, cc);
        t.step(7, { num, [`${cc} で割り切れる`]: ccv });
        if (ccv) {
          result = text(cc);
          t.step(8, { result });
        } else {
          result = "3 でも 5 でも割り切れない";
          t.step(10, { result });
        }
      }
    }
    t.step(12, { return: result });
    return result;
  },
  oracle: (args) => {
    const n = args[0] as number;
    const by3 = n % 3 === 0;
    const by5 = n % 5 === 0;
    if (by3 && by5) return "3 と 5 で割り切れる";
    if (by3) return "3 で割り切れる";
    if (by5) return "5 で割り切れる";
    return "3 でも 5 でも割り切れない";
  },
};
