import { openDB, type IDBPDatabase } from "idb";
import type { LogEvent, LogStore } from "../core/log";

/** 攻略カード。端末の中だけに保存する。 */
export type Card = {
  id: string;
  at: string;
  problemId: string;
  problemTitle: string;
  scene: string;
  action: string;
  result: string;
  memo: string;
};

type Schema = {
  events: { key: number; value: LogEvent };
  cards: { key: string; value: Card };
};

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
function db() {
  dbp ??= openDB<Schema>("lobic", 1, {
    upgrade(d) {
      d.createObjectStore("events", { autoIncrement: true });
      d.createObjectStore("cards", { keyPath: "id" });
    },
  });
  return dbp;
}

/** 学習記録の保存先（IndexedDB）。外に送る処理はない。 */
export const idbLogStore: LogStore = {
  async append(e) {
    await (await db()).add("events", e);
  },
  async all() {
    return (await db()).getAll("events");
  },
};

export async function saveCard(c: Card) {
  await (await db()).put("cards", c);
}

export async function allCards(): Promise<Card[]> {
  const cards = await (await db()).getAll("cards");
  return cards.sort((a, b) => b.at.localeCompare(a.at));
}

/** 正解までたどり着いた問題のID */
export async function solvedIds(): Promise<Set<string>> {
  const events = await idbLogStore.all();
  return new Set(events.filter((e) => e.type === "final_answer" && e.correct).map((e) => e.problemId));
}

/** ブラウザに「この端末のデータを消さないで」と頼む（iPhoneの Safari 対策） */
export async function requestPersist() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // 対応していないブラウザでは何もしない
  }
}

export function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
