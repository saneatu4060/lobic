import { sameValue } from "./tracer";
import type { Value } from "./types";

/**
 * 苦手のタグ。AIではなく、決まったルールで判定する（同じ間違いには必ず同じタグがつく）。
 * あとでユーザーごとに質問のしかたを変えるとき、このタグの数を使う。
 */
export type MistakeTag =
  | "overwrite" //       上書きを忘れた：代入前の古い値のまま答えた
  | "index_offset" //    添字ずれ：配列の1つ隣の要素の値を答えた
  | "loop_boundary" //   ループの境界：繰返しの変数を1つずれて答えた
  | "condition_flip" //  条件の取り違え：true / false を逆に答えた
  | "other"; //          上のどれにも当てはまらない

export const MISTAKE_LABEL: Record<MistakeTag, string> = {
  overwrite: "上書きを忘れた",
  index_offset: "配列の番号がずれた",
  loop_boundary: "ループの回数がずれた",
  condition_flip: "条件の結果を逆にした",
  other: "その他",
};

export type MistakeContext = {
  /** 同じ変数の、この行を実行する前の値 */
  before?: Value;
  /** 配列の要素を問う場合、正解の要素の1つ前・1つ後の値 */
  neighbors?: Value[];
  /** 繰返しの変数（i, j など）を問うているか */
  loopCounter?: boolean;
};

/** 間違えた答えに、苦手のタグをつける。正解なら空配列。 */
export function classifyMistake(expected: Value, given: Value, ctx: MistakeContext = {}): MistakeTag[] {
  if (sameValue(expected, given)) return [];
  const tags: MistakeTag[] = [];

  if (typeof expected === "boolean" && typeof given === "boolean") tags.push("condition_flip");
  if (ctx.before !== undefined && sameValue(ctx.before, given)) tags.push("overwrite");
  if (ctx.neighbors?.some((n) => sameValue(n, given))) tags.push("index_offset");
  if (ctx.loopCounter && typeof expected === "number" && typeof given === "number" && Math.abs(expected - given) === 1) {
    tags.push("loop_boundary");
  }

  return tags.length > 0 ? tags : ["other"];
}
