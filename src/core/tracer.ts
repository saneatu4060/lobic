import type { TraceStep, Value, Vars } from "./types";

/** 無限ループの打ち切り。科目Bの問題はこれで十分足りる。 */
export const STEP_LIMIT = 10_000;

export class TraceLimitError extends Error {
  constructor(public readonly line: number) {
    super(`実行ステップが ${STEP_LIMIT} を超えました（${line}行目）`);
  }
}

/** 問題の run() から呼ばれ、1行ごとの状態を記録する。 */
export class Tracer {
  readonly steps: TraceStep[] = [];

  step(line: number, vars: Vars, note?: string): void {
    if (this.steps.length >= STEP_LIMIT) throw new TraceLimitError(line);
    // 配列を参照のまま記録すると、あとの代入で過去の記録まで書き換わるのでコピーする
    this.steps.push({ step: this.steps.length + 1, line, vars: structuredClone(vars), note });
  }
}

/** 選択肢を入れて実行した結果。 */
export type RunResult = {
  choiceId: string;
  returnValue: Value;
  trace: TraceStep[];
};

/** 2つの値が等しいか（配列は中身で比べる）。 */
export function sameValue(a: Value | Vars, b: Value | Vars): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * 2つのトレースが最初に分かれたステップ（「ここで分かれた」）を返す。
 * 同じなら null。
 */
export function firstDiff(a: TraceStep[], b: TraceStep[]): { index: number; a?: TraceStep; b?: TraceStep } | null {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i];
    const y = b[i];
    if (!x || !y || x.line !== y.line || !sameValue(x.vars, y.vars)) {
      return { index: i, a: x, b: y };
    }
  }
  return null;
}
