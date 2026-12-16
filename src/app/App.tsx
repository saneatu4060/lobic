import { useEffect, useState } from "react";
import { exportLog } from "../core/log";
import { checkProblem } from "../core/verify";
import { problems as allProblems } from "../problems";
import { STAGE_LABEL, StatusBar, TabBar } from "./parts";
import { Solve } from "./Solve";
import { allCards, idbLogStore, progressById, type Card, type Progress } from "./storage";

// 設計の前提：検証を通った問題だけを画面に出す
const problems = allProblems.filter((p) => checkProblem(p).ok);

type View = { k: "home" } | { k: "solve"; id: string } | { k: "cards" } | { k: "about" };

export function App() {
  const [view, setView] = useState<View>({ k: "home" });
  const [progress, setProgress] = useState<Map<string, Progress>>(new Map());
  const [cards, setCards] = useState<Card[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const cleared = [...progress.values()].filter((v) => v === "clear").length;

  const refresh = () => {
    void progressById().then(setProgress);
    void allCards().then(setCards);
  };
  useEffect(refresh, [view.k]);

  if (view.k === "solve") {
    const i = problems.findIndex((p) => p.id === view.id);
    const p = problems[i];
    if (!p) return null;
    const next = problems[i + 1];
    const exit = (clear: boolean) => {
      setBanner(clear ? `✓「${p.title}」をクリアしました` : null);
      setView({ k: "home" });
    };
    return <Solve key={p.id} problem={p} onExit={exit} onNext={next ? () => setView({ k: "solve", id: next.id }) : undefined} />;
  }

  return (
    <div className="screen">
      <TabBar
        title={
          <>
            Lo<b className="accent">B</b>ic
          </>
        }
      />
      <main className="main">
        {view.k === "home" && (
          <Home
            progress={progress}
            banner={banner}
            onOpen={(id) => {
              setBanner(null);
              setView({ k: "solve", id });
            }}
          />
        )}
        {view.k === "cards" && <Cards cards={cards} />}
        {view.k === "about" && <About />}
      </main>
      <nav className="bottomnav" aria-label="メイン">
        {(
          [
            ["home", "問題"],
            ["cards", "カード帳"],
            ["about", "このアプリについて"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" className={view.k === k ? "nav-on" : undefined} onClick={() => setView({ k })}>
            {label}
          </button>
        ))}
      </nav>
      <StatusBar items={[`クリア ${cleared}/${problems.length}`, `カード ${cards.length}枚`, "オフラインOK"]} />
    </div>
  );
}

const PROGRESS_LABEL: Record<Progress | "none", string> = { clear: "クリア", started: "途中", none: "未着手" };

function Home({ progress, banner, onOpen }: { progress: Map<string, Progress>; banner: string | null; onOpen: (id: string) => void }) {
  const nextOpen = problems.find((p) => progress.get(p.id) !== "clear");
  const stages = [...new Set(problems.map((p) => p.stage))].sort();
  return (
    <div className="home">
      <header className="home-head">
        <p className="mono-dim"># プログラムを1行ずつ追う練習</p>
        <h1>科目Bのアルゴリズムを、変数の箱を追いながら一緒に解こう</h1>
      </header>
      {banner && (
        <p className="banner" role="status">
          {banner}
        </p>
      )}
      {nextOpen ? (
        <button type="button" className="btn btn-primary btn-next" onClick={() => onOpen(nextOpen.id)}>
          {progress.get(nextOpen.id) === "started" ? "続きから" : "次の問題"}：{nextOpen.title} <span className="mono">&gt;</span>
        </button>
      ) : (
        <p className="banner">全問クリア！ カード帳を見返したり、もう一度解き直したりしてみよう。</p>
      )}
      <ol className="roadmap">
        {stages.map((s) => (
          <li key={s} className="stage">
            <div className="stage-head">
              <span className="mono-dim">STAGE {s}</span>
              <span className="stage-name">{STAGE_LABEL[s]}</span>
            </div>
            <ul className="plist">
              {problems
                .filter((p) => p.stage === s)
                .map((p) => {
                  const st = progress.get(p.id) ?? "none";
                  return (
                    <li key={p.id}>
                      <button type="button" className={`prow prow-${st}`} onClick={() => onOpen(p.id)}>
                        <span className={`pmark${st === "clear" ? " pmark-on" : ""}`} aria-hidden="true">
                          {st === "clear" ? "✓" : ""}
                        </span>
                        <span className="ptext">
                          <span className="ptitle">{p.title}</span>
                          <span className="psrc">{p.source.label}</span>
                        </span>
                        <span className={`pstate pstate-${st}`}>{PROGRESS_LABEL[st]}</span>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Cards({ cards }: { cards: Card[] }) {
  if (cards.length === 0) return <p className="empty">まだカードはありません。問題を1問解くと、決め手になった瞬間をカードに残せます。</p>;
  return (
    <ul className="cards">
      {cards.map((c) => (
        <li key={c.id} className="card">
          <div className="card-head">
            <span className="mono-dim">cards/{c.problemId}.md</span>
            <span className="mono-dim">{c.at.slice(0, 10)}</span>
          </div>
          <p className="card-title">{c.problemTitle}</p>
          <dl>
            <dt>## 場面</dt>
            <dd>{c.scene}</dd>
            <dt>## やったこと</dt>
            <dd>{c.action}</dd>
            <dt>## 結果</dt>
            <dd>{c.result}</dd>
            {c.memo && (
              <>
                <dt>## 一言</dt>
                <dd>{c.memo}</dd>
              </>
            )}
          </dl>
        </li>
      ))}
    </ul>
  );
}

function About() {
  const download = async () => {
    const json = await exportLog(idbLogStore);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `lobic-log-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="about">
      <h1>LoBic について</h1>
      <p>基本情報技術者試験 科目B のアルゴリズムを、プログラムを1行ずつ追いながら一緒に解く練習アプリです。答えは教えず、変数の箱を自分で更新していく練習をします。</p>

      <h2>学習記録</h2>
      <p>どこでつまずいたかの記録は、この端末の中だけに保存しています。外に送ることはありません。</p>
      <button type="button" className="btn" onClick={download}>
        記録を書き出す（JSON）
      </button>

      <h2>著作権と出典について</h2>
      <p>
        本アプリに掲載している問題は、独立行政法人情報処理推進機構（IPA）が公表している基本情報技術者試験の問題を、IPAが定める利用条件に沿って使用しています。問題の著作権はIPAに帰属します。
      </p>
      <p>学習しやすくするため、問題の表示形式を変えたり、具体例や途中の値を追加したりしています（一部改変）。改変した問題には、その旨を表示しています。</p>
      <p>トレース、ヒント、攻略カードなどの解説部分は、本アプリが独自に作成したものです。</p>
      <p>
        本アプリはIPAとは関係のない個人が作った非公式の学習ツールであり、IPAが内容を確認・保証したものではありません。内容の正確さには注意を払っていますが、誤りに気づいた場合はお知らせください。
      </p>
      <p>
        利用条件：
        <a href="https://www.ipa.go.jp/shiken/mondai-kaiotu/index.html" target="_blank" rel="noreferrer">
          IPA 過去問題の使用について
        </a>
      </p>
      <h3>出典の一覧</h3>
      <ul className="srclist">
        {allProblems.map((p) => (
          <li key={p.id}>
            {p.title}：
            <a href={p.source.url} target="_blank" rel="noreferrer">
              {p.source.label}
            </a>
            {p.modified ? "（一部改変）" : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
