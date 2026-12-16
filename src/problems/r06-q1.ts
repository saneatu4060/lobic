import type { Problem } from "../core/types";

const x = (args: unknown[]) => args as [number, number, number];

const conditions: Record<string, (x: number, y: number, z: number) => boolean> = {
  ア: (x, y) => x > y,
  イ: (x, y, z) => x > y && x > z,
  ウ: (x, y, z) => x > y && y > z,
  エ: (x, _y, z) => x > z,
  オ: (x, y, z) => x > z && z > y,
  カ: (_x, y, z) => z > y,
};

export const r06q1: Problem = {
  id: "r06-q1",
  kind: "ipa",
  title: "3つの整数の最大値",
  stage: 1,
  format: "fill",
  source: {
    label: "令和6年度 基本情報技術者試験 科目B 公開問題 問1",
    url: "https://www.ipa.go.jp/shiken/mondai-kaiotu/sg_fe/koukai/eid2eo0000007g1d-att/2024r06_fe_kamoku_b_qs.pdf",
  },
  modified: true,
  description: ["関数 maximum は，異なる三つの整数を引数で受け取り，そのうちの最大値を返す。"],
  code: [
    "○整数型: maximum(整数型: x, 整数型: y, 整数型: z)", // 1
    "  if (【a】)", //                                        2
    "    return x", //                                        3
    "  elseif (y ＞ z)", //                                   4
    "    return y", //                                        5
    "  else", //                                              6
    "    return z", //                                        7
    "  endif", //                                             8
  ],
  blanks: ["a"],
  choices: {
    ア: ["x ＞ y"],
    イ: ["x ＞ y and x ＞ z"],
    ウ: ["x ＞ y and y ＞ z"],
    エ: ["x ＞ z"],
    オ: ["x ＞ z and z ＞ y"],
    カ: ["z ＞ y"],
  },
  answer: "イ",
  purpose: {
    options: ["3つのうち いちばん大きい値を返す", "3つの合計を返す", "3つを大きい順に並べ替える"],
    answer: 0,
  },
  examples: [
    // メインの例。ア と カ がここで合わなくなる
    { args: [2, 1, 3], expected: 3, label: "x = 2, y = 1, z = 3" },
    { args: [2, 3, 1], expected: 3, label: "x = 2, y = 3, z = 1" }, // エ が合わない
    { args: [3, 1, 2], expected: 3, label: "x = 3, y = 1, z = 2" }, // ウ が合わない
    { args: [3, 2, 1], expected: 3, label: "x = 3, y = 2, z = 1" }, // オ が合わない
  ],
  run(args, choiceId, t) {
    const [xv, y, z] = x(args);
    const cond = conditions[choiceId];
    if (!cond) throw new Error(`選択肢 ${choiceId} がない`);
    t.step(1, { x: xv, y, z });
    const c1 = cond(xv, y, z);
    t.step(2, { x: xv, y, z, "【a】": c1 });
    if (c1) {
      t.step(3, { return: xv });
      return xv;
    }
    const c2 = y > z;
    t.step(4, { x: xv, y, z, "y ＞ z": c2 });
    if (c2) {
      t.step(5, { return: y });
      return y;
    }
    t.step(7, { return: z });
    return z;
  },
  oracle: (args) => Math.max(...x(args)),
};
