import { at } from "../core/pseudo";
import type { Problem, Value } from "../core/types";
import { SAMPLE_SOURCE_URL } from "./smp-q1";

export const smpq3: Problem = {
  id: "smp-q3",
  kind: "ipa",
  title: "前の要素を足していく配列",
  stage: 2,
  format: "value",
  source: { label: "基本情報技術者試験(科目B試験) サンプル問題セット 問3", url: SAMPLE_SOURCE_URL },
  modified: true,
  description: [
    "関数 makeNewArray は，要素数 2 以上の整数型の配列を引数にとり，整数型の配列を返す関数である。関数 makeNewArray を makeNewArray({3, 2, 1, 6, 5, 4})として呼び出したとき，戻り値の配列の要素番号 5 の値は【a】となる。",
  ],
  code: [
    "○整数型の配列: makeNewArray(整数型の配列: in)", //        1
    "  整数型の配列: out ← {} // 要素数0の配列", //             2
    "  整数型: i, tail", //                                    3
    "  outの末尾 に in[1]の値 を追加する", //                   4
    "  for (i を 2 から inの要素数 まで 1 ずつ増やす)", //       5
    "    tail ← out[outの要素数]", //                          6
    "    outの末尾 に (tail ＋ in[i]) の結果を追加する", //     7
    "  endfor", //                                             8
    "  return out", //                                         9
  ],
  blanks: ["a"],
  choices: { ア: ["5"], イ: ["6"], ウ: ["9"], エ: ["11"], オ: ["12"], カ: ["17"], キ: ["21"] },
  choiceValues: { ア: 5, イ: 6, ウ: 9, エ: 11, オ: 12, カ: 17, キ: 21 },
  answer: "カ",
  purpose: {
    options: ["先頭からの合計を、1つずつ配列に積み上げていく", "配列を逆の順番に並べ替える", "配列の中でいちばん大きい値を探す"],
    answer: 0,
  },
  examples: [{ args: [[3, 2, 1, 6, 5, 4]], expected: 17, label: "in = {3, 2, 1, 6, 5, 4}（問題文の呼び出し）" }],
  run(args, _choiceId, t) {
    const input = args[0] as number[];
    const out: number[] = [];
    t.step(2, { in: input, out });
    out.push(at(input, 1));
    t.step(4, { out });
    for (let i = 2; i <= input.length; i++) {
      t.step(5, { i, out });
      const tail = at(out, out.length);
      t.step(6, { i, tail });
      out.push(tail + at(input, i));
      t.step(7, { i, tail, "in[i]": at(input, i), out });
    }
    t.step(9, { return: out });
    return out;
  },
  // 問われているのは戻り値の要素番号5
  ask: (ret: Value) => at(ret as Value[], 5),
  oracle: (args) => {
    const input = args[0] as number[];
    return input.slice(0, 5).reduce((s, v) => s + v, 0);
  },
};
