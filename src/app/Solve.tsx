import { useEffect, useMemo, useRef, useState } from "react";
import { LOG_VERSION, type LogEvent } from "../core/log";
import { classifyMistake, type MistakeTag } from "../core/mistakes";
import { hintFor, momentsFor, pickQuestions, questionText, splittingExample, varsUntil, type SessionFacts } from "../core/session";
import { sameValue } from "../core/tracer";
import type { Problem, Vars } from "../core/types";
import { answerOf, runChoice, verifyAll, type ChoiceRun } from "../core/verify";
import { CodeView, Keypad, MemoryView, Say, STAGE_LABEL, StatusBar, TabBar, fmt } from "./parts";
import { idbLogStore, newId, saveCard } from "./storage";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type NewEvent = DistributiveOmit<LogEvent, "v" | "at" | "sessionId" | "problemId" | "stage">;

type Phase =
  | { k: "purpose" }
  | { k: "expect" }
  | { k: "pick" }
  | { k: "trace"; run: ChoiceRun; choiceId: string | null; exampleIndex: number }
  | { k: "tried"; run: ChoiceRun; choiceId: string; exampleIndex: number; matched: boolean }
  | { k: "answer" }
  | { k: "decide"; choiceId: string }
  | { k: "card" }
  | { k: "done" };

type ChoiceState = "untried" | "pass" | "removed";

export function Solve({ problem: p, onExit, onNext }: { problem: Problem; onExit: (cleared: boolean) => void; onNext?: () => void }) {
  const sessionId = useRef(newId()).current;
  const [phase, setPhase] = useState<Phase>({ k: "purpose" });
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState({ asked: 0, firstTry: 0, hints: 0 });
  const [facts, setFacts] = useState<SessionFacts>({ mistakes: [], removed: [], usedExamples: [0] });
  const [cstate, setCstate] = useState<Record<string, ChoiceState>>(() => Object.fromEntries(Object.keys(p.choices).map((id) => [id, "untried"])));
  const [exIdx, setExIdx] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const started = useRef(Date.now());

  const log = (e: NewEvent) => {
    void idbLogStore.append({ v: LOG_VERSION, at: new Date().toISOString(), sessionId, problemId: p.id, stage: p.stage, ...e } as LogEvent);
  };
  useEffect(() => {
    log({ type: "session_start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ex = p.examples[exIdx]!;
  const choiceIds = Object.keys(p.choices);
  const fillsOf = (choiceId: string | null) =>
    choiceId ? Object.fromEntries(p.blanks.map((b, i) => [b, (p.choices[choiceId]?.[i] ?? "").replaceAll("\n", " ／ ")])) : undefined;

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
    if (!matched) {
      setFacts((f) => ({ ...f, removed: [...f.removed, { choiceId, exampleIndex }] }));
      log({ type: "choice_removed", choiceId, exampleIndex, diffLine: null });
    }
    setPhase({ k: "tried", run, choiceId, exampleIndex, matched });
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
      ? { purpose: 0, expect: 1, pick: 2, trace: 2, tried: 2, decide: 3, answer: 3, card: 4, done: 4 }[phase.k]
      : { purpose: 0, expect: 0, pick: 1, trace: 1, tried: 1, decide: 2, answer: 2, card: 3, done: 3 }[phase.k];

  const status = [STAGE_LABEL[p.stage] ?? "", combo > 1 ? `${combo}回連続正解` : `Stage ${p.stage}`, `${score.firstTry}/${score.asked} 一発正解`];

  return (
    <div className="screen">
      <TabBar title={`${p.id}.pseudo`} onBack={exit} right={phase.k === "pick" || phase.k === "trace" || phase.k === "tried" ? ex.label : undefined} />
      <ol className="steps" aria-label="ステップ">
        {steps.map((label, i) => (
          <li key={label} className={i < stepIndex ? "step-done" : i === stepIndex ? "step-now" : undefined} aria-current={i === stepIndex ? "step" : undefined}>
            <span className="step-no">{i < stepIndex ? "✓" : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <main className="main">
        {phase.k === "purpose" && <Purpose p={p} log={log} onDone={() => setPhase(p.format === "fill" ? { k: "expect" } : { k: "trace", run: runChoice(p, ex, p.answer), choiceId: null, exampleIndex: 0 })} />}
        {phase.k === "expect" && <Expect p={p} log={log} onDone={() => setPhase({ k: "pick" })} />}
        {phase.k === "pick" && (
          <Pick p={p} exIdx={exIdx} cstate={cstate} notice={notice} triedAny={facts.removed.length > 0 || Object.values(cstate).some((s) => s !== "untried")} onTry={startTrace} onDecide={decideFinal} />
        )}
        {phase.k === "trace" && (
          <Trace
            key={`${phase.choiceId}-${phase.exampleIndex}`}
            p={p}
            run={phase.run}
            fills={fillsOf(phase.choiceId)}
            choiceId={phase.choiceId}
            exampleLabel={p.examples[phase.exampleIndex]!.label}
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
          <Tried
            p={p}
            {...phase}
            nextLabel={(() => {
              const st = { ...cstate };
              const remaining = choiceIds.filter((id) => st[id] !== "removed");
              if (remaining.some((id) => st[id] === "untried")) return "次の選択肢を試す";
              if (remaining.length === 1) return "答えを決める";
              return "別の例で試す";
            })()}
            onNext={afterTried}
          />
        )}
        {phase.k === "answer" && <Answer p={p} log={log} onCorrect={() => setPhase({ k: "card" })} />}
        {phase.k === "decide" && (
          <section className="panel">
            <Say>残ったのは {phase.choiceId} だけ。</Say>
            <h1 className="q">{phase.choiceId}（{(p.choices[phase.choiceId] ?? []).join(" ／ ")}）で決定する？</h1>
            <div className="row2">
              <button type="button" className="btn" onClick={() => setPhase({ k: "pick" })}>
                もう一度見直す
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
            <p className="ok-line">✓ クリア ・ 攻略カードを保存しました</p>
            <Say>おつかれさま。似た形が出たら、このカードを思い出そう。</Say>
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
      <StatusBar items={status} />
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

function Purpose({ p, log, onDone }: { p: Problem; log: (e: NewEvent) => void; onDone: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [miss, setMiss] = useState(false);
  return (
    <>
      <details className="desc">
        <summary>問題文を読む</summary>
        {p.description.map((d, i) => (
          <p key={i}>{d}</p>
        ))}
      </details>
      <CodeView code={p.code} />
      <section className="panel">
        <Say>{p.format === "fill" ? "空欄はいったん置いておこう。全体をざっと眺めてね。" : "まずは全体をざっと眺めてね。"}</Say>
        <h1 className="q">このプログラムは、何をしていると思う？</h1>
        <div className="options">
          {p.purpose.options.map((o, i) => (
            <button key={i} type="button" className={`opt${picked === i ? " opt-on" : ""}`} onClick={() => setPicked(i)}>
              <span className="opt-key">[{i + 1}]</span>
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
        <Say>選択肢を見る前に、小さい例で「答えがどうなるはずか」を決めておこう。</Say>
        <p className="example">例：{ex.label}</p>
        {numeric && tries < 2 ? (
          <>
            <h1 className="q">問題文の説明どおりなら、この例で返るのはいくつ？</h1>
            {tries > 0 && <p className="warn">違うみたい。問題文の説明を読んで、プログラムを見ずに計算してみよう。</p>}
            <div className="answer-line">
              <span className="say-who">あなた&gt;</span> {input}
              <span className="cursor" />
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
            <p className="note">これが「期待値」。選択肢を当てはめて回したとき、この値にならないものは消せるよ。</p>
            <button type="button" className="btn btn-primary" onClick={onDone}>
              わかった
            </button>
          </>
        )}
      </section>
    </>
  );
}

function Pick({
  p,
  exIdx,
  cstate,
  notice,
  triedAny,
  onTry,
  onDecide,
}: {
  p: Problem;
  exIdx: number;
  cstate: Record<string, ChoiceState>;
  notice: string | null;
  triedAny: boolean;
  onTry: (id: string, guided: boolean) => void;
  onDecide: (id: string) => void;
}) {
  const ex = p.examples[exIdx]!;
  return (
    <>
      <CodeView code={p.code} />
      <section className="panel">
        {notice && <p className="notice">{notice}</p>}
        <Say>{triedAny ? "次の選択肢も試してみよう。" : "選択肢を1つ選んで、空欄に入れて回してみよう。"}</Say>
        <p className="example">
          例：{ex.label} ・ 期待値 {fmt(ex.expected)}
        </p>
        <ul className="choices">
          {Object.entries(p.choices).map(([id, cells]) => {
            const st = cstate[id] ?? "untried";
            return (
              <li key={id} className={`choice choice-${st}`}>
                <div className="choice-head">
                  <span className="choice-id">{id}</span>
                  <code className="choice-code">{cells.map((c) => c.replaceAll("\n", " ／ ")).join("  ｜  ")}</code>
                  {st === "removed" && <span className="tag tag-bad">合わない</span>}
                  {st === "pass" && <span className="tag tag-ok">合う</span>}
                </div>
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
    </>
  );
}

function Trace({
  p,
  run,
  fills,
  choiceId,
  exampleLabel,
  onAnswer,
  onHint,
  onFinish,
}: {
  p: Problem;
  run: ChoiceRun;
  fills?: Record<string, string>;
  choiceId: string | null;
  exampleLabel: string;
  onAnswer: (q: ReturnType<typeof pickQuestions>[number], given: number | boolean, attempt: number) => MistakeTag[];
  onHint: (q: ReturnType<typeof pickQuestions>[number], hintId: string) => void;
  onFinish: () => void;
}) {
  const finishLabel = choiceId ? "結果を見る（期待値とくらべる）" : "答えを選ぶへ";
  const trace = run.trace;
  const questions = useMemo(() => pickQuestions(p, trace), [p, trace]);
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
      setFlash(n === 1 ? "正解！" : "そのとおり！");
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

  return (
    <>
      <p className="checking">
        例 <b className="ex">{exampleLabel}</b>
        {choiceId && (
          <>
            {" "}
            ・ 空欄に <b>{choiceId}</b> を入れて回しています
          </>
        )}
      </p>
      <CodeView code={p.code} current={step.line} fills={fills} />
      <MemoryView vars={vars} hidden={atQ ? q.target : undefined} changed={atQ ? [] : changed} />
      <section className="panel" ref={panelRef}>
        {flash && <p className="ok-line">{flash}</p>}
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
                <div className="answer-line">
                  <span className="say-who">あなた&gt;</span> {q.target} = {input}
                  <span className="cursor" />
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
                : `${step.line}行目を実行したよ。変数の箱の色が変わったところを確認しよう。`}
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

function Tried({ p, run, choiceId, exampleIndex, matched, nextLabel, onNext }: { p: Problem; run: ChoiceRun; choiceId: string; exampleIndex: number; matched: boolean; nextLabel: string; onNext: () => void }) {
  const ex = p.examples[exampleIndex]!;
  return (
    <>
      <CodeView code={p.code} fills={Object.fromEntries(p.blanks.map((b, i) => [b, (p.choices[choiceId]?.[i] ?? "").replaceAll("\n", " ／ ")]))} />
      <section className="panel">
        <p className={matched ? "ok-line" : "bad-line"}>
          {choiceId}：{matched ? "合う" : "合わない"}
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
              <th>実際の値</th>
              <td>{run.error ? `途中で止まった（${run.error.includes("ステップ") ? "ループが終わらない" : run.error}）` : fmt(answerOf(p, run))}</td>
            </tr>
          </tbody>
        </table>
        <Say>{matched ? `この例では合ったね。${choiceId} は候補として残しておこう。` : `期待どおりにならないから、${choiceId} は消せるね。`}</Say>
        <button type="button" className="btn btn-primary" onClick={onNext}>
          {nextLabel}
        </button>
      </section>
    </>
  );
}

function Answer({ p, log, onCorrect }: { p: Problem; log: (e: NewEvent) => void; onCorrect: () => void }) {
  const [miss, setMiss] = useState<string | null>(null);
  const run = runChoice(p, p.examples[0]!, p.answer);
  const output = run.returnValue;
  return (
    <>
      <MemoryView vars={varsUntil(run.trace, run.trace.length - 1)} />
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
        ✓ 正解 ・ 一発正解 {score.firstTry}/{score.asked} ・ ヒント {score.hints}回
      </p>
      <Say>決め手になった瞬間はどれ？</Say>
      <div className="options">
        {moments.map((mm, i) => (
          <button key={mm.id} type="button" className={`opt${sel === i ? " opt-on" : ""}`} onClick={() => setSel(i)}>
            {mm.label}
          </button>
        ))}
      </div>
      <div className="card-edit">
        <label>
          ## 場面
          <textarea value={scene} onChange={(e) => setScene(e.target.value)} rows={2} />
        </label>
        <label>
          ## やったこと
          <textarea value={action} onChange={(e) => setAction(e.target.value)} rows={2} />
        </label>
        <label>
          ## 結果
          <textarea value={result} onChange={(e) => setResult(e.target.value)} rows={2} />
        </label>
        <label>
          ## 一言（任意）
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
