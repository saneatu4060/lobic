import type { Problem } from "../core/types";

export const SAMPLE_SOURCE_URL = "https://www.ipa.go.jp/shiken/syllabus/henkou/2022/ssf7ph000000h5tb-att/fe_kamoku_b_set_sample_qs.pdf";

export const smpq1: Problem = {
  id: "smp-q1",
  kind: "ipa",
  title: "代入で箱の中身が入れ替わる",
  stage: 0,
  format: "value",
  source: { label: "基本情報技術者試験(科目B試験) サンプル問題セット 問1", url: SAMPLE_SOURCE_URL },
  modified: true,
  description: ["プログラムを実行すると，“【a】”と出力される。"],
  code: [
    "整数型: x ← 1", //                                      1
    "整数型: y ← 2", //                                      2
    "整数型: z ← 3", //                                      3
    "x ← y", //                                              4
    "y ← z", //                                              5
    "z ← x", //                                              6
    "yの値 と zの値 をこの順にコンマ区切りで出力する", //    7
  ],
  blanks: ["a"],
  choices: { ア: ["1,2"], イ: ["1,3"], ウ: ["2,1"], エ: ["2,3"], オ: ["3,1"], カ: ["3,2"] },
  choiceValues: { ア: "1,2", イ: "1,3", ウ: "2,1", エ: "2,3", オ: "3,1", カ: "3,2" },
  answer: "カ",
  purpose: {
    options: ["3つの箱の中身を、順番に移し替えている", "3つの値の合計を求めている", "3つの値を大きい順に並べている"],
    answer: 0,
  },
  examples: [{ args: [], expected: "3,2", label: "入力なし" }],
  run(_args, _choiceId, t) {
    let x = 1;
    t.step(1, { x });
    let y = 2;
    t.step(2, { x, y });
    let z = 3;
    t.step(3, { x, y, z });
    x = y;
    t.step(4, { x, y, z });
    y = z;
    t.step(5, { x, y, z });
    z = x;
    t.step(6, { x, y, z });
    const out = `${y},${z}`;
    t.step(7, { 出力: out });
    return out;
  },
  // 独立した計算：最後に x は元の y、y は元の z、z は「新しい x」= 元の y
  oracle: () => {
    const [, y0, z0] = [1, 2, 3];
    return `${z0},${y0}`;
  },
};
