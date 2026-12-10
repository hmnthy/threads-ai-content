"use client";

// Khối 08 Post-retrieval của /rag-pipeline (RAG PR 4a commit 2; Thy chọn 2026-12-09: tách theo bước — rerank, thanh kéo
// N / K và danh sách cuối rời khối 07; một danh sách theo thứ tự cuối, mỗi dòng ghi hạng vào + mũi tên). Commit 3 (Thy
// chọn 2026-12-10): lọc Haiku, lọc gần trùng, MMR cùng khối này, theo thứ tự pipeline; mỗi thanh kéo nằm ở bước của nó,
// luôn hiện, tắt kèm lý do khi bước chưa bật.
// Nguồn: ADR-0041 bảng từng bước (Rerank, Lọc Haiku, Lọc gần trùng, MMR, Cắt top-K), Luật chung 5 / 6 / 7 / 8, mục "Mũi
// tên đổi hạng"; hợp đồng UI-0041-stable-rerank-ties, UI-0041-step-order. File riêng vì `RagPipelineView.tsx` đã > 2.300
// dòng (thẻ phạm vi PR 4a); phần dựng danh sách + chú giải ở lại đó vì dùng chung với khối 07.
import type { ReactNode } from "react";

import { ActionButton, H, RangeSlider, ToggleGroup, TYPE, type MethodStep } from "@/components/AppBlock";
import type { Rerank } from "@/lib/ragDemo/rerank.ts";
import {
  droppedNote,
  haikuFilterNote,
  LAMBDA_LABEL,
  LAMBDA_OFF,
  LAMBDA_SLIDER,
  lambdaNote,
  NEAR_DUPLICATE_SLIDER,
  nearDuplicateNote,
  POST_STEPS,
  type PostStepKey,
  ragNumber,
  RERANKS_SHOWN,
  sliderNumber,
  THRESHOLD_LABEL,
  THRESHOLD_OFF,
  TIED_NEAR_DUPLICATE_LIMIT,
  TOP_K_LABEL,
  TOP_K_SLIDER,
  TOP_N_LABEL,
  TOP_N_SLIDER,
  topKNote,
  topNNote,
} from "@/lib/ragPage";

export type PostSettings = {
  rerank: Rerank;
  topN: number;
  haikuFilter: boolean;
  nearDuplicate: boolean;
  threshold: number; // vị trí thanh kéo ngưỡng gần trùng 50–100
  mmr: boolean;
  lambda: number; // vị trí thanh kéo λ 0–100
  topK: number;
};

// Số đoạn một bộ lọc bỏ / nhận (null = bộ lọc tắt hoặc chưa có kết quả)
export type Dropped = { dropped: number; received: number } | null;

const ON_OFF = [
  { key: "off", label: "Off" },
  { key: "on", label: "On" },
] as const;

// `offReason` ≠ null = câu tự gõ: rerank và lọc Haiku VẪN HIỆN nhưng tắt, kèm câu vì sao (hợp đồng
// UI-0037-free-query-bm25-only; ADR-0041 Luật chung 9: lọc gần trùng, MMR, cắt top-K vẫn dùng được)
export function PostRetrievalControls({
  settings,
  offReason,
  haikuOffReason,
  haikuDropped,
  nearDropped,
  highestCosine,
  haikuPairs,
  update,
}: {
  settings: PostSettings;
  offReason: string | null;
  haikuOffReason: string | null;
  haikuDropped: Dropped;
  nearDropped: Dropped;
  highestCosine: number | null; // cosine cao nhất giữa 2 đoạn của cách chia đang chọn
  haikuPairs: { low: number; pairs: number };
  update: (patch: Partial<PostSettings>) => void;
}) {
  const typed = offReason !== null;
  const reranking = settings.rerank !== "none";
  const defaults = {
    topN: TOP_N_SLIDER.start,
    threshold: NEAR_DUPLICATE_SLIDER.start,
    lambda: LAMBDA_SLIDER.start,
    topK: TOP_K_SLIDER.start,
  };
  const moved = (Object.keys(defaults) as (keyof typeof defaults)[]).some((key) => settings[key] !== defaults[key]);
  return (
    <div className="flex flex-col gap-6">
      <Step id="rerank">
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
        {offReason !== null ? <Note>{offReason}</Note> : null}
        <Slider>
          <RangeSlider
            label={TOP_N_LABEL}
            value={settings.topN}
            min={TOP_N_SLIDER.min}
            max={TOP_N_SLIDER.max}
            step={TOP_N_SLIDER.step}
            valueText={`N = ${settings.topN}`}
            disabled={!reranking}
            onChange={(topN) => update({ topN })}
          />
        </Slider>
        <Note>{topNNote(reranking)}</Note>
      </Step>
      <Step id="haiku-filter">
        <ToggleGroup
          label="Haiku relevance filter"
          options={ON_OFF.map((option) => ({ ...option, disabled: haikuOffReason !== null && option.key === "on" }))}
          value={settings.haikuFilter ? "on" : "off"}
          onChange={(key) => {
            if (haikuOffReason === null) update({ haikuFilter: key === "on" });
          }}
        />
        {haikuOffReason !== null ? <Note>{haikuOffReason}</Note> : null}
        {haikuDropped !== null ? <Note>{droppedNote(haikuDropped.dropped, haikuDropped.received)}</Note> : null}
        <Note>{haikuFilterNote(haikuPairs.low, haikuPairs.pairs)}</Note>
      </Step>
      <Step id="near-duplicate">
        <ToggleGroup
          label="Near-duplicate filter"
          options={ON_OFF}
          value={settings.nearDuplicate ? "on" : "off"}
          onChange={(key) => update({ nearDuplicate: key === "on" })}
        />
        <Slider>
          <RangeSlider
            label={THRESHOLD_LABEL}
            value={settings.threshold}
            min={NEAR_DUPLICATE_SLIDER.min}
            max={NEAR_DUPLICATE_SLIDER.max}
            step={NEAR_DUPLICATE_SLIDER.step}
            valueText={sliderNumber(settings.threshold)}
            disabled={!settings.nearDuplicate}
            onChange={(threshold) => update({ threshold })}
          />
        </Slider>
        {!settings.nearDuplicate ? <Note>{THRESHOLD_OFF}</Note> : null}
        {nearDropped !== null ? <Note>{droppedNote(nearDropped.dropped, nearDropped.received)}</Note> : null}
        <Note>{nearDuplicateNote(settings.threshold, highestCosine)}</Note>
      </Step>
      <Step id="mmr">
        <ToggleGroup
          label="MMR"
          options={ON_OFF}
          value={settings.mmr ? "on" : "off"}
          onChange={(key) => update({ mmr: key === "on" })}
        />
        <Slider>
          <RangeSlider
            label={LAMBDA_LABEL}
            value={settings.lambda}
            min={LAMBDA_SLIDER.min}
            max={LAMBDA_SLIDER.max}
            step={LAMBDA_SLIDER.step}
            valueText={`λ = ${sliderNumber(settings.lambda)}`}
            disabled={!settings.mmr}
            onChange={(lambda) => update({ lambda })}
          />
        </Slider>
        {!settings.mmr ? <Note>{LAMBDA_OFF}</Note> : null}
        <Note>{lambdaNote()}</Note>
      </Step>
      <Step id="top-k">
        <Slider>
          <RangeSlider
            label={TOP_K_LABEL}
            value={settings.topK}
            min={TOP_K_SLIDER.min}
            max={TOP_K_SLIDER.max}
            step={TOP_K_SLIDER.step}
            valueText={`K = ${settings.topK}`}
            onChange={(topK) => update({ topK })}
          />
        </Slider>
        <Note>{topKNote()}</Note>
      </Step>
      {moved ? (
        <div>
          {/* Nhãn ngắn: kể đủ 4 giá trị thì nút (nowrap) rộng hơn khung 375px, trang cuộn ngang (tự kiểm
              2026-12-10); giá trị mặc định đã ghi ở ghi chú của từng thanh */}
          <ActionButton onClick={() => update(defaults)}>Reset the sliders to their defaults</ActionButton>
        </div>
      ) : null}
    </div>
  );
}

// Mỗi bước: tiêu đề h3 thật (vai "tiêu đề mục trong khối", 20px — Thy chọn 2026-12-10, commit 4) + một câu "làm gì"
// ở vai ghi chú, rồi nút / thanh kéo của bước
function Step({ id, children }: { id: PostStepKey; children: ReactNode }) {
  const step = POST_STEPS.find((entry) => entry.key === id)!;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <H level={3} className={TYPE.h3}>
          {step.title}
        </H>
        <p className={`m-0 ${TYPE.note}`}>{step.what}</p>
      </div>
      {children}
    </div>
  );
}

// Thanh kéo ở nửa trái (≥ 640px), cùng bề rộng ở mọi bước — không nhảy chỗ khi bật / tắt bước (Thy chọn 2026-12-10)
function Slider({ children }: { children: ReactNode }) {
  return <div className="grid gap-x-8 sm:grid-cols-2">{children}</div>;
}

function Note({ children }: { children: ReactNode }) {
  return <p className={`m-0 ${TYPE.note}`}>{children}</p>;
}

// Method khối 08 theo thứ tự pipeline. `promptVersion` = phiên bản prompt chấm Haiku (rerank và lọc dùng chung điểm)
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
      title: "Haiku relevance filter",
      // ADR-0041 hàng "Lọc Haiku": cả danh sách, kể cả "not reranked"; bước độc lập với lựa chọn rerank; Luật chung 6
      plain:
        "Drops every passage with a Claude Haiku score below 2 for the original question, across the whole list, including passages that were not reranked. It is a separate step from Haiku reranking and works with any reranking choice. The passages left keep their order and are numbered again from 1, so tied passages stay tied.",
    },
    {
      title: "Near-duplicate filter",
      // ADR-0041 hàng "Lọc gần trùng" + Luật chung 8 (cosine của chữ gốc, không kèm câu ngữ cảnh)
      plain:
        "Goes down the list and drops a passage whose cosine with a passage already kept above it reaches the threshold; a dropped passage does not cause any other drop. The cosine compares the embeddings of the passages’ original text, without the context sentence.",
      formula: [
        "drop d if max over kept s above d of cos(d, s) ≥ t",
        `t: the threshold slider, ${sliderNumber(NEAR_DUPLICATE_SLIDER.start)} by default`,
      ],
    },
    {
      title: "MMR (maximal marginal relevance)",
      // Carbonell & Goldstein 1998; ADR-0041 hàng MMR: rel = điểm bước chấm gần nhất min-max; xếp hết rồi mới cắt
      plain:
        "Picks passages one at a time until the list is used up (Carbonell and Goldstein, 1998). Each pick is the passage with the highest MMR value, which rewards relevance and penalizes similarity to the passages already picked. With reranking on, MMR reorders only the reranked passages; the “not reranked” passages stay after them. The top-K cut comes after.",
      formula: [
        "MMR(d) = λ · rel(d) − (1 − λ) · max over s in S of cos(d, s)",
        "rel(d): the score of the last scoring step (retrieval or reranking), rescaled to 0–1 over the list MMR receives; 0 for all if every score is equal",
        "S: passages already picked, empty at the first pick (no penalty) · cos: as in the near-duplicate filter",
        "equal values at a pick (6 decimals) → the passage that came first in the step before; it gets one rank, marked “tied at this pick”",
      ],
    },
    {
      title: "Rank going in and arrow",
      // ADR-0041 mục "Mũi tên đổi hạng": chỉ rerank và MMR; độ lớn = vị trí vào − vị trí ra; khoảng hạng chỉ quyết có vẽ
      plain:
        "Reranking and MMR are the only steps that reorder the list. Each passage they move shows its rank in the list that step received (“rerank: 15”, “MMR: 3”) and how many places that step moved it: ▲ up, ▼ down. Filters only drop passages, so they have no arrow.",
      formula: [
        "moved(d) = p_in(d) − p_out(d)",
        "p_in, p_out: position of passage d in the list the step received and in the list it returned; tied passages are taken one by one in a fixed order",
        "no arrow when the rank ranges in and out overlap, or when d is marked “not reranked” (below the top N when reranking is on)",
      ],
    },
    {
      title: "Top-K cut",
      plain: `The final list shows its first K passages (K = ${TOP_K_SLIDER.start} by default, a design choice), plus any passages tied with the Kth, marked “tied across the cut”. The correct answer’s rank is counted on the whole list, before the cut, so it can be larger than K.`,
    },
  ];
}

// Limits khối 08. `highest` = cosine cao nhất giữa 2 đoạn trên MỌI cách chia (đọc từ file, không chép số ADR)
export function postLimits(highest: number | null): string[] {
  return [
    // ADR-0039 D2: rerank chấm chữ gốc của đoạn, không kèm câu ngữ cảnh, để số cặp không nhân đôi
    "Both rerankers score the original question and the passage alone, without its context sentence, so the number of scored pairs does not double.",
    "The cross-encoder is run with a limit of 1,024 tokens per question–passage pair (a design choice; the model accepts more); every pair in this demo fits, so nothing is cut.",
    // Câu "drops nothing" chỉ đúng khi cosine cao nhất < ngưỡng mặc định — file khác (làm mới bộ bài) có thể vượt
    ...(highest === null || highest >= NEAR_DUPLICATE_SLIDER.start / 100
      ? []
      : [
          `Across all chunking methods, the highest cosine between two passages is ${highest.toFixed(3)}, so at the default threshold of ${sliderNumber(NEAR_DUPLICATE_SLIDER.start)} the near-duplicate filter drops nothing in this demo; lower the threshold to see it work.`,
        ]),
    TIED_NEAR_DUPLICATE_LIMIT,
  ];
}
