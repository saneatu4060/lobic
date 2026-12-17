import { charAt } from "../core/pseudo";
import type { Problem } from "../core/types";

const int = (c: string): number => {
  if (c === "0") return 0;
  if (c === "1") return 1;
  throw new Error(`int に "0" "1" 以外の文字 "${c}" が渡された`);
};

// 選択肢ごとの「result ← 【a】」の右辺
const rhs: Record<string, (result: number, binary: string, length: number, i: number) => number> = {
  ア: (r, b, len, i) => r + int(charAt(b, len - i + 1)),
  イ: (r, b, _len, i) => r + int(charAt(b, i)),
  ウ: (r, b, len, i) => r * 2 + int(charAt(b, len - i + 1)),
  エ: (r, b, _len, i) => r * 2 + int(charAt(b, i)),
};

export const r06q2: Problem = {
  id: "r06-q2",
  kind: "ipa",
  title: "2進数の文字列を整数に変換",
  stage: 2,
  format: "fill",
  source: {
    label: "令和6年度 基本情報技術者試験 科目B 公開問題 問2",
    url: "https://www.ipa.go.jp/shiken/mondai-kaiotu/sg_fe/koukai/eid2eo0000007g1d-att/2024r06_fe_kamoku_b_qs.pdf",
  },
  modified: true,
  description: [
    "関数 convDecimal は，引数として与えられた，“0”と“1”だけから成る，1 文字以上の文字列を，符号なしの 2 進数と解釈したときの整数値を返す。例えば，引数として“10010”を与えると 18 が返る。",
    "関数 convDecimal が利用する関数 int は，引数で与えられた文字が“0”なら整数値 0 を返し，“1”なら整数値 1 を返す。",
  ],
  code: [
    "○整数型: convDecimal(文字列型: binary)", //      1
    "  整数型: i, length, result ← 0", //               2
    "  length ← binaryの文字数", //                     3
    "  for (i を 1 から length まで 1 ずつ増やす)", //   4
    "    result ← 【a】", //                            5
    "  endfor", //                                      6
    "  return result", //                               7
  ],
  blanks: ["a"],
  choices: {
    ア: ["result ＋ int(binary の (length － i ＋ 1)文字目の文字)"],
    イ: ["result ＋ int(binary の i文字目の文字)"],
    ウ: ["result × 2 ＋ int(binary の (length － i ＋ 1)文字目の文字)"],
    エ: ["result × 2 ＋ int(binary の i文字目の文字)"],
  },
  answer: "エ",
  purpose: {
    options: ["2進数の文字列を、10進数の数に直す", "文字列の中の 1 の数を数える", "文字列を逆の順番に並べ替える"],
    answer: 0,
  },
  examples: [
    // メインの例（ループ3周で追える長さ）。ア・イ・ウ すべて合わなくなる
    { args: ["110"], expected: 6, label: "binary = \"110\"" },
    { args: ["10010"], expected: 18, label: "binary = \"10010\"（問題文の例）" },
  ],
  run(args, choiceId, t) {
    const binary = args[0] as string;
    const f = rhs[choiceId];
    if (!f) throw new Error(`選択肢 ${choiceId} がない`);
    let result = 0;
    t.step(2, { result });
    const length = [...binary].length;
    t.step(3, { length });
    for (let i = 1; i <= length; i++) {
      t.step(4, { i, length, result });
      result = f(result, binary, length, i);
      t.step(5, { i, result });
    }
    t.step(7, { return: result });
    return result;
  },
  oracle: (args) => parseInt(args[0] as string, 2),
};
