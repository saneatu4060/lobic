import type { ReactNode } from "react";
import type { Value, Vars } from "../core/types";

export const STAGE_LABEL: Record<number, string> = {
  0: "変数は箱",
  1: "if の分かれ道を追う",
  2: "ループを1周ずつ追う",
  3: "選択肢を当てはめる",
};

export function fmt(v: Value | undefined): string {
  if (v === undefined) return "";
  if (v === null) return "未定義";
  if (typeof v === "string") return `"${v}"`;
  if (Array.isArray(v)) return `{${v.map((x) => fmt(x)).join(", ")}}`;
  return String(v);
}

/** 画面上部の見出し。左に戻るボタン、右に小さな補足。 */
export function Header({ title, onBack, backLabel = "戻る", right }: { title: ReactNode; onBack?: () => void; backLabel?: string; right?: ReactNode }) {
  return (
    <header className="header">
      {onBack && (
        <button type="button" className="header-back" onClick={onBack}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          {backLabel}
        </button>
      )}
      <span className="header-title">{title}</span>
      {right && <span className="header-right">{right}</span>}
    </header>
  );
}

/**
 * 擬似言語の表示。空欄【a】などは、当てはめた選択肢の中身に置き換えて色をつける。
 */
export function CodeView({ code, current, fills }: { code: string[]; current?: number; fills?: Record<string, string> }) {
  return (
    <div className="code" role="region" aria-label="プログラム">
      {code.map((line, i) => {
        const n = i + 1;
        const parts = line.split(/(【[a-z]】)/);
        return (
          <div key={n} className={`code-line${current === n ? " code-current" : ""}`}>
            <span className="code-no">{n}</span>
            <span className="code-text">
              {parts.map((part, k) => {
                const m = /^【([a-z])】$/.exec(part);
                if (!m) return <span key={k}>{part}</span>;
                const fill = fills?.[m[1]!];
                return fill ? (
                  <span key={k} className="code-fill">
                    {fill}
                  </span>
                ) : (
                  <span key={k} className="code-blank">
                    {part}
                  </span>
                );
              })}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** 変数の箱。配列は要素番号つきの箱の並び、二次元配列は表で描く。 */
export function MemoryView({ vars, hidden, hiddenBefore, changed }: { vars: Vars; hidden?: string; hiddenBefore?: Value; changed?: string[] }) {
  const entries = Object.entries(vars).filter(([k]) => k !== "return" && k !== "出力");
  if (entries.length === 0) return null;
  return (
    <section className="memory" aria-label="変数の箱">
      <h2 className="block-title">変数の箱</h2>
      <div className="memory-grid">
        {entries.map(([k, v]) => {
          const isHidden = hidden === k;
          const isChanged = changed?.includes(k);
          return (
            <div key={k} className="mem-item">
              <span className={`mem-name${isHidden ? " mem-name-q" : ""}`}>{k}</span>
              {isHidden ? (
                hiddenBefore !== undefined && !Array.isArray(hiddenBefore) ? (
                  <span className="mem-before-row">
                    <span className="mem-box mem-old" aria-label={`前の値 ${fmt(hiddenBefore)}`}>
                      {fmt(hiddenBefore)}
                    </span>
                    <span className="mem-arrow" aria-hidden="true">→</span>
                    <span className="mem-box mem-q">?</span>
                  </span>
                ) : (
                  <span className="mem-box mem-q">?</span>
                )
              ) : Array.isArray(v) && v.length > 0 && Array.isArray(v[0]) ? (
                <Matrix m={v as Value[][]} />
              ) : Array.isArray(v) ? (
                <ArrayBoxes a={v} />
              ) : (
                <span className={`mem-box${isChanged ? " mem-changed" : ""}`}>{typeof v === "string" ? `"${v}"` : fmt(v)}</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ArrayBoxes({ a }: { a: Value[] }) {
  if (a.length === 0) return <span className="mem-box">{"{}"}</span>;
  return (
    <span className="arr">
      {a.map((x, i) => (
        <span key={i} className="arr-cell">
          <span className="arr-idx">[{i + 1}]</span>
          <span className="mem-box">{fmt(x)}</span>
        </span>
      ))}
    </span>
  );
}

function Matrix({ m }: { m: Value[][] }) {
  return (
    <table className="matrix">
      <tbody>
        {m.map((row, r) => (
          <tr key={r}>
            {row.map((c, k) => (
              <td key={k} className={c === 1 ? "matrix-on" : undefined}>
                {fmt(c)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 数字キー */
export function Keypad({ value, onChange, onEnter, onHint, enterLabel = "決定" }: { value: string; onChange: (v: string) => void; onEnter: () => void; onHint?: () => void; enterLabel?: string }) {
  const press = (d: string) => onChange((value + d).replace(/^0(\d)/, "$1").slice(0, 8));
  return (
    <div className="keypad">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
        <button key={d} type="button" className="key" onClick={() => press(d)}>
          {d}
        </button>
      ))}
      <button type="button" className="key key-sub" onClick={() => onChange(value.startsWith("-") ? value.slice(1) : `-${value}`)}>
        −
      </button>
      <button type="button" className="key" onClick={() => press("0")}>
        0
      </button>
      <button type="button" className="key key-sub" onClick={() => onChange(value.slice(0, -1))}>
        消す
      </button>
      {onHint && (
        <button type="button" className="key key-sub" onClick={onHint}>
          ヒント
        </button>
      )}
      <button type="button" className={`key key-enter${onHint ? "" : " key-wide"}`} onClick={onEnter} disabled={value === "" || value === "-"}>
        {enterLabel}
      </button>
    </div>
  );
}

/** 先輩のセリフ */
export function Say({ children }: { children: ReactNode }) {
  return (
    <p className="say">
      <span className="say-who">先輩</span>
      <span className="say-text">{children}</span>
    </p>
  );
}

/**
 * グラフの図。頂点を円の上に並べ、辺を線で結ぶ。
 * current を渡すと、その辺（1始まり）と両端の頂点を色付きで示す。
 */
export function GraphView({ nodes, edges, current, caption }: { nodes: number; edges: Array<[number, number]>; current?: number; caption?: string }) {
  const W = 260;
  const H = 200;
  const R = 70;
  const pos = (n: number) => {
    const a = -Math.PI / 2 + ((n - 1) * 2 * Math.PI) / nodes;
    return { x: W / 2 + R * Math.cos(a), y: H / 2 + R * Math.sin(a) };
  };
  const cur = current !== undefined ? edges[current - 1] : undefined;
  return (
    <figure className="graph">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`頂点${nodes}個、辺${edges.length}本のグラフ`}>
        {edges.map(([u, v], i) => {
          const a = pos(u);
          const b = pos(v);
          const on = current === i + 1;
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={on ? "g-edge g-edge-on" : "g-edge"} />;
        })}
        {Array.from({ length: nodes }, (_, k) => k + 1).map((n) => {
          const { x, y } = pos(n);
          const on = cur !== undefined && (cur[0] === n || cur[1] === n);
          return (
            <g key={n} className={on ? "g-node g-node-on" : "g-node"}>
              <circle cx={x} cy={y} r={15} />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central">
                {n}
              </text>
            </g>
          );
        })}
      </svg>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
