import { useEffect, useMemo, useRef, useState } from "react";
import { LOG_VERSION, type LogEvent } from "../core/log";
import { classifyMistake, type MistakeTag } from "../core/mistakes";
import { compareTraces, hintFor, stepChange, momentsFor, pickQuestions, questionText, splittingExample, varsUntil, type SessionFacts } from "../core/session";
import { sameValue } from "../core/tracer";
import type { Problem, Vars } from "../core/types";
import { answerOf, runChoice, verifyAll, type ChoiceRun } from "../core/verify";
import { CodeView, GraphView, Header, Keypad, MemoryView, Say, fmt } from "./parts";
import { idbLogStore, newId, saveCard } from "./storage";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type NewEvent = DistributiveOmit<LogEvent, "v" | "at" | "sessionId" | "problemId" | "stage">;

type Phase =
  | { k: "purpose" }
  | { k: "expect" }
  | { k: "pick" }
  | { k: "trace"; run: ChoiceRun; choiceId: string | null; exampleIndex: number }
  | { k: "tried"; run: ChoiceRun; choiceId: string; exampleIndex: number; matched: boolean }
  | { k: "compare"; a: string; b: string; back: "pick" | "tried" }
  | { k: "answer" }
  | { k: "decide"; choiceId: string }
  | { k: "card" }
  | { k: "done" };

type ChoiceState = "untried" | "pass" | "removed";

/** 試した選択肢の記録（振り返りに使う）。例ごとに残す。 */
type Tried = { choiceId: string; exampleIndex: number; run: ChoiceRun; matched: boolean; order: number };
const triedKey = (choiceId: string, exampleIndex: number) => `${exampleIndex}:${choiceId}`;

export function Solve({ problem: p, onExit, onNext }: { problem: Problem; onExit: (cleared: boolean) => void; onNext?: () => void }) {
  const sessionId = useRef(newId()).current;
  const [phase, setPhase] = useState<Phase>({ k: "purpose" });
  const [lastTried, setLastTried] = useState<Extract<Phase, { k: "tried" }> | null>(null);
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState({ asked: 0, firstTry: 0, hints: 0 });
  const [facts, setFacts] = useState<SessionFacts>({ mistakes: [], removed: [], usedExamples: [0] });
  const [cstate, setCstate] = useState<Record<string, ChoiceState>>(() => Object.fromEntries(Object.keys(p.choices).map((id) => [id, "untried"])));
  const [tried, setTried] = useState<Record<string, Tried>>({});
  const [exIdx, setExIdx] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const started = useRef(Date.now());
  const topRef = useRef<HTMLDivElement>(null);

  const log = (e: NewEvent) => {
    void idbLogStore.append({ v: LOG_VERSION, at: new Date().toISOString(), sessionId, problemId: p.id, stage: p.stage, ...e } as LogEvent);
  };
  useEffect(() => {
    log({ type: "session_start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 画面が切り替わったら、いちばん上から見せる
  useEffect(() => {
    if (phase.k !== "trace") topRef.current?.scrollIntoView({ block: "start" });
  }, [phase.k]);

  const ex = p.examples[exIdx]!;
  const choiceIds = Object.keys(p.choices);
  const fillsOf = (choiceId: string | null) =>
    choiceId ? Object.fromEntries(p.blanks.map((b, i) => [b, (p.choices[choiceId]?.[i] ?? "").replaceAll("\n", " ／ ")])) : undefined;

  /** いまの例で、最後に試した（choiceId 以外の）選択肢 */
  const previousTried = (exampleIndex: number, except: string | null): Tried | undefined =>
    Object.values(tried)
      .filter((t) => t.exampleIndex === exampleIndex && t.choiceId !== except)
      .sort((a, b) => b.order - a.order)[0];

  const startTrace = (choiceId: string | null, guided: boolean) => {
    const run = runChoice(p, ex, choiceId ?? p.answer);
    if (!guided || run.error) {
      finishTrace(run, choiceId, exIdx);
      return;
    }
    setPhase({ k: "trace", run, choiceId, exampleIndex: exIdx });
  };

  const finishTrace = (run: ChoiceRun, choiceId: string | null, exampleIndex: number) => {
    if (p.format === "value" || choiceId === null) {
      setPhase({ k: "answer" });
      return;
    }
    const matched = !run.error && sameValue(answerOf(p, run), p.examples[exampleIndex]!.expected);
    setCstate((s) => ({ ...s, [choiceId]: matched ? "pass" : "removed" }));
    setTried((t) => ({ ...t, [triedKey(choiceId, exampleIndex)]: { choiceId, exampleIndex, run, matched, order: Object.keys(t).length } }));
    if (!matched) {
      setFacts((f) => ({ ...f, removed: [...f.removed, { choiceId, exampleIndex }] }));
      log({ type: "choice_removed", choiceId, exampleIndex, diffLine: null });
    }
    const next = { k: "tried" as const, run, choiceId, exampleIndex, matched };
    setLastTried(next);
    setPhase(next);
  };

  const afterTried = () => {
    const remaining = choiceIds.filter((id) => cstate[id] !== "removed");
    const untried = remaining.filter((id) => cstate[id] === "untried");
    setNotice(null);
    if (untried.length > 0) return setPhase({ k: "pick" });
    if (remaining.length === 1) return setPhase({ k: "decide", choiceId: remaining[0]! });
    const s = splittingExample(p, remaining, exIdx + 1);
    if (s !== null) {
      setNotice(`例「${ex.label}」では ${remaining.join("・")} がどれも合った。別の例で試して区別しよう。`);
      setExIdx(s);
      setFacts((f) => ({ ...f, usedExamples: [...new Set([...f.usedExamples, s])] }));
      setCstate((st) => Object.fromEntries(Object.entries(st).map(([id, v]) => [id, v === "removed" ? v : "untried"])));
    }
    setPhase({ k: "pick" });
  };

  const decideFinal = (choiceId: string) => {
    const correct = choiceId === p.answer;
    log({ type: "final_answer", choiceId, correct });
    if (correct) return setPhase({ k: "card" });
    const v = verifyAll(p).find((x) => x.choiceId === choiceId);
    const e = v?.firstFailingExample ?? 0;
    setNotice(`惜しい！ ${choiceId} は「${p.examples[e]!.label}」で試すと、期待どおりの値にならないよ。実際に回して確かめてみよう。`);
    if (e !== exIdx) {
      setExIdx(e);
      setFacts((f) => ({ ...f, usedExamples: [...new Set([...f.usedExamples, e])] }));
    }
    setCstate((s) => ({ ...s, [choiceId]: "untried" }));
    setPhase({ k: "pick" });
  };

  const cleared = phase.k === "card" || phase.k === "done";
  const exit = () => onExit(cleared);

  // いまどのステップにいるか（上に常に表示する）
  const steps = p.format === "fill" ? ["目的", "期待値", "選択肢を試す", "決める", "カード"] : ["目的", "1行ずつ追う", "答えを選ぶ", "カード"];
  const stepIndex =
    p.format === "fill"
      ? { purpose: 0, expect: 1, pick: 2, trace: 2, tried: 2, compare: 2, decide: 3, answer: 3, card: 4, done: 4 }[phase.k]
      : { purpose: 0, expect: 0, pick: 1, trace: 1, tried: 1, compare: 1, decide: 2, answer: 2, card: 3, done: 3 }[phase.k];

  const triedHere = Object.values(tried)
    .filter((t) => t.exampleIndex === exIdx)
    .sort((a, b) => a.order - b.order);

  return (
    <div className="screen">
      <Header title={p.title} onBack={exit} backLabel="一覧" />
      <div ref={topRef} />
      <ol className="steps" aria-label="ステップ">
        {steps.map((label, i) => (
          <li key={label} className={i < stepIndex ? "step-done" : i === stepIndex ? "step-now" : undefined} aria-current={i === stepIndex ? "step" : undefined}>
            <span className="step-no">{i < stepIndex ? "✓" : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <main className="main">
        {phase.k !== "purpose" && phase.k !== "card" && phase.k !== "done" && <ProblemText key={phase.k} p={p} open={phase.k === "expect"} />}
        {phase.k === "purpose" && <Purpose p={p} log={log} onDone={() => setPhase(p.format === "fill" ? { k: "expect" } : { k: "trace", run: runChoice(p, ex, p.answer), choiceId: null, exampleIndex: 0 })} />}
        {phase.k === "expect" && <Expect p={p} log={log} onDone={() => setPhase({ k: "pick" })} />}
        {phase.k === "pick" && (
          <Pick
            p={p}
            exIdx={exIdx}
            cstate={cstate}
            tried={tried}
            notice={notice}
            onTry={startTrace}
            onDecide={decideFinal}
            onCompare={(a, b) => setPhase({ k: "compare", a, b, back: "pick" })}
          />
        )}
        {phase.k === "trace" && (
          <Trace
            key={`${phase.choiceId}-${phase.exampleIndex}`}
            p={p}
            run={phase.run}
            fills={fillsOf(phase.choiceId)}
            choiceId={phase.choiceId}
            exampleLabel={p.examples[phase.exampleIndex]!.label}
            exampleIndex={phase.exampleIndex}
            compareWith={phase.choiceId ? previousTried(phase.exampleIndex, phase.choiceId) : undefined}
            combo={combo}
            onAnswer={(q, given, attempt) => {
              const tags = classifyMistake(q.expected, given, { before: q.before, loopCounter: q.loopCounter });
              const correct = tags.length === 0;
              log({ type: "trace_answer", step: q.stepIndex + 1, line: q.line, target: q.target, expected: q.expected, given, correct, ms: Date.now() - started.current, tags });
              started.current = Date.now();
              if (attempt === 1) setScore((s) => ({ ...s, asked: s.asked + 1, firstTry: s.firstTry + (correct ? 1 : 0) }));
              if (correct) setCombo((c) => (attempt === 1 ? c + 1 : 0));
              else {
                setCombo(0);
                if (attempt === 1) setFacts((f) => ({ ...f, mistakes: [...f.mistakes, { line: q.line, target: q.target, tags }] }));
              }
              return tags;
            }}
            onHint={(q, id) => {
              setScore((s) => ({ ...s, hints: s.hints + 1 }));
              log({ type: "hint", step: q.stepIndex + 1, line: q.line, hintId: id });
            }}
            onFinish={() => finishTrace(phase.run, phase.choiceId, phase.exampleIndex)}
          />
        )}
        {phase.k === "tried" && (
          <TriedView
            p={p}
            {...phase}
            history={triedHere}
            previous={previousTried(phase.exampleIndex, phase.choiceId)}
            nextLabel={(() => {
              const remaining = choiceIds.filter((id) => cstate[id] !== "removed");
              if (remaining.some((id) => cstate[id] === "untried")) return "次の選択肢を試す";
              if (remaining.length === 1) return "答えを決める";
              return "別の例で試す";
            })()}
            onCompare={(a, b) => setPhase({ k: "compare", a, b, back: "tried" })}
            onNext={afterTried}
          />
        )}
        {phase.k === "compare" && (
          <Compare
            p={p}
            a={tried[triedKey(phase.a, exIdx)]}
            b={tried[triedKey(phase.b, exIdx)]}
            onBack={() => setPhase(phase.back === "tried" && lastTried ? lastTried : { k: "pick" })}
          />
        )}
        {phase.k === "answer" && <Answer p={p} log={log} onCorrect={() => setPhase({ k: "card" })} />}
        {phase.k === "decide" && (
          <section className="panel">
            <Say>残ったのは {phase.choiceId} だけになったね。</Say>
            <h1 className="q">
              {phase.choiceId}（{(p.choices[phase.choiceId] ?? []).join(" ／ ")}）で決定する？
            </h1>
            <div className="row2">
              <button type="button" className="btn" onClick={() => setPhase({ k: "pick" })}>
                見直す
              </button>
              <button type="button" className="btn btn-primary" onClick={() => decideFinal(phase.choiceId)}>
                {phase.choiceId} で決定
              </button>
            </div>
          </section>
        )}
        {phase.k === "card" && (
          <CardStep
            p={p}
            facts={facts}
            score={score}
            onSaved={(cardId, momentStep) => {
              log({ type: "card_saved", cardId, momentStep });
              log({ type: "session_end", completed: true });
              setPhase({ k: "done" });
            }}
          />
        )}
        {phase.k === "done" && (
          <section className="panel">
            <p className="ok-line">✓ クリア！ 攻略カードを保存しました</p>
            <Say>おつかれさま。似た形の問題が出たら、このカードを思い出そう。</Say>
            <div className="row2">
              <button type="button" className="btn" onClick={exit}>
                一覧へ
              </button>
              {onNext && (
                <button type="button" className="btn btn-primary" onClick={onNext}>
                  次の問題へ
                </button>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function SourceLine({ p }: { p: Problem }) {
  return (
    <p className="source">
      出典：{p.source.label}
      {p.modified ? "（一部改変）" : ""}
    </p>
  );
}

/** グラフの問題だけ、例のグラフを図で見せる */
function ExampleGraph({ p, exampleIndex = 0, current }: { p: Problem; exampleIndex?: number; current?: number }) {
  if (!p.graph) return null;
  const g = p.graph(p.examples[exampleIndex]!.args);
  const e = current !== undefined ? g.edges[current - 1] : undefined;
  const caption = e ? `いま見ている辺：{${e[0]}, ${e[1]}}（頂点${e[0]}と頂点${e[1]}を結ぶ線）` : `例のグラフ：頂点${g.nodes}個、辺${g.edges.length}本。線に向きはない`;
  return <GraphView nodes={g.nodes} edges={g.edges} current={current} caption={caption} />;
}

/** 問題文。どの画面からでも開いて読み返せるようにする。 */
function ProblemText({ p, open }: { p: Problem; open: boolean }) {
  return (
    <details className="problem-text" open={open}>
      <summary>問題文を見る</summary>
      {p.description.map((d, i) => (
        <p key={i} className="desc-p">
          {d}
        </p>
      ))}
      <ExampleGraph p={p} />
    </details>
  );
}

function Purpose({ p, log, onDone }: { p: Problem; log: (e: NewEvent) => void; onDone: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [miss, setMiss] = useState(false);
  return (
    <>
      <section className="block">
        <h2 className="block-title">問題文</h2>
        {p.description.map((d, i) => (
          <p key={i} className="desc-p">
            {d}
          </p>
        ))}
        <ExampleGraph p={p} />
      </section>
      <CodeView code={p.code} />
      <section className="panel">
        <Say>{p.format === "fill" ? "空欄はいったん置いておこう。まずは全体をざっと眺めてね。" : "まずは全体をざっと眺めてね。"}</Say>
        <h1 className="q">このプログラムは、何をしていると思う？</h1>
        <div className="options">
          {p.purpose.options.map((o, i) => (
            <button key={i} type="button" className={`opt${picked === i ? " opt-on" : ""}`} aria-pressed={picked === i} onClick={() => setPicked(i)}>
              {o}
            </button>
          ))}
        </div>
        {miss && <p className="warn">うーん、ちょっと違うかも。最後に何を return しているかに注目してみよう。</p>}
        <button
          type="button"
          className="btn btn-primary"
          disabled={picked === null}
          onClick={() => {
            const correct = picked === p.purpose.answer;
            log({ type: "purpose_answer", given: picked ?? -1, correct });
            if (correct) onDone();
            else setMiss(true);
          }}
        >
          決定
        </button>
        <SourceLine p={p} />
      </section>
    </>
  );
}

function Expect({ p, log, onDone }: { p: Problem; log: (e: NewEvent) => void; onDone: () => void }) {
  const ex = p.examples[0]!;
  const [input, setInput] = useState("");
  const [tries, setTries] = useState(0);
  const numeric = typeof ex.expected === "number";
  return (
    <>
      <CodeView code={p.code} />
      <section className="panel">
        <Say>選択肢を見る前に、小さい例で「答えがどうなるはずか」を決めておこう。問題文は上で読み返せるよ。</Say>
        <p className="example">例：{ex.label}</p>
        {numeric && tries < 2 ? (
          <>
            <h1 className="q">問題文の説明どおりなら、この例で返るのはいくつ？</h1>
            {tries > 0 && <p className="warn">違うみたい。問題文の説明を読んで、プログラムを見ずに計算してみよう。</p>}
            <div className="answer-line" aria-live="polite">
              {input || <span className="placeholder">数字を入力</span>}
            </div>
            <Keypad
              value={input}
              onChange={setInput}
              onEnter={() => {
                const given = Number(input);
                const correct = given === ex.expected;
                log({ type: "expect_answer", expected: ex.expected, given, correct });
                if (correct) onDone();
                else {
                  setTries((t) => t + 1);
                  setInput("");
                }
              }}
            />
          </>
        ) : (
          <>
            <h1 className="q">この例では {fmt(ex.expected)} が返れば正解。</h1>
            <p className="note">これが「期待値」。選択肢を当てはめて動かしたとき、この値にならないものは消せるよ。</p>
            <button type="button" className="btn btn-primary" onClick={onDone}>
              わかった
            </button>
          </>
        )}
      </section>
    </>
  );
}

function resultText(p: Problem, run: ChoiceRun): string {
  if (run.error) return run.error.includes("ステップ") ? "ループが終わらない" : "途中で止まった";
  return fmt(answerOf(p, run));
}

function Pick({
  p,
  exIdx,
  cstate,
  tried,
  notice,
  onTry,
  onDecide,
  onCompare,
}: {
  p: Problem;
  exIdx: number;
  cstate: Record<string, ChoiceState>;
  tried: Record<string, Tried>;
  notice: string | null;
  onTry: (id: string, guided: boolean) => void;
  onDecide: (id: string) => void;
  onCompare: (a: string, b: string) => void;
}) {
  const ex = p.examples[exIdx]!;
  const here = Object.values(tried)
    .filter((t) => t.exampleIndex === exIdx)
    .sort((a, b) => a.order - b.order);
  const [cmpA, setCmpA] = useState<string | null>(null);
  const triedAny = here.length > 0;
  return (
    <>
      <section className="panel">
        {notice && <p className="notice">{notice}</p>}
        <Say>{triedAny ? "次の選択肢も試してみよう。前に試した結果は、下の「試した結果」で見返せるよ。" : "選択肢を1つ選んで、空欄に入れて動かしてみよう。"}</Say>
        <p className="example">
          例：{ex.label}　期待値：{fmt(ex.expected)}
        </p>
        <ul className="choices">
          {Object.entries(p.choices).map(([id, cells]) => {
            const st = cstate[id] ?? "untried";
            const t = tried[triedKey(id, exIdx)];
            return (
              <li key={id} className={`choice choice-${st}`}>
                <div className="choice-head">
                  <span className="choice-id">{id}</span>
                  <code className="choice-code">{cells.map((c) => c.replaceAll("\n", " ／ ")).join("　｜　")}</code>
                </div>
                {t && (
                  <p className={`choice-result ${t.matched ? "is-ok" : "is-bad"}`}>
                    {t.matched ? "○ 合う" : "× 合わない"}：返した値 {resultText(p, t.run)}
                  </p>
                )}
                {st === "untried" && (
                  <div className="choice-actions">
                    <button type="button" className="btn btn-small btn-primary" onClick={() => onTry(id, true)}>
                      1行ずつ追う
                    </button>
                    <button type="button" className="btn btn-small" onClick={() => onTry(id, false)}>
                      結果だけ見る
                    </button>
                  </div>
                )}
                {st !== "removed" && (
                  <button type="button" className="link-btn" onClick={() => onDecide(id)}>
                    これが答えだと思う
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {here.length >= 2 && (
        <section className="block">
          <h2 className="block-title">試した結果をくらべる</h2>
          <p className="note">2つ選ぶと、どの行で動きが分かれたかを並べて見られるよ。</p>
          <div className="chips">
            {here.map((t) => (
              <button
                key={t.choiceId}
                type="button"
                className={`chip${cmpA === t.choiceId ? " chip-on" : ""}`}
                aria-pressed={cmpA === t.choiceId}
                onClick={() => {
                  if (cmpA && cmpA !== t.choiceId) {
                    onCompare(cmpA, t.choiceId);
                    setCmpA(null);
                  } else setCmpA(cmpA === t.choiceId ? null : t.choiceId);
                }}
              >
                {t.choiceId}
              </button>
            ))}
          </div>
        </section>
      )}
      <CodeView code={p.code} />
    </>
  );
}

type Question = ReturnType<typeof pickQuestions>[number];

function Trace({
  p,
  run,
  fills,
  choiceId,
  exampleLabel,
  exampleIndex,
  compareWith,
  combo,
  onAnswer,
  onHint,
  onFinish,
}: {
  p: Problem;
  run: ChoiceRun;
  fills?: Record<string, string>;
  choiceId: string | null;
  exampleLabel: string;
  exampleIndex: number;
  compareWith?: Tried;
  combo: number;
  onAnswer: (q: Question, given: number | boolean, attempt: number) => MistakeTag[];
  onHint: (q: Question, hintId: string) => void;
  onFinish: () => void;
}) {
  const finishLabel = choiceId ? "結果を見る（期待値とくらべる）" : "答えを選ぶへ";
  const trace = run.trace;
  const questions = useMemo(() => pickQuestions(p, trace), [p, trace]);
  const diffIndex = useMemo(() => (compareWith ? compareTraces(trace, compareWith.run.trace).diffIndex : null), [trace, compareWith]);
  const [cursor, setCursor] = useState(0);
  const [qIdx, setQIdx] = useState(0);
  const [input, setInput] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [lastTags, setLastTags] = useState<MistakeTag[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const q = questions[qIdx];
  const atQ = q !== undefined && q.stepIndex === cursor;
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    // 質問が出たら、答える場所（数字キー）が見えるようにする
    if (atQ) panelRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [atQ, qIdx]);
  const step = trace[cursor]!;
  const last = cursor >= trace.length - 1;

  let vars: Vars;
  if (atQ) {
    vars = { ...varsUntil(trace, cursor - 1), ...step.vars };
  } else {
    vars = varsUntil(trace, cursor);
  }
  const prev = cursor > 0 ? varsUntil(trace, cursor - 1) : {};
  const changed = Object.keys(step.vars).filter((k) => !(k in prev) || !sameValue(prev[k]!, step.vars[k]!));

  const answer = (given: number | boolean) => {
    if (!q) return;
    const n = attempt + 1;
    const tags = onAnswer(q, given, n);
    if (tags.length === 0) {
      setFlash(n === 1 ? (combo + 1 > 1 ? `正解！ ${combo + 1}回連続` : "正解！") : "そのとおり！");
      setQIdx((i) => i + 1);
      setAttempt(0);
      setHint(null);
      setLastTags([]);
    } else {
      setAttempt(n);
      setLastTags(tags);
      setFlash(null);
      setHint(hintFor(p, q, tags, n));
    }
    setInput("");
  };

  const advance = () => {
    setFlash(null);
    if (last) return onFinish();
    setCursor((c) => c + 1);
  };
  const skipToNextQ = () => {
    setFlash(null);
    setCursor(q ? q.stepIndex : trace.length - 1);
  };

  // 前に試した選択肢との見くらべ（質問に答えている間は、答えが分かってしまうので出さない）
  let compareNote: { kind: "same" | "split" | "after"; text: string } | null = null;
  if (compareWith && !atQ) {
    const other = compareWith.run.trace[cursor];
    const b = compareWith.choiceId;
    if (diffIndex === null || cursor < diffIndex) {
      compareNote = { kind: "same", text: `ここまでは、さっきの ${b} と同じ動き。` };
    } else if (cursor === diffIndex) {
      compareNote = {
        kind: "split",
        text: other ? `ここで ${b} と分かれた！ ${b} のときは ${other.line}行目で「${stepChange(compareWith.run.trace, cursor)}」だった。` : `ここで ${b} と分かれた！ ${b} はここで終わっていた。`,
      };
    } else {
      compareNote = { kind: "after", text: `${b} とは別の道を進んでいるよ。` };
    }
  }

  return (
    <>
      <p className="checking">
        例：<b>{exampleLabel}</b>
        {choiceId && (
          <>
            <br />
            空欄に <b className="accent">{choiceId}</b> を入れて動かしています
          </>
        )}
      </p>
      <CodeView code={p.code} current={step.line} fills={fills} />
      <MemoryView vars={vars} hidden={atQ ? q.target : undefined} hiddenBefore={atQ && typeof q.before === "number" ? q.before : undefined} changed={atQ ? [] : changed} />
      {p.graph && <ExampleGraph p={p} exampleIndex={exampleIndex} current={typeof vars.i === "number" ? vars.i : undefined} />}
      <section className="panel" ref={panelRef}>
        {flash && <p className="ok-line">{flash}</p>}
        {compareNote && <p className={`compare-note compare-${compareNote.kind}`}>{compareNote.text}</p>}
        {step.note && !atQ && <p className="note">{step.note}</p>}
        {atQ ? (
          <>
            <h1 className="q">{questionText(q)}</h1>
            {hint && <p className="warn">{hint}</p>}
            {typeof q.expected === "boolean" ? (
              <div className="row2">
                <button type="button" className="btn" onClick={() => answer(true)}>
                  成り立つ（true）
                </button>
                <button type="button" className="btn" onClick={() => answer(false)}>
                  成り立たない（false）
                </button>
              </div>
            ) : (
              <>
                <div className="answer-line" aria-live="polite">
                  <span className="answer-var">{q.target} =</span> {input || <span className="placeholder">数字を入力</span>}
                </div>
                <Keypad
                  value={input}
                  onChange={setInput}
                  onEnter={() => answer(Number(input))}
                  onHint={() => {
                    setHint(hintFor(p, q, lastTags, Math.max(1, attempt)));
                    onHint(q, `L${q.line}-${q.target}-${attempt}`);
                  }}
                />
              </>
            )}
            {attempt >= 3 && (
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setQIdx((i) => i + 1);
                  setAttempt(0);
                  setHint(null);
                }}
              >
                この行は記録して先に進む（あとで復習）
              </button>
            )}
          </>
        ) : (
          <>
            <Say>
              {last
                ? choiceId
                  ? `最後まで追えたね。${choiceId} を入れたときの結果が、期待値と同じかくらべよう。`
                  : "最後まで追えたね。この結果をもとに、問題の答えを選ぼう。"
                : `${step.line}行目を実行したよ。色が変わった箱を確認しよう。`}
            </Say>
            <div className="row2">
              {!last && q && q.stepIndex > cursor + 1 && (
                <button type="button" className="btn" onClick={skipToNextQ}>
                  次の質問まで進む
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={advance}>
                {last ? finishLabel : "次の行へ"}
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}

function TriedView({
  p,
  run,
  choiceId,
  exampleIndex,
  matched,
  history,
  previous,
  nextLabel,
  onCompare,
  onNext,
}: {
  p: Problem;
  run: ChoiceRun;
  choiceId: string;
  exampleIndex: number;
  matched: boolean;
  history: Tried[];
  previous?: Tried;
  nextLabel: string;
  onCompare: (a: string, b: string) => void;
  onNext: () => void;
}) {
  const ex = p.examples[exampleIndex]!;
  return (
    <section className="panel">
      <p className={matched ? "ok-line" : "bad-line"}>
        {choiceId}：{matched ? "○ 合う" : "× 合わない"}
      </p>
      <table className="result">
        <tbody>
          <tr>
            <th>例</th>
            <td>{ex.label}</td>
          </tr>
          <tr>
            <th>期待値</th>
            <td>{fmt(ex.expected)}</td>
          </tr>
          <tr>
            <th>返した値</th>
            <td>{resultText(p, run)}</td>
          </tr>
        </tbody>
      </table>
      <Say>{matched ? `この例では合ったね。${choiceId} は候補として残しておこう。` : `期待値と違うから、${choiceId} は消せるね。`}</Say>

      {history.length > 0 && (
        <div className="history">
          <h2 className="block-title">これまでに試した結果</h2>
          <table className="result history-table">
            <thead>
              <tr>
                <th>選択肢</th>
                <th>返した値</th>
                <th>判定</th>
              </tr>
            </thead>
            <tbody>
              {history.map((t) => (
                <tr key={t.choiceId} className={t.choiceId === choiceId ? "is-now" : undefined}>
                  <td>{t.choiceId}</td>
                  <td>{resultText(p, t.run)}</td>
                  <td className={t.matched ? "is-ok" : "is-bad"}>{t.matched ? "○ 合う" : "× 合わない"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {previous && (
        <button type="button" className="btn" onClick={() => onCompare(previous.choiceId, choiceId)}>
          さっきの {previous.choiceId} と、どこで分かれたか見る
        </button>
      )}
      <button type="button" className="btn btn-primary" onClick={onNext}>
        {nextLabel}
      </button>
    </section>
  );
}

function Compare({ p, a, b, onBack }: { p: Problem; a?: Tried; b?: Tried; onBack: () => void }) {
  if (!a || !b) return null;
  const { rows, diffIndex } = compareTraces(a.run.trace, b.run.trace);
  return (
    <>
      <section className="panel">
        <h1 className="q">
          {a.choiceId} と {b.choiceId} をくらべる
        </h1>
        <p className="note">上から実行した順に並べています。色のついた行で、2つの動きが分かれました。</p>
        <table className="compare">
          <thead>
            <tr>
              <th>行</th>
              <th>
                {a.choiceId}（{a.matched ? "合う" : "合わない"}）
              </th>
              <th>
                {b.choiceId}（{b.matched ? "合う" : "合わない"}）
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.index} className={r.index === diffIndex ? "row-split" : diffIndex !== null && r.index > diffIndex ? "row-after" : undefined}>
                <td className="compare-line">{r.a?.line ?? r.b?.line}</td>
                <td>{r.a ? stepChange(a.run.trace, r.index) : "（ここで終わり）"}</td>
                <td>{r.b ? stepChange(b.run.trace, r.index) : "（ここで終わり）"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {diffIndex !== null && (
          <p className="compare-note compare-split">
            {rows[diffIndex]!.a?.line ?? rows[diffIndex]!.b?.line}行目で分かれた：{a.choiceId} は「{rows[diffIndex]!.a ? stepChange(a.run.trace, diffIndex) : "終わり"}」、{b.choiceId} は「
            {rows[diffIndex]!.b ? stepChange(b.run.trace, diffIndex) : "終わり"}」
          </p>
        )}
        <button type="button" className="btn btn-primary" onClick={onBack}>
          戻る
        </button>
      </section>
      <CodeView code={p.code} current={diffIndex !== null ? (rows[diffIndex]!.a?.line ?? rows[diffIndex]!.b?.line) : undefined} />
    </>
  );
}

function Answer({ p, log, onCorrect }: { p: Problem; log: (e: NewEvent) => void; onCorrect: () => void }) {
  const [miss, setMiss] = useState<string | null>(null);
  const run = runChoice(p, p.examples[0]!, p.answer);
  const output = run.returnValue;
  return (
    <>
      <section className="panel">
        <div className="result-box">
          <span className="result-label">{typeof output === "string" ? "出力された内容" : "最後に返した値（戻り値）"}</span>
          <span className="result-value">{fmt(output)}</span>
        </div>
        <Say>追い終わったね。この結果をもとに、問題文の【a】に入るものを選ぼう。</Say>
        <p className="question-text">{p.description[p.description.length - 1]}</p>
        <h1 className="q">【a】に入るのはどれ？</h1>
        {miss && <p className="warn">{miss}</p>}
        <div className="options">
          {Object.entries(p.choices).map(([id, cells]) => (
            <button
              key={id}
              type="button"
              className="opt"
              onClick={() => {
                const correct = id === p.answer;
                log({ type: "final_answer", choiceId: id, correct });
                if (correct) onCorrect();
                else setMiss(`${id} ではないみたい。上の「${typeof output === "string" ? "出力された内容" : "戻り値"}」と、問題文で問われていることを見くらべよう。`);
              }}
            >
              <span className="opt-key">{id}</span>
              {cells.join(" ")}
            </button>
          ))}
        </div>
      </section>
      <MemoryView vars={varsUntil(run.trace, run.trace.length - 1)} />
    </>
  );
}

function CardStep({ p, facts, score, onSaved }: { p: Problem; facts: SessionFacts; score: { asked: number; firstTry: number; hints: number }; onSaved: (cardId: string, momentStep: number) => void }) {
  const moments = useMemo(() => momentsFor(p, facts), [p, facts]);
  const [sel, setSel] = useState(0);
  const m = moments[sel]!;
  const [scene, setScene] = useState(m.scene);
  const [action, setAction] = useState(m.action);
  const [result, setResult] = useState(m.result);
  const [memo, setMemo] = useState("");
  useEffect(() => {
    setScene(m.scene);
    setAction(m.action);
    setResult(m.result);
  }, [m]);
  return (
    <section className="panel">
      <p className="ok-line">
        {score.asked > 0 ? `✓ 正解！ 一発正解 ${score.firstTry}/${score.asked} ・ ヒント ${score.hints}回` : "✓ 正解！ 1行ずつ追わずに正解"}
      </p>
      <Say>決め手になった瞬間を、攻略カードに残そう。どれが一番効いた？</Say>
      <div className="options">
        {moments.map((mm, i) => (
          <button key={mm.id} type="button" className={`opt${sel === i ? " opt-on" : ""}`} aria-pressed={sel === i} onClick={() => setSel(i)}>
            {mm.label}
          </button>
        ))}
      </div>
      <div className="card-edit">
        <label>
          場面
          <textarea value={scene} onChange={(e) => setScene(e.target.value)} rows={2} />
        </label>
        <label>
          やったこと
          <textarea value={action} onChange={(e) => setAction(e.target.value)} rows={2} />
        </label>
        <label>
          結果
          <textarea value={result} onChange={(e) => setResult(e.target.value)} rows={2} />
        </label>
        <label>
          一言（任意）
          <input type="text" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="自分の言葉で" />
        </label>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={async () => {
          const id = newId();
          await saveCard({ id, at: new Date().toISOString(), problemId: p.id, problemTitle: p.title, scene, action, result, memo });
          onSaved(id, sel);
        }}
      >
        カード帳に保存
      </button>
    </section>
  );
}
