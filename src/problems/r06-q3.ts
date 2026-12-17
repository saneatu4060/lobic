import { at, matrix, setAt2 } from "../core/pseudo";
import type { Problem } from "../core/types";

type Edge = [number, number];

// 選択肢ごとの空欄（1行または2行）
const fill: Record<string, (m: number[][], u: number, v: number) => void> = {
  ア: (m, u) => setAt2(m, u, u, 1),
  イ: (m, u, v) => {
    setAt2(m, u, u, 1);
    setAt2(m, v, v, 1);
  },
  ウ: (m, u, v) => setAt2(m, u, v, 1),
  エ: (m, u, v) => {
    setAt2(m, u, v, 1);
    setAt2(m, v, u, 1);
  },
  オ: (m, u, v) => setAt2(m, v, u, 1),
  カ: (m, _u, v) => setAt2(m, v, v, 1),
};

export const r06q3: Problem = {
  id: "r06-q3",
  kind: "ipa",
  title: "辺の配列を隣接行列に変換",
  stage: 3,
  format: "fill",
  source: {
    label: "令和6年度 基本情報技術者試験 科目B 公開問題 問3",
    url: "https://www.ipa.go.jp/shiken/mondai-kaiotu/sg_fe/koukai/eid2eo0000007g1d-att/2024r06_fe_kamoku_b_qs.pdf",
  },
  modified: true,
  description: [
    "グラフは無向グラフであり，一つの辺は両端の頂点の番号を要素にもつ要素数 2 の整数型の配列で表現できる。例えば，{1，3} は頂点 1 と頂点 3 を端点とする辺を表す。",
    "関数 edgesToMatrix は，辺の配列を隣接行列に変換する。隣接行列の i 行 j 列の成分は頂点 i と頂点 j を結ぶ辺があるときに 1 となり，それ以外は 0 となる。無向グラフの場合は対称行列になる。",
  ],
  code: [
    "○整数型の二次元配列: edgesToMatrix(整数型配列の配列: edgeList, 整数型: nodeNum)", // 1
    "  整数型の二次元配列: adjMatrix ← {nodeNum行nodeNum列の 0}", //                        2
    "  整数型: i, u, v", //                                                                  3
    "  for (i を 1 から edgeListの要素数 まで 1 ずつ増やす)", //                             4
    "    u ← edgeList[i][1]", //                                                             5
    "    v ← edgeList[i][2]", //                                                             6
    "    【a】", //                                                                          7
    "  endfor", //                                                                           8
    "  return adjMatrix", //                                                                 9
  ],
  blanks: ["a"],
  choices: {
    ア: ["adjMatrix[u, u] ← 1"],
    イ: ["adjMatrix[u, u] ← 1\nadjMatrix[v, v] ← 1"],
    ウ: ["adjMatrix[u, v] ← 1"],
    エ: ["adjMatrix[u, v] ← 1\nadjMatrix[v, u] ← 1"],
    オ: ["adjMatrix[v, u] ← 1"],
    カ: ["adjMatrix[v, v] ← 1"],
  },
  answer: "エ",
  purpose: {
    options: ["辺の一覧から、どの頂点どうしがつながっているかの表を作る", "グラフの辺の数を数える", "いちばん多くの辺とつながっている頂点を探す"],
    answer: 0,
  },
  examples: [
    // メインの例（頂点3つ・辺2本）
    { args: [[[1, 2], [2, 3]], 3], expected: [[0, 1, 0], [1, 0, 1], [0, 1, 0]], label: "edgeList = {{1, 2}, {2, 3}}, nodeNum = 3" },
    // 問題文の図1・図2
    {
      args: [[[1, 3], [1, 4], [3, 4], [2, 4], [4, 5]], 5],
      expected: [
        [0, 0, 1, 1, 0],
        [0, 0, 0, 1, 0],
        [1, 0, 0, 1, 0],
        [1, 1, 1, 0, 1],
        [0, 0, 0, 1, 0],
      ],
      label: "問題文の図1のグラフ",
    },
  ],
  run(args, choiceId, t) {
    const edgeList = args[0] as Edge[];
    const nodeNum = args[1] as number;
    const f = fill[choiceId];
    if (!f) throw new Error(`選択肢 ${choiceId} がない`);
    const adjMatrix = matrix(nodeNum, nodeNum, 0);
    t.step(2, { adjMatrix });
    for (let i = 1; i <= edgeList.length; i++) {
      t.step(4, { i });
      const u = at(at(edgeList, i), 1);
      t.step(5, { i, u });
      const v = at(at(edgeList, i), 2);
      t.step(6, { i, u, v });
      f(adjMatrix, u, v);
      t.step(7, { u, v, adjMatrix });
    }
    t.step(9, { return: adjMatrix });
    return adjMatrix;
  },
  graph: (args) => ({ nodes: args[1] as number, edges: (args[0] as Edge[]).map(([u, v]) => [u, v] as [number, number]) }),
  oracle: (args) => {
    const edgeList = args[0] as Edge[];
    const n = args[1] as number;
    const m = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (const [u, v] of edgeList) {
      m[u - 1]![v - 1] = 1;
      m[v - 1]![u - 1] = 1;
    }
    return m;
  },
};
