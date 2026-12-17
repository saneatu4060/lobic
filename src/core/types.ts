// LoBic のコアの型。画面（React）にもテストにも依存しない。

/** 擬似言語の値。配列はネスト可（二次元配列も表せる）。null は「未定義」。 */
export type Value = number | boolean | string | null | Value[];

/** ある時点の変数の値。キーは擬似言語の変数名（日本語の式名もそのまま使う）。 */
export type Vars = Record<string, Value>;

/** トレースの1ステップ = 擬似言語の1行を実行した直後の状態。 */
export type TraceStep = {
  /** 何回目の実行か（1始まり） */
  step: number;
  /** 擬似言語の行番号（Problem.code の1始まりの行番号） */
  line: number;
  /** その行を実行した直後に「見せたい」変数の値 */
  vars: Vars;
  /** 補足（例：「αの繰返しを抜ける」） */
  note?: string;
};

/** 問題の出典。IPAの利用条件に沿って、必ず表示する。 */
export type Source = {
  /** 例：「令和6年度 基本情報技術者試験 科目B 公開問題 問1」 */
  label: string;
  /** 問題冊子のURL */
  url: string;
};

/** 具体例。examples[0] を「メインの例」として、利用者と一緒にトレースする。 */
export type Example = {
  args: Value[];
  expected: Value;
  /** 画面に出す例の書き方（例：「x = 2, y = 1, z = 3」） */
  label: string;
};

export type ProblemKind = "ipa" | "variant";

export type Problem = {
  id: string;
  kind: ProblemKind;
  title: string;
  /** 最初に練習するStage（0: 変数は箱 / 1: if を追う / 2: ループを追う / 3: 選択肢を当てはめる） */
  stage: 0 | 1 | 2 | 3;
  /**
   * 問題の形式。
   * - fill：空欄に入れる選択肢を選ぶ（選択肢ごとに run の動きが変わる）
   * - value：プログラムを実行した結果の値を選ぶ（run は選択肢によらない。choiceValues と結果を比べる）
   */
  format: "fill" | "value";
  /** format が value のとき、選択肢の記号 → その選択肢が表す値 */
  choiceValues?: Record<string, Value>;
  source: Source;
  /** 表示形式を変えた・例を足したなどの改変がある場合 true（画面に「一部改変」を出す） */
  modified: boolean;
  /** 問題文（関数の説明）。改変せず、必要な部分だけを載せる */
  description: string[];
  /** 擬似言語。空欄は【a】のように書く。配列の添字は1始まり */
  code: string[];
  /** 空欄の名前（1つなら ["a"]） */
  blanks: string[];
  /** 解答群。記号 → 空欄ごとの中身（複数行の場合は "\n" 区切り） */
  choices: Record<string, string[]>;
  /** 公式の正解の記号（IPAの解答例） */
  answer: string;
  /** 「このプログラムは何をしている？」の3択（アプリ独自） */
  purpose: { options: string[]; answer: number };
  examples: Example[];
  /**
   * 擬似言語を手でTypeScriptに書き写したもの。
   * 選択肢 choiceId の中身を空欄に入れたときの動きを再現し、
   * 行ごとに t.step(行番号, 変数) を呼んでトレースを残す。
   */
  run: (args: Value[], choiceId: string, t: import("./tracer").Tracer) => Value;
  /**
   * format が value のとき、run の戻り値から「問われている値」を取り出す
   * （例：戻り値の配列の要素番号5の値）。省略時は戻り値そのもの。
   */
  ask?: (returnValue: Value) => Value;
  /** 選択肢とは独立に正解（問われている値）を計算する関数（テストで example.expected を確かめるため） */
  oracle: (args: Value[]) => Value;
  /** グラフの問題だけ：例の引数から、図に描く頂点の数と辺を取り出す */
  graph?: (args: Value[]) => { nodes: number; edges: Array<[number, number]> };
};
