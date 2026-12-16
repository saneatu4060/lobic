// 擬似言語の書き写しで使う小さな道具。
// 配列の要素番号は1始まりなので、0始まりへの変換はここ1か所に閉じ込める。

export class PseudoError extends Error {}

/** a[i]（1始まり）。範囲外は擬似言語として誤りなので例外にする。 */
export function at<T>(a: T[], i: number): T {
  if (!Number.isInteger(i) || i < 1 || i > a.length) {
    throw new PseudoError(`要素番号 ${i} は範囲外です（要素数 ${a.length}）`);
  }
  return a[i - 1] as T;
}

/** a[i] ← v（1始まり） */
export function setAt<T>(a: T[], i: number, v: T): void {
  at(a, i); // 範囲チェック
  a[i - 1] = v;
}

/** 二次元配列 m[r, c]（1始まり） */
export function at2<T>(m: T[][], r: number, c: number): T {
  return at(at(m, r), c);
}

/** m[r, c] ← v（1始まり） */
export function setAt2<T>(m: T[][], r: number, c: number, v: T): void {
  setAt(at(m, r), c, v);
}

/** {n行m列の v} */
export function matrix<T>(rows: number, cols: number, v: T): T[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => v));
}

/** 整数の割り算の「商」（擬似言語の ÷ を整数型どうしで使う場合） */
export function quot(a: number, b: number): number {
  if (b === 0) throw new PseudoError("0 で割りました");
  return Math.trunc(a / b);
}

/** 整数の割り算の「余り」（mod） */
export function mod(a: number, b: number): number {
  if (b === 0) throw new PseudoError("0 で割りました");
  return a % b;
}

/** 文字列の i 文字目（1始まり） */
export function charAt(s: string, i: number): string {
  return at([...s], i);
}
