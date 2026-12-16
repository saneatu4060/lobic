import { describe, expect, it } from "vitest";
import { MemoryLogStore, countMistakes, exportLog, type LogEvent } from "../src/core/log";
import { classifyMistake, type MistakeTag } from "../src/core/mistakes";

describe("classifyMistake", () => {
  it("正解なら空", () => {
    expect(classifyMistake(7, 7)).toEqual([]);
  });
  it("代入前の値のまま答えたら「上書きを忘れた」", () => {
    expect(classifyMistake(7, 3, { before: 3 })).toEqual(["overwrite"]);
  });
  it("隣の要素の値を答えたら「配列の番号がずれた」", () => {
    expect(classifyMistake(7, 2, { neighbors: [3, 2] })).toEqual(["index_offset"]);
  });
  it("繰返しの変数が1ずれたら「ループの回数がずれた」", () => {
    expect(classifyMistake(3, 4, { loopCounter: true })).toEqual(["loop_boundary"]);
  });
  it("true / false を逆にしたら「条件の結果を逆にした」", () => {
    expect(classifyMistake(true, false)).toEqual(["condition_flip"]);
  });
  it("どれにも当てはまらなければ other", () => {
    expect(classifyMistake(7, 100, { before: 3 })).toEqual(["other"]);
  });
});

describe("学習記録", () => {
  const base = { v: 1 as const, at: "2026-12-15T00:00:00Z", sessionId: "s1", problemId: "r06-q1", stage: 1 };

  it("苦手のタグを数え、JSONに書き出せる", async () => {
    const store = new MemoryLogStore();
    const ev = (tags: MistakeTag[]): LogEvent => ({
      ...base,
      type: "trace_answer",
      step: 1,
      line: 6,
      target: "x",
      expected: 7,
      given: 3,
      correct: false,
      ms: 4000,
      tags,
    });
    await store.append(ev(["overwrite"]));
    await store.append(ev(["overwrite", "index_offset"]));
    expect(countMistakes(await store.all())).toEqual({ overwrite: 2, index_offset: 1 });
    const json = JSON.parse(await exportLog(store));
    expect(json.app).toBe("LoBic");
    expect(json.events).toHaveLength(2);
  });
});
