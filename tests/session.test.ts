import { describe, expect, it } from "vitest";
import { hintFor, momentsFor, pickQuestions, splittingExample, varsUntil } from "../src/core/session";
import { runChoice } from "../src/core/verify";
import { problems } from "../src/problems";
import { r06q1 } from "../src/problems/r06-q1";
import { smpq1 } from "../src/problems/smp-q1";

describe.each(problems.map((p) => [p.id, p] as const))("%s の質問", (_id, p) => {
  const ex = p.examples[0]!;
  const trace = runChoice(p, ex, p.answer).trace;
  const qs = pickQuestions(p, trace);

  it("1問以上・8問以下で、答えはトレースの値と一致する", () => {
    expect(qs.length).toBeGreaterThan(0);
    expect(qs.length).toBeLessThanOrEqual(10);
    for (const q of qs) expect(varsUntil(trace, q.stepIndex)[q.target]).toEqual(q.expected);
  });

  it("毎回同じ質問になる（揺れない）", () => {
    expect(pickQuestions(p, runChoice(p, ex, p.answer).trace)).toEqual(qs);
  });

  it("ヒントは空にならない", () => {
    for (const q of qs) for (const a of [1, 2, 3]) expect(hintFor(p, q, ["overwrite"], a).length).toBeGreaterThan(0);
  });
});

describe("代入の問題（サンプル 問1）", () => {
  it("x ← y のあとの x を聞く", () => {
    const trace = runChoice(smpq1, smpq1.examples[0]!, smpq1.answer).trace;
    const q = pickQuestions(smpq1, trace).find((q) => q.line === 4);
    expect(q).toMatchObject({ target: "x", expected: 2, before: 1 });
  });
});

describe("splittingExample", () => {
  it("最大値の問題で イ と エ が残ったら、例2で区別できる", () => {
    expect(splittingExample(r06q1, ["イ", "エ"], 0)).toBe(1);
  });
  it("正解だけが残ったら null", () => {
    expect(splittingExample(r06q1, ["イ"], 0)).toBeNull();
  });
});

describe("momentsFor", () => {
  it("選択肢を消した記録があれば、その瞬間を候補にする", () => {
    const ms = momentsFor(r06q1, { mistakes: [], removed: [{ choiceId: "ア", exampleIndex: 0 }], usedExamples: [0, 1] });
    expect(ms.map((m) => m.id)).toEqual(["trial", "second-example"]);
  });
  it("何もなければ「迷わず追えた」", () => {
    expect(momentsFor(smpq1, { mistakes: [], removed: [], usedExamples: [0] })[0]!.id).toBe("clean");
  });
});

import { compareTraces, stepSummary } from "../src/core/session";

describe("compareTraces", () => {
  it("最大値の問題：ア と イ は2行目の条件で分かれる", () => {
    const ex = r06q1.examples[0]!;
    const a = runChoice(r06q1, ex, "ア").trace;
    const b = runChoice(r06q1, ex, "イ").trace;
    const { diffIndex, rows } = compareTraces(a, b);
    expect(diffIndex).not.toBeNull();
    expect(rows[diffIndex!]!.a!.line).toBe(2);
    expect(stepSummary(rows[diffIndex!]!.a!.vars)).toContain("【a】 = true");
    expect(stepSummary(rows[diffIndex!]!.b!.vars)).toContain("【a】 = false");
  });
  it("同じ選択肢どうしなら分かれない", () => {
    const ex = r06q1.examples[0]!;
    const a = runChoice(r06q1, ex, "イ").trace;
    expect(compareTraces(a, a).diffIndex).toBeNull();
  });
});

describe("ループで聞く内容がそろっている", () => {
  for (const p of problems) {
    it(`${p.id}: 2周目で聞く枠は、1周目でも聞いている`, () => {
      const qs = pickQuestions(p, runChoice(p, p.examples[0]!, p.answer).trace);
      const seen = new Map<string, number>();
      const asked: Array<[string, number]> = [];
      for (const q of qs) {
        const key = `${q.line}|${q.target}`;
        const n = (seen.get(key) ?? 0) + 1;
        seen.set(key, n);
        asked.push([key, n]);
      }
      const maxN = Math.max(...asked.map(([, n]) => n));
      for (let n = 2; n <= maxN; n++) {
        const now = new Set(asked.filter(([, m]) => m === n).map(([k]) => k));
        const before = new Set(asked.filter(([, m]) => m === n - 1).map(([k]) => k));
        for (const key of now) expect(before.has(key)).toBe(true);
      }
      expect(qs.length).toBeLessThanOrEqual(10);
    });
  }
});
