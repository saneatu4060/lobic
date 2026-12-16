// 書き写した問題を人の目で確認するための照合シートを Markdown で出力する
import { writeFileSync } from "node:fs";
import { MISTAKE_LABEL } from "../src/core/mistakes";
import { answerOf, runChoice, verifyAll } from "../src/core/verify";
import { problems } from "../src/problems";

const fmt = (v: unknown) => JSON.stringify(v).replaceAll(",", ", ");
const out: string[] = ["# LoBic 問題データ 照合シート", "", "原本のPDFと見比べて、擬似言語・解答群・正解が一字一句合っているかを確認してください。", ""];
for (const p of problems) {
  out.push(`## ${p.id}：${p.title}`, "", `- 出典：${p.source.label}（一部改変）`, `- 公式の正解：**${p.answer}**`, `- 最初に練習するStage：${p.stage}`, `- 形式：${p.format === "fill" ? "空欄を埋める" : "値を答える"}`, "");
  out.push("### 擬似言語", "", "```text", ...p.code.map((l, i) => `${String(i + 1).padStart(2)}  ${l}`), "```", "");
  out.push("### 解答群", "", `| 記号 | ${p.blanks.map((b) => `【${b}】`).join(" | ")} |`, `|---|${p.blanks.map(() => "---").join("|")}|`);
  for (const [id, cells] of Object.entries(p.choices)) out.push(`| ${id} | ${cells.map((c) => c.replaceAll("\n", " / ")).join(" | ")} |`);
  out.push("", "### 具体例と選択肢ごとの結果", "", `| 選択肢 | ${p.examples.map((e) => e.label).join(" | ")} |`, `|---|${p.examples.map(() => "---").join("|")}|`);
  for (const v of verifyAll(p)) {
    const cells = p.examples.map((ex, i) => {
      const r = runChoice(p, ex, v.choiceId);
      const shown = p.format === "value" ? p.choiceValues?.[v.choiceId] : r.error ? "途中で停止" : answerOf(p, r);
      return `${v.matches[i] ? "合う" : "合わない"}（${typeof shown === "string" && shown === "途中で停止" ? shown : fmt(shown)}）`;
    });
    out.push(`| ${v.choiceId}${v.choiceId === p.answer ? "（正解）" : ""} | ${cells.join(" | ")} |`);
  }
  out.push("", `期待値：${p.examples.map((e) => `${e.label} → ${fmt(e.expected)}`).join("、")}`, "");
  const r = runChoice(p, p.examples[0]!, p.answer);
  out.push(`### メインの例（${p.examples[0]!.label}）の正解トレース`, "", "| # | 行 | 変数 |", "|---|---|---|");
  for (const s of r.trace) out.push(`| ${s.step} | ${s.line} | ${Object.entries(s.vars).map(([k, v]) => `${k} = ${fmt(v)}`).join("、")}${s.note ? `（${s.note}）` : ""} |`);
  out.push("", "- [ ] 擬似言語が原本と一致", "- [ ] 解答群が原本と一致", "- [ ] 正解の記号が解答例と一致", "");
}
out.push("---", "", `苦手タグ：${Object.values(MISTAKE_LABEL).join("、")}`, "");
writeFileSync(process.argv[2] ?? "review.md", out.join("\n"));
console.log("written");
