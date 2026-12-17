// 「一緒に解く」流れのルール。画面に依存しない純粋な関数だけを置く。
// AIは使わない：同じ問題・同じ記録なら、誰がいつ解いても同じ質問とヒントが出る。

import { MISTAKE_LABEL, type MistakeTag } from "./mistakes";
import { sameValue } from "./tracer";
import { verifyAll } from "./verify";
import type { Problem, TraceStep, Value, Vars } from "./types";

/** トレース中に利用者に聞く質問。答えは数か true / false だけ（電車で数字キーだけで答えられるように）。 */
export type TraceQuestion = {
  /** trace の何番目（0始まり）で聞くか */
  stepIndex: number;
  line: number;
  /** 聞く変数名（例："x"、"【a】"、"x ≠ y"） */
  target: string;
  expected: number | boolean;
  /** この行を実行する前の、同じ変数の値（苦手タグの判定に使う） */
  before?: Value;
  /** 繰返しの変数か */
  loopCounter: boolean;
};

const LOOP_VARS = new Set(["i", "j", "k"]);
const askable = (v: Value): v is number | boolean => typeof v === "number" || typeof v === "boolean";

/**
 * トレースの中から、聞く質問を選ぶ。
 * - その行で値が変わった変数を1つ選ぶ（その行で代入される変数を優先）
 * - 「何行目のどの変数を聞くか」を1つの枠とみなし、ループの1周目で聞いた枠は2周目以降も同じものを聞く。
 *   （1周目は i を聞いたのに 2周目は別の変数、とならないように）
 * - 多すぎるときは、間引くのではなく「何周目まで聞くか」を減らす。それ以降の周は自分で追う。
 */
export function pickQuestions(p: Problem, trace: TraceStep[], max = 10): TraceQuestion[] {
  const all: TraceQuestion[] = [];
  const latest: Vars = {};
  // 行ごとに、最初に聞いた変数を覚えておく。同じ行に戻ってきたら（ループの次の周）同じ変数を聞く。
  // 値が変わらない周（0 を足すだけ、など）でも聞く。「変わらない」と答えるのも大事な練習なので。
  const slotByLine = new Map<number, string>();
  trace.forEach((s, stepIndex) => {
    const code = p.code[s.line - 1] ?? "";
    // 関数の宣言の行（引数を受け取るだけ）は聞かない。例で与えた値をなぞるだけになるため
    if (code.trim().startsWith("○")) {
      Object.assign(latest, s.vars);
      return;
    }
    const fixed = slotByLine.get(s.line);
    if (fixed !== undefined) {
      const v = s.vars[fixed];
      if (v !== undefined && askable(v)) {
        all.push({ stepIndex, line: s.line, target: fixed, expected: v, before: latest[fixed], loopCounter: LOOP_VARS.has(fixed) });
      }
      Object.assign(latest, s.vars);
      return;
    }
    const entries = Object.entries(s.vars).sort(([a], [b]) => Number(code.includes(`${b} ←`)) - Number(code.includes(`${a} ←`)));
    for (const [target, v] of entries) {
      if (!askable(v)) continue;
      const changed = !(target in latest) || !sameValue(latest[target]!, v);
      // その行で代入している変数は、値が変わらなくても聞く（例：result ← result ＋ 0）
      const assignedHere = code.includes(`${target} ←`);
      if (!changed && !assignedHere) continue;
      all.push({ stepIndex, line: s.line, target, expected: v, before: latest[target], loopCounter: LOOP_VARS.has(target) });
      slotByLine.set(s.line, target);
      break;
    }
    Object.assign(latest, s.vars);
  });
  if (all.length <= max) return all;

  // 枠（行と変数の組）ごとに、何回目に出てきたかを数える
  const slotOf = (q: TraceQuestion) => `${q.line}|${q.target}`;
  const nth = new Map<TraceQuestion, number>();
  const counts = new Map<string, number>();
  for (const q of all) {
    const c = (counts.get(slotOf(q)) ?? 0) + 1;
    counts.set(slotOf(q), c);
    nth.set(q, c);
  }
  // 何周目まで聞くか（K）を、質問数が max 以内に収まる一番大きい値にする
  const total = (k: number) => [...counts.values()].reduce((n, c) => n + Math.min(c, k), 0);
  let k = 1;
  while (total(k + 1) <= max && k < Math.max(...counts.values())) k++;
  let picked = all.filter((q) => nth.get(q)! <= k);
  // まだ余裕があれば、次の周の質問を足す。ループの変数（i など）を先に足して、周ごとの変化を追えるようにする
  const extra = all
    .filter((q) => nth.get(q) === k + 1)
    .sort((a, b) => Number(b.loopCounter) - Number(a.loopCounter) || a.stepIndex - b.stepIndex);
  for (const q of extra) {
    if (picked.length >= max) break;
    picked.push(q);
  }
  picked.sort((a, b) => a.stepIndex - b.stepIndex);
  if (picked.length > max) {
    // 1周ずつでも多すぎるときは、最初の枠から順に取り、最後の質問（たいてい return）は必ず残す
    const last = picked[picked.length - 1]!;
    picked = [...picked.slice(0, max - 1), last];
  }
  return picked;
}

/** ある時点までに出てきた変数の最新の値（変数の箱の表示に使う）。 */
export function varsUntil(trace: TraceStep[], stepIndex: number): Vars {
  const out: Vars = {};
  for (let i = 0; i <= stepIndex && i < trace.length; i++) Object.assign(out, trace[i]!.vars);
  return out;
}

/** 質問の文面（テンプレート）。 */
export function questionText(q: TraceQuestion): string {
  if (typeof q.expected === "boolean") return `${q.line}行目の「${q.target}」は、成り立つ？`;
  if (q.target === "return") return `${q.line}行目で返す値は？`;
  return `${q.line}行目を実行したあと、${q.target} の箱の中身は？`;
}

/** ヒントの文面。1回目は行の読み方、2回目以降は苦手タグに合わせる。 */
export function hintFor(p: Problem, q: TraceQuestion, tags: MistakeTag[], attempt: number): string {
  const code = (p.code[q.line - 1] ?? "").trim();
  if (attempt <= 1) return `${q.line}行目「${code}」を、いまの変数の箱の値で計算してみよう。`;
  if (typeof q.expected === "boolean" || tags.includes("condition_flip")) {
    return "条件の両側に、いまの箱の値を入れて比べてみよう。成り立てば「はい」、成り立たなければ「いいえ」。";
  }
  if (tags.includes("overwrite")) return `この行で ${q.target} の箱の中身が書き換わるよ。← の右側を計算した値が、新しい中身になる。`;
  if (tags.includes("loop_boundary")) return `繰返しの行では、${q.target} は 1 ずつ増えていく。1つ前の周の ${q.target} を見てみよう。`;
  if (tags.includes("index_offset")) return "配列の番号は 1 から始まるよ。箱の上の番号と、添字の変数の値を見比べよう。";
  return `${q.line}行目の ← の右側だけを、紙に書くつもりで1つずつ計算してみよう。`;
}

/**
 * 残っている選択肢を、まだ区別できる例を探す（from 番目以降）。
 * 見つからなければ null（＝もう1つに絞れている、または区別できない）。
 */
export function splittingExample(p: Problem, remaining: string[], from: number): number | null {
  const verdicts = verifyAll(p).filter((v) => remaining.includes(v.choiceId));
  for (let e = from; e < p.examples.length; e++) {
    const results = verdicts.map((v) => v.matches[e]);
    if (results.some((r) => r) && results.some((r) => !r)) return e;
  }
  return null;
}

/** 攻略カードの候補になる「決め手の瞬間」。 */
export type Moment = { id: string; label: string; scene: string; action: string; result: string };

export type SessionFacts = {
  mistakes: { line: number; target: string; tags: MistakeTag[] }[];
  removed: { choiceId: string; exampleIndex: number }[];
  usedExamples: number[];
};

export function momentsFor(p: Problem, f: SessionFacts): Moment[] {
  const out: Moment[] = [];
  const answerText = (p.choices[p.answer] ?? []).join(" / ").replaceAll("\n", " / ");

  if (p.format === "fill" && f.removed.length > 0) {
    const ex = p.examples[0]!;
    out.push({
      id: "trial",
      label: `選択肢を当てはめて回し、${f.removed.length}個消せた`,
      scene: "空欄に入る選択肢を絞る場面",
      action: `小さい例（${ex.label}）で、選択肢を1つずつ当てはめて実行した`,
      result: `期待どおりの値にならない選択肢を消して、${p.answer}（${answerText}）が残った`,
    });
  }
  if (f.usedExamples.some((e) => e > 0)) {
    const e = Math.max(...f.usedExamples);
    out.push({
      id: "second-example",
      label: "1つ目の例では絞りきれず、別の例で試した",
      scene: "1つ目の例では、複数の選択肢が同じ値を返す場面",
      action: `別の例（${p.examples[e]!.label}）でも試した`,
      result: "例を変えたら合わない選択肢が出てきて、1つに絞れた",
    });
  }
  const m = f.mistakes[0];
  if (m) {
    const tag = m.tags[0] ?? "other";
    const reason = tag === "other" ? "" : `（${MISTAKE_LABEL[tag]}）`;
    out.push({
      id: "mistake",
      label: `${m.line}行目の ${m.target} でつまずいた${reason}`,
      scene: `${m.line}行目「${(p.code[m.line - 1] ?? "").trim()}」で ${m.target} を追う場面`,
      action: tag === "other" ? "変数の箱の値を見直して、計算し直した" : `つまずいた理由は「${MISTAKE_LABEL[tag]}」。変数の箱の値を見直して、計算し直した`,
      result: "次からは、この形の行で箱の中身を書き換えてから先に進む",
    });
  }
  if (out.length === 0) {
    out.push({
      id: "clean",
      label: "最後まで迷わず追えた",
      scene: `${p.title}を1行ずつ追う場面`,
      action: "変数の箱の値を1行ごとに更新しながら追った",
      result: "最後まで迷わずに答えにたどり着けた",
    });
  }
  return out;
}

/** 解いた記録を表示用に数えるための小さな型。 */
export type Score = { asked: number; correctFirstTry: number; hints: number };

/** トレースの1ステップを「x = 3、【a】 = true」のような短い文にする（振り返り用）。 */
export function stepSummary(vars: Vars): string {
  return Object.entries(vars)
    .map(([k, v]) => `${k} = ${formatValue(v)}`)
    .join("、");
}

export function formatValue(v: Value | undefined): string {
  if (v === undefined) return "";
  if (v === null) return "未定義";
  if (typeof v === "string") return `"${v}"`;
  if (Array.isArray(v)) return `{${v.map((x) => formatValue(x)).join(", ")}}`;
  return String(v);
}

/**
 * そのステップで「起きたこと」だけを短い文にする。
 * 値が変わった変数と、条件・空欄（x ≠ y や【b】など、変数名でないもの）だけを出す。
 */
export function stepChange(trace: TraceStep[], i: number): string {
  const step = trace[i];
  if (!step) return "";
  const prev = i > 0 ? varsUntil(trace, i - 1) : {};
  const keys = Object.keys(step.vars).filter((k) => !/^[A-Za-z_]\w*$/.test(k) || k === "return" || !(k in prev) || !sameValue(prev[k]!, step.vars[k]!));
  const picked: Vars = {};
  for (const k of keys) picked[k] = step.vars[k]!;
  return keys.length ? stepSummary(picked) : "（変化なし）";
}

/** 2つのトレースを並べたときの1行分。 */
export type CompareRow = { index: number; a?: TraceStep; b?: TraceStep; same: boolean };

/**
 * 2つの選択肢のトレースを、実行した順に並べる。
 * diffIndex は最初に動きが分かれた行（同じ行番号・同じ値でなくなった最初の位置）。
 */
export function compareTraces(a: TraceStep[], b: TraceStep[]): { rows: CompareRow[]; diffIndex: number | null } {
  const n = Math.max(a.length, b.length);
  const rows: CompareRow[] = [];
  let diffIndex: number | null = null;
  for (let i = 0; i < n; i++) {
    const x = a[i];
    const y = b[i];
    const same = !!x && !!y && x.line === y.line && sameValue(x.vars, y.vars);
    if (!same && diffIndex === null) diffIndex = i;
    rows.push({ index: i, a: x, b: y, same });
  }
  return { rows, diffIndex };
}
