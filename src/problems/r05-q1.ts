import { mod, quot } from "../core/pseudo";
import type { Problem } from "../core/types";

type Choice = {
  /** 空欄a：外側の繰返しの終わり */
  upper: (maxNum: number) => number;
  /** 空欄b：割り切れたと判定する条件 */
  divides: (i: number, j: number) => boolean;
};

const choices: Record<string, Choice> = {
  ア: { upper: (m) => m, divides: (i, j) => mod(i, j) === 0 },
  イ: { upper: (m) => m, divides: (i, j) => quot(i, j) !== 1 },
  ウ: { upper: (m) => m + 1, divides: (i, j) => mod(i, j) === 0 },
  エ: { upper: (m) => m + 1, divides: (i, j) => quot(i, j) !== 1 },
};

export const r05q1: Problem = {
  id: "r05-q1",
  kind: "ipa",
  title: "素数をすべて集める",
  stage: 3,
  format: "fill",
  source: {
    label: "令和5年度 基本情報技術者試験 科目B 公開問題 問1",
    url: "https://www.ipa.go.jp/shiken/mondai-kaiotu/sg_fe/koukai/t6hhco0000003zx0-att/2023r05_fe_kamoku_b_qs.pdf",
  },
  modified: true,
  description: [
    "関数 findPrimeNumbers は，引数で与えられた整数以下の，全ての素数だけを格納した配列を返す関数である。ここで，引数に与える整数は 2 以上である。",
  ],
  code: [
    "○整数型の配列: findPrimeNumbers(整数型: maxNum)", //                                   1
    "  整数型の配列: pnList ← {} // 要素数0の配列", //                                        2
    "  整数型: i, j", //                                                                      3
    "  論理型: divideFlag", //                                                                4
    "  for (i を 2 から 【a】 まで 1 ずつ増やす)", //                                          5
    "    divideFlag ← true", //                                                               6
    "    /* iの正の平方根の整数部分が2未満のときは，繰返し処理を実行しない */", //             7
    "    for (j を 2 から iの正の平方根の整数部分 まで 1 ずつ増やす) // α", //                 8
    "      if (【b】)", //                                                                    9
    "        divideFlag ← false", //                                                          10
    "        αの行から始まる繰返し処理を終了する", //                                         11
    "      endif", //                                                                         12
    "    endfor", //                                                                          13
    "    if (divideFlag が true と等しい)", //                                                14
    "      pnListの末尾 に iの値 を追加する", //                                              15
    "    endif", //                                                                           16
    "  endfor", //                                                                            17
    "  return pnList", //                                                                     18
  ],
  blanks: ["a", "b"],
  choices: {
    ア: ["maxNum", "i ÷ j の余り が 0 と等しい"],
    イ: ["maxNum", "i ÷ j の商 が 1 と等しくない"],
    ウ: ["maxNum ＋ 1", "i ÷ j の余り が 0 と等しい"],
    エ: ["maxNum ＋ 1", "i ÷ j の商 が 1 と等しくない"],
  },
  answer: "ア",
  purpose: {
    options: ["maxNum 以下の素数を全部集めて返す", "maxNum の約数を全部集めて返す", "2 から maxNum までの整数の合計を返す"],
    answer: 0,
  },
  examples: [
    // メインの例。ウ は 7 まで調べてしまい、イ は 5 を素数と判定できない
    { args: [6], expected: [2, 3, 5], label: "maxNum = 6" },
    { args: [10], expected: [2, 3, 5, 7], label: "maxNum = 10" },
  ],
  run(args, choiceId, t) {
    const maxNum = args[0] as number;
    const c = choices[choiceId];
    if (!c) throw new Error(`選択肢 ${choiceId} がない`);
    const pnList: number[] = [];
    t.step(2, { maxNum, pnList });
    const upper = c.upper(maxNum);
    for (let i = 2; i <= upper; i++) {
      t.step(5, { i, "【a】": upper, pnList });
      let divideFlag = true;
      t.step(6, { i, divideFlag });
      const root = Math.floor(Math.sqrt(i));
      for (let j = 2; j <= root; j++) {
        t.step(8, { i, j, "iの正の平方根の整数部分": root });
        const b = c.divides(i, j);
        t.step(9, { i, j, "【b】": b });
        if (b) {
          divideFlag = false;
          t.step(10, { i, j, divideFlag });
          t.step(11, { i, j }, "αの繰返しを抜ける");
          break;
        }
      }
      t.step(14, { i, divideFlag });
      if (divideFlag) {
        pnList.push(i);
        t.step(15, { i, pnList });
      }
    }
    t.step(18, { return: pnList });
    return pnList;
  },
  oracle: (args) => {
    const n = args[0] as number;
    const out: number[] = [];
    for (let k = 2; k <= n; k++) {
      let prime = true;
      for (let d = 2; d < k; d++) if (k % d === 0) prime = false;
      if (prime) out.push(k);
    }
    return out;
  },
};
