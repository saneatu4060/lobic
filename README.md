# LoBic — プログラムを1行ずつ追う練習

基本情報技術者試験 科目B（アルゴリズム）を、1行ずつトレースしながら一緒に解く学習アプリ。
Vite + React の PWA（静的ファイルだけで動く）。Vercel にデプロイし、あとで S3 + CloudFront に移せる構成にしている。

## 構成

- `src/core/` 画面に依存しないコア
  - `tracer.ts` 1行ごとの状態を記録する Tracer、トレースの差分（ここで分かれた）
  - `verify.ts` 全選択肢×全例を実行し、「出してよい問題か」を検証する
  - `pseudo.ts` 擬似言語の書き写し用の道具（配列は1始まり、商・余りなど）
  - `mistakes.ts` 間違いに苦手タグをつけるルール（AIは使わない）
  - `log.ts` 学習記録（追記型ログ、端末内だけに保存、JSON書き出し）
  - `session.ts` 一緒に解く流れのルール（質問の選び方・ヒント・選択肢の絞り込み・攻略カードの候補）
- `src/problems/` 手で書き写した問題（1問1ファイル）
- `src/app/` 画面（React）。学習記録と攻略カードは IndexedDB（端末の中だけ）に保存
- `tests/` 問題ごとに「公式の正解だけが全例で合う」ことを検証
- `scripts/review.ts` 人が原本と見比べるための照合シートを出力

## コマンド

```bash
npm install
npm run dev       # 開発用サーバー
npm run build     # 型チェック + 本番ビルド（dist/）
npm test          # 問題の検証・解く流れのルールのテスト
npm run typecheck
npm run review    # 照合シート（LoBic-problem-review.md）を作り直す
```

## 問題を追加するとき

1. `src/problems/` に1ファイル追加し、`src/problems/index.ts` に登録する
2. `npm test` で、公式の正解だけが全例で合うことを確認する（合わなければ例を足す）
3. `npm run review` で照合シートを作り、原本PDFと見比べてチェックを入れる

出典は IPA の利用条件に沿って必ず `source` に入れ、画面には「一部改変」と表示する。

## デプロイ（Vercel）

GitHub のリポジトリを Vercel につなぐだけで、push のたびに自動でデプロイされる。
設定は `vercel.json`（ビルドコマンド・出力先・Service Worker を常に最新にするヘッダー）に入っている。
