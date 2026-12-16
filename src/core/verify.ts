import { Tracer, sameValue, type RunResult } from "./tracer";
import type { Example, Problem, Value } from "./types";

export type ChoiceRun = RunResult & {
  /** 実行が途中で止まった場合の理由（配列の範囲外など）。誤りの選択肢では起こりうる */
  error?: string;
};

export function runChoice(p: Problem, ex: Example, choiceId: string): ChoiceRun {
  const t = new Tracer();
  try {
    const returnValue = p.run(structuredClone(ex.args), choiceId, t);
    return { choiceId, returnValue, trace: t.steps };
  } catch (e) {
    return { choiceId, returnValue: null, trace: t.steps, error: (e as Error).message };
  }
}

export type ChoiceVerdict = {
  choiceId: string;
  /** 例ごとに、期待どおりの値が返ったか */
  matches: boolean[];
  /** 最初に期待値と合わなかった例の番号（全部合えば null） */
  firstFailingExample: number | null;
};

/** 全選択肢 × 全例を実行して、合う・合わないを返す。 */
/** run の戻り値から、問われている値を取り出す。 */
export function answerOf(p: Problem, r: ChoiceRun): Value {
  return p.ask ? p.ask(r.returnValue) : r.returnValue;
}

export function verifyAll(p: Problem): ChoiceVerdict[] {
  return Object.keys(p.choices).map((choiceId) => {
    const matches = p.examples.map((ex) => {
      if (p.format === "value") {
        // 値を答える形式：プログラムの結果と、選択肢が表す値を比べる
        const r = runChoice(p, ex, p.answer);
        return !r.error && sameValue(answerOf(p, r), ex.expected) && sameValue(p.choiceValues?.[choiceId] ?? null, ex.expected);
      }
      const r = runChoice(p, ex, choiceId);
      return !r.error && sameValue(answerOf(p, r), ex.expected);
    });
    const idx = matches.indexOf(false);
    return { choiceId, matches, firstFailingExample: idx === -1 ? null : idx };
  });
}

export type ProblemCheck = { ok: boolean; errors: string[] };

/**
 * 問題データが「出してよい問題」かを確かめる。
 * 画面に出すのは、これが ok の問題だけ（設計の前提：検証を通っていない問題は出さない）。
 */
export function checkProblem(p: Problem): ProblemCheck {
  const errors: string[] = [];

  if (!p.source.label || !p.source.url) errors.push("出典がない");
  if (!(p.answer in p.choices)) errors.push(`正解 ${p.answer} が解答群にない`);
  if (p.examples.length === 0) errors.push("具体例がない");
  if (p.format === "value") {
    const missing = Object.keys(p.choices).filter((id) => !(id in (p.choiceValues ?? {})));
    if (missing.length) errors.push(`choiceValues に ${missing.join("・")} がない`);
  }
  if (p.purpose.answer < 0 || p.purpose.answer >= p.purpose.options.length) errors.push("目的の3択の正解が範囲外");

  for (const [i, ex] of p.examples.entries()) {
    if (!sameValue(p.oracle(structuredClone(ex.args)), ex.expected)) {
      errors.push(`例${i + 1}（${ex.label}）の expected が oracle と合わない`);
    }
  }

  const verdicts = verifyAll(p);
  const passing = verdicts.filter((v) => v.firstFailingExample === null).map((v) => v.choiceId);
  if (passing.length !== 1 || passing[0] !== p.answer) {
    errors.push(`全部の例で合う選択肢が「${passing.join("・") || "なし"}」（正解 ${p.answer} だけであるべき）`);
  }

  for (const id of Object.keys(p.choices)) {
    for (const ex of p.examples) {
      const r = runChoice(p, ex, id);
      if (r.error && id === p.answer) errors.push(`正解${id}・例「${ex.label}」の実行でエラー: ${r.error}`);
      const bad = r.trace.find((s) => s.line < 1 || s.line > p.code.length);
      if (bad) errors.push(`選択肢${id}のトレースに存在しない行 ${bad.line} がある`);
    }
  }

  return { ok: errors.length === 0, errors };
}
