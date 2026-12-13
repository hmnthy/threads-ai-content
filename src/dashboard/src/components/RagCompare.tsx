"use client";

// Khối 09 "Compare two settings (A/B)" của /rag-pipeline (RAG PR 4b commit 3). Bản phác Thy duyệt 2026-12-12: nút "Keep
// current settings as A" (ActionButton sẵn, không nhân đôi ~15 điều khiển), B = trang hiện tại; phán quyết trong khung
// ANSWER rộng đủ trang (không Key numbers — L5); bảng A | B chỉ dòng cài đặt khác nhau + kết quả mỗi bên. Logic thuần ở
// `lib/ragCompare.ts` (có test); luật phán quyết `compareAB` (ADR-0041 đoạn "So A/B" + ADR-0042). File riêng vì
// `RagPipelineView.tsx` đã > 3.000 dòng. Bảng dùng `DataTable` chung của trang (`RagDataTable.tsx`), không viết bảng mới.
import { ActionButton, AnswerRow, MethodSection, Section, SubSection, TYPE, type MethodStep } from "@/components/AppBlock";
import { DataTable, type Column } from "@/components/RagDataTable";
import type { DemoFile, Question } from "@/lib/ragDemo/demoFile.ts";
import type { PipelineResult } from "@/lib/ragDemo/pipeline.ts";
import {
  abAnswer,
  abOutcome,
  abResult,
  passageCountSpread,
  remainingText,
  settingRows,
  topPassageText,
  type AbSettings,
  type SettingRow,
} from "@/lib/ragCompare";
import { pendingOf, ragNumber, ragShort } from "@/lib/ragPage";

// Cột của 2 bảng A | B: tên dòng, A, B — cùng bề rộng để 2 bảng thẳng cột với nhau
function columns(first: string): Column<SettingRow>[] {
  return [
    { header: first, width: "30%", cell: (row) => row.label },
    { header: "A (kept)", width: "35%", cell: (row) => row.a },
    { header: "B (this page now)", width: "35%", cell: (row) => row.b },
  ];
}

// `pinned` / `current` = cấu hình HIỆU LỰC của A / B (`effectiveSettings`: câu tự gõ chạy BM25 cho cả hai bên);
// `resultA` null = chưa giữ A; `resultB` null = câu tự gõ chưa có chữ
export function CompareBlock({
  demo,
  question,
  typedText,
  pinned,
  current,
  resultA,
  resultB,
  onKeep,
  onClear,
}: {
  demo: DemoFile;
  question: Question;
  typedText: string | null;
  pinned: AbSettings | null;
  current: AbSettings;
  resultA: PipelineResult | null;
  resultB: PipelineResult | null;
  onKeep: () => void;
  onClear: () => void;
}) {
  const typed = typedText !== null;
  const ab =
    pinned !== null && resultA !== null && resultB !== null
      ? abResult(demo, typed ? null : question, resultA, resultB)
      : null;
  const settings = pinned === null ? null : settingRows(demo, pinned, current);
  const answer =
    typedText === ""
      ? `Type a question in block ${ragNumber("question")} to compare A and B on it.`
      : abAnswer({ pinned: pinned !== null, same: settings?.same ?? false, typed, questionNumber: question.number, ab });
  // Chunk trúng của mỗi bên theo cách chia của bên đó (★ ở ô "First passage")
  const goldOf = (result: PipelineResult) =>
    new Set(typed ? [] : Object.values(question.gold_chunks[result.way] ?? {}).flat());
  const results: SettingRow[] =
    ab === null || resultA === null || resultB === null || pinned === null
      ? []
      : [
          ...(ab.verdict.kind === "no-verdict"
            ? []
            : [{ label: "Correct answer rank", a: abOutcome(ab.a, pinned.topK), b: abOutcome(ab.b, current.topK) }]),
          { label: "Passages before the top-K cut", a: remainingText(resultA), b: remainingText(resultB) },
          {
            label: "First passage",
            a: topPassageText(demo, resultA, goldOf(resultA)),
            b: topPassageText(demo, resultB, goldOf(resultB)),
          },
        ];
  return (
    <Section
      id="compare"
      n={ragNumber("compare")}
      short={ragShort("compare")}
      title="Compare two settings (A/B)"
      purpose="Keep the current settings as A, change any setting above, and see on the same question whether the correct answer ranks higher with A or with B, the page as it is now."
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <ActionButton onClick={onKeep}>Keep current settings as A</ActionButton>
          {pinned !== null ? <ActionButton onClick={onClear}>Clear A</ActionButton> : null}
        </div>
        <p className={`m-0 ${TYPE.note}`}>
          {pinned === null
            ? "A keeps every setting except the question. Nothing is kept yet."
            : "A keeps every setting except the question. Pressing the button again replaces A with the page as it is now."}
        </p>
      </div>
      <AnswerRow
        answer={answer}
        below={
          settings === null || ab === null ? undefined : (
            <SubSection
              title="A and B side by side"
              note={`Settings: only those that differ, plus chunking, which decides what a rank counts. Results: on the question chosen in block ${ragNumber("question")}.`}
            >
              <DataTable
                label="Settings that differ between A and B"
                columns={columns("Setting")}
                rows={settings.rows}
                rowKey={(row) => row.label}
                minWidth={280}
              />
              <DataTable
                label="Results of A and B on the same question"
                columns={columns("Result")}
                rows={results}
                rowKey={(row) => row.label}
                minWidth={280}
              />
            </SubSection>
          )
        }
      />
      <MethodSection steps={compareMethodSteps(demo)} limits={compareLimits(demo)} />
    </Section>
  );
}

// Method khối 09: cách giữ A, thứ được so, rồi 6 luật theo đúng thứ tự `compareAB`
export function compareMethodSteps(demo: DemoFile): MethodStep[] {
  const pending = pendingOf(demo);
  // Luật 2 / 3 chỉ xảy ra khi file còn phần chờ (định dạng 2); định dạng 3 không còn mục nào (Luật chung 8)
  const never = pending.context || pending.transformed ? "" : " With the current demo file this does not happen: every dense score is ready.";
  return [
    {
      title: "Keeping A",
      plain: `“Keep current settings as A” copies every setting in blocks ${ragNumber("chunking")} to ${ragNumber("post")}: chunking, context sentence, question rewriting, metadata filter, retrieval and its settings, reranking, both filters, MMR, and K. It does not copy the question. B is the page as it is now. Both sides run on the question chosen in block ${ragNumber("question")}, so choosing another question reruns A on it.`,
    },
    {
      title: "What is compared",
      plain: `The correct answer’s rank on each side’s final list, as in block ${ragNumber("post")}: counted on the whole list before the top-K cut, and given as a range such as “3–4” when tied passages could come in either order. Six rules decide the verdict, checked in this order; the first that applies decides.`,
    },
    {
      title: "Rule 1: no correct answer",
      plain:
        "Q10 and a typed question have no correct answer, so there is no verdict. The table shows how many passages each side keeps before the top-K cut and which passage comes first.",
    },
    {
      title: "Rule 2: in progress",
      plain: `If either side’s setup is in progress (it needs dense scores the demo file does not have yet), there is no clear winner.${never}`,
    },
    {
      title: "Rule 3: BM25 only",
      // Review vòng 1 (chặn): 2 nguyên nhân rơi về BM25 (`retrievalPlan`, Luật chung 8)
      plain: `When a Hybrid setup needs dense scores the demo file does not have yet (for a rewritten question, or for passages with a context sentence), it ranks by BM25 alone (“BM25 only”). If the other side did use dense similarity, there is no clear winner: the difference could come from the missing dense scores, not from the setting you changed. Set both sides to BM25 to compare.${never}`,
    },
    {
      title: "Rule 4: found against not found",
      plain:
        "If only one side ranks the correct answer (on the other it is not found, or a filter removed it), that side wins; if neither does, there is no clear winner. This rule also applies across chunking methods: whether the answer is found does not depend on how passages are counted.",
    },
    {
      title: "Rule 5: different chunking",
      plain: `If the two sides use different chunking methods, there is no clear winner. A rank counts passages, and the methods cut the same ${demo.units.length.toLocaleString("en-US")} content units into different numbers of passages, ${passageCountSpread(demo)}. So “rank 3” on one side and “rank 2” on the other do not measure the same thing. Each side still shows its rank.`,
    },
    {
      title: "Rule 6: rank ranges",
      plain:
        "Otherwise the two rank ranges are compared. Ranges that share any rank, including one end (such as 3–4 and 4–5), overlap: no clear winner. Otherwise the side with the lower rank, nearer the top of the list, wins.",
    },
  ];
}

// Số đo 2026-12-13 (script `data/rag_demo/measure/expand_ab.mjs` ở thư mục chính, file demo sha256 2b7c46f4e064): BM25
// cả hai bên, mọi lựa chọn khác mặc định, A = No rewrite, B = Expand, 9 câu có đáp án × 7 cách chia = 63 ô; `compareAB`:
// B thắng 12 (Q6 cả 7, Q7 5), A thắng 7 (Q1 5, Q7 1, Q8 1), không phân định 44. Khớp mốc ADR-0041 (đo 2026-11-10)
export function compareLimits(demo: DemoFile): string[] {
  return [
    `One question at a time: a win shows which setup ranks the answer higher for this question only. The page has no measure over all ${demo.questions.length} questions, and one question allows no statistical test.`,
    "Rewriting does not always help. Measured on Dec 13, 2026, with BM25 on both sides and every other setting at its default: Expand against No rewrite, over the 9 questions that have an answer and the 7 chunking methods (63 cases).",
    "Expand wins 12 cases (all 7 for Q6), No rewrite wins 7 (5 of them for Q1), and 44 have no clear winner.",
    "Claude Haiku reranking and MMR depend on the step before them: equal Haiku scores keep the order of the step before, and MMR rescales the last scores it receives. So two setups that differ only before these steps can rank passages differently, even with the same Haiku scores.",
    "A is kept only while this page is open; it is not saved in the link.",
  ];
}
