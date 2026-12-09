"use client";

// Khối 08 Post-retrieval của /rag-pipeline (RAG PR 4a commit 2; Thy chọn 2026-12-09: tách theo bước — rerank, thanh kéo
// N / K và danh sách cuối rời khối 07; một danh sách theo thứ tự sau rerank, mỗi dòng ghi hạng trước + mũi tên).
// Nguồn: ADR-0041 hàng "Rerank cross-encoder / Haiku" + "Cắt top-K", mục "Mũi tên đổi hạng"; hợp đồng
// UI-0041-stable-rerank-ties, UI-0041-step-order. File riêng vì `RagPipelineView.tsx` đã > 2.300 dòng (thẻ phạm vi PR
// 4a); phần dựng danh sách + chú giải ở lại đó vì dùng chung với khối 07.
import { ActionButton, ControlLabel, RangeSlider, ToggleGroup, TYPE, type MethodStep } from "@/components/AppBlock";
import type { Rerank } from "@/lib/ragDemo/rerank.ts";
import {
  postSliderNote,
  ragNumber,
  RERANKS_SHOWN,
  TOP_K_LABEL,
  TOP_K_SLIDER,
  TOP_N_LABEL,
  TOP_N_SLIDER,
} from "@/lib/ragPage";

export type PostSettings = { rerank: Rerank; topN: number; topK: number };

// Bộ chọn rerank + 2 thanh kéo. Thanh N chỉ khi có rerank (không rerank thì N không làm gì — như α chỉ khi Weighted).
// `offReason` ≠ null = câu tự gõ: 2 cách rerank VẪN HIỆN nhưng tắt, kèm câu vì sao (hợp đồng UI-0037-free-query-bm25-only)
export function PostRetrievalControls({
  settings,
  offReason,
  update,
}: {
  settings: PostSettings;
  offReason: string | null;
  update: (patch: Partial<PostSettings>) => void;
}) {
  const typed = offReason !== null;
  const reranking = settings.rerank !== "none";
  const moved = (reranking && settings.topN !== TOP_N_SLIDER.start) || settings.topK !== TOP_K_SLIDER.start;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <ControlLabel>Reranking (rescores the top of the list with a second model)</ControlLabel>
        <ToggleGroup
          label="Reranking"
          options={(["none", "cross_encoder", "haiku"] as const).map((key) => ({
            key,
            label: RERANKS_SHOWN[key],
            disabled: typed && key !== "none",
          }))}
          value={settings.rerank}
          onChange={(rerank) => {
            if (!typed) update({ rerank });
          }}
        />
        {offReason !== null ? <p className={`m-0 ${TYPE.note}`}>{offReason}</p> : null}
      </div>
      <div className="flex flex-col gap-2">
        <ControlLabel>{reranking ? "List sizes (N and K)" : "List size (K)"}</ControlLabel>
        <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {reranking ? (
            <RangeSlider
              label={TOP_N_LABEL}
              value={settings.topN}
              min={TOP_N_SLIDER.min}
              max={TOP_N_SLIDER.max}
              step={TOP_N_SLIDER.step}
              valueText={`N = ${settings.topN}`}
              onChange={(topN) => update({ topN })}
            />
          ) : null}
          <RangeSlider
            label={TOP_K_LABEL}
            value={settings.topK}
            min={TOP_K_SLIDER.min}
            max={TOP_K_SLIDER.max}
            step={TOP_K_SLIDER.step}
            valueText={`K = ${settings.topK}`}
            onChange={(topK) => update({ topK })}
          />
        </div>
        <p className={`m-0 ${TYPE.note}`}>{postSliderNote(reranking)}</p>
        {moved ? (
          <div>
            <ActionButton
              onClick={() =>
                update(reranking ? { topN: TOP_N_SLIDER.start, topK: TOP_K_SLIDER.start } : { topK: TOP_K_SLIDER.start })
              }
            >
              {reranking ? `Reset to N = ${TOP_N_SLIDER.start}, K = ${TOP_K_SLIDER.start}` : `Reset to K = ${TOP_K_SLIDER.start}`}
            </ActionButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// Method khối 08 (2 mục rerank + ngoại lệ hoà của Haiku chuyển từ khối 07). `promptVersion` = phiên bản prompt rerank
export function postMethodSteps(promptVersion: string): MethodStep[] {
  const retrieval = ragNumber("passages");
  return [
    {
      title: "Reranking the top N",
      // `rerankBlockSize`: nhóm hoà vắt mốc N vào cả khối; đuôi giữ điểm, nhóm hoà, khoảng hạng của bước trước
      plain: `Takes the list from block ${retrieval} and rescores only its top N passages (N = ${TOP_N_SLIDER.start} by default, a design choice), plus any passages tied with the Nth. Passages below them keep their order, rank and score from block ${retrieval} and are marked “not reranked”. Both rerankers score the original question, even when block ${ragNumber("transform")} rewrites it.`,
    },
    {
      title: "Cross-encoder reranking",
      plain:
        "Rereads the question and each passage together with BAAI/bge-reranker-v2-m3 and sorts them by its score (a raw logit: higher means more relevant).",
    },
    {
      title: "Claude Haiku reranking",
      plain: `Claude Haiku 5.5 (prompt version ${promptVersion}) gave each question–passage pair a score from 0 (not about the question’s topic) to 3 (answers the question directly); 2 or more is labelled “keep” (a design choice; on the prompt’s scale, 2 means “partly answers”). Equal scores keep the order of the step before, so they share a rank range only if they were already tied there, and two setups can rank the same passages differently.`,
    },
    {
      title: "Rank before and arrow",
      // ADR-0041 mục "Mũi tên đổi hạng": độ lớn = vị trí vào − vị trí ra; khoảng hạng chỉ quyết có vẽ hay không
      plain: `Each reranked passage shows its rank in block ${retrieval}’s list and how many places reranking moved it: ▲ up, ▼ down.`,
      formula: [
        "moved(d) = p_before(d) − p_after(d)",
        "p: position of passage d in that list; tied passages are taken one by one in a fixed order",
        "no arrow when the rank ranges before and after overlap, or when d is not reranked",
      ],
    },
    {
      title: "Top-K cut",
      plain: `The final list shows its first K passages (K = ${TOP_K_SLIDER.start} by default, a design choice), plus any passages tied with the Kth, marked “tied across the cut”. The correct answer’s rank is counted on the whole list, before the cut, so it can be larger than K.`,
    },
  ];
}

export const POST_LIMITS = [
  // ADR-0039 D2: rerank chấm chữ gốc của đoạn, không kèm câu ngữ cảnh, để số cặp không nhân đôi
  "Both rerankers score the original question and the passage alone, without its context sentence, so the number of scored pairs does not double.",
  "The cross-encoder is run with a limit of 1,024 tokens per question–passage pair (a design choice; the model accepts more); every pair in this demo fits, so nothing is cut.",
] as const;
