import type { MistakeTag } from "./mistakes";
import type { Value } from "./types";

/**
 * 学習記録。画面の状態ではなく「起きたこと」を1件ずつ追記するログ。
 * - 端末の中（IndexedDB）にだけ保存する。外に送るAPIは作らない（設計の前提）
 * - 利用者は「記録を書き出す」で JSON ファイルにできる
 * - 形を変えるときは v を上げ、古い記録も読めるようにする
 */
export const LOG_VERSION = 1 as const;

type Base = {
  v: typeof LOG_VERSION;
  at: string; // ISO 8601
  sessionId: string;
  problemId: string;
  stage: number;
};

export type LogEvent = Base &
  (
    | { type: "session_start" }
    | { type: "purpose_answer"; given: number; correct: boolean }
    | { type: "expect_answer"; expected: Value; given: Value; correct: boolean }
    | {
        type: "trace_answer";
        /** トレースの何ステップ目か */
        step: number;
        line: number;
        /** 問うた変数名 */
        target: string;
        expected: Value;
        given: Value;
        correct: boolean;
        /** 答えるまでの時間（ミリ秒） */
        ms: number;
        tags: MistakeTag[];
      }
    | { type: "hint"; step: number; line: number; hintId: string }
    | { type: "choice_removed"; choiceId: string; exampleIndex: number; diffLine: number | null }
    | { type: "final_answer"; choiceId: string; correct: boolean }
    | { type: "card_saved"; cardId: string; momentStep: number }
    | { type: "session_end"; completed: boolean }
  );

/** 保存先の差し替えができるようにする（テストはメモリ、アプリは IndexedDB）。 */
export interface LogStore {
  append(e: LogEvent): Promise<void>;
  all(): Promise<LogEvent[]>;
}

export class MemoryLogStore implements LogStore {
  private events: LogEvent[] = [];
  async append(e: LogEvent) {
    this.events.push(e);
  }
  async all() {
    return [...this.events];
  }
}

/** 「記録を書き出す」ボタンで渡す JSON。個人を特定する情報は入れない。 */
export async function exportLog(store: LogStore): Promise<string> {
  const events = await store.all();
  return JSON.stringify({ app: "LoBic", version: LOG_VERSION, exportedAt: new Date().toISOString(), events }, null, 2);
}

/** 苦手のタグを数える（あとでヒントや質問の出し方を変えるのに使う）。 */
export function countMistakes(events: LogEvent[]): Partial<Record<MistakeTag, number>> {
  const out: Partial<Record<MistakeTag, number>> = {};
  for (const e of events) {
    if (e.type !== "trace_answer") continue;
    for (const tag of e.tags) out[tag] = (out[tag] ?? 0) + 1;
  }
  return out;
}
