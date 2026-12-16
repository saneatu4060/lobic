import type { Problem } from "../core/types";
import { r05q1 } from "./r05-q1";
import { r06q1 } from "./r06-q1";
import { r06q2 } from "./r06-q2";
import { r06q3 } from "./r06-q3";
import { smpq1 } from "./smp-q1";
import { smpq2 } from "./smp-q2";
import { smpq3 } from "./smp-q3";
import { smpq4 } from "./smp-q4";

/** 登録済みの問題（Stageの順）。ここに足した問題は tests/problems.test.ts で必ず検証される。 */
export const problems: Problem[] = [smpq1, r06q1, smpq2, r06q2, smpq3, smpq4, r05q1, r06q3];
