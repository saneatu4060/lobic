import { describe, expect, it } from "vitest";
import { sameValue } from "../src/core/tracer";
import { answerOf, checkProblem, runChoice, verifyAll } from "../src/core/verify";
import { problems } from "../src/problems";

describe.each(problems.map((p) => [p.id, p] as const))("%s", (_id, p) => {
  it("出してよい問題である（出典あり・正解がちょうど1つ・公式の正解と一致）", () => {
    expect(checkProblem(p)).toEqual({ ok: true, errors: [] });
  });

  it("正解の選択肢は、すべての例で期待どおりの値を返す", () => {
    for (const ex of p.examples) {
      const r = runChoice(p, ex, p.answer);
      expect(r.error).toBeUndefined();
      expect(sameValue(answerOf(p, r), ex.expected)).toBe(true);
    }
  });

  it("誤りの選択肢は、どれかの例で必ず合わなくなる", () => {
    for (const v of verifyAll(p)) {
      if (v.choiceId === p.answer) continue;
      expect(v.firstFailingExample, `選択肢${v.choiceId}`).not.toBeNull();
    }
  });

  it("メインの例のトレース（正解）は変わっていない", () => {
    const r = runChoice(p, p.examples[0]!, p.answer);
    expect(r.trace).toMatchSnapshot();
  });
});
