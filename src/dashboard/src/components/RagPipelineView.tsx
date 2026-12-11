"use client";

import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import {
  ActionButton,
  AnswerRow,
  Bullets,
  ControlLabel,
  H,
  Legend,
  LoadError,
  MatchText,
  MethodSection,
  MultiToggleGroup,
  RangeSlider,
  Section,
  SubSection,
  TermMore,
  TextField,
  ToggleGroup,
  TYPE,
  UnitText,
  type KeyNumber,
} from "@/components/AppBlock";
import { MIX_MAX, MIX_MIN } from "@/components/PostingTimeHeatmap";
import { postLimits, postMethodSteps, PostRetrievalControls } from "@/components/RagPostRetrieval";
import { TermGroups, type TermGroup } from "@/components/TermGlossary";
import { getRagDemoFile } from "@/lib/api";
import { count } from "@/lib/landing";
import { goldAnswer, type GoldAnswer } from "@/lib/ragDemo/answer.ts";
import { BM25_SLIDERS, bm25Params } from "@/lib/ragDemo/bm25.ts";
import {
  LLM_MAX_SCORE,
  parseDemoFile,
  WAYS,
  type DemoFile,
  type Passage,
  type Question,
  type Unit,
  type Way,
} from "@/lib/ragDemo/demoFile.ts";
import {
  chunkParts,
  cosineOf,
  haikuKeeps,
  haikuScore,
  NO_METADATA_FILTER,
  straddlingChunks,
  type MetadataSelection,
  type ThreadPart,
} from "@/lib/ragDemo/filters.ts";
import { DEFAULT_PIPELINE, runPipeline, type FilterStep, type PipelineResult } from "@/lib/ragDemo/pipeline.ts";
import { RRF_K } from "@/lib/ragDemo/fuse.ts";
import { matchSpans, queryMatcher, type QueryMatcher } from "@/lib/ragDemo/highlight.ts";
import type { Rerank } from "@/lib/ragDemo/rerank.ts";
import {
  buildWayIndex,
  contextEffective,
  TRANSFORMS,
  type Fusion,
  type Retriever,
  type Transform,
} from "@/lib/ragDemo/retrieve.ts";
import type { Row } from "@/lib/ragDemo/rank.ts";
import {
  ALPHA_LABEL,
  ALPHA_SLIDER,
  filtersDroppedNote,
  haikuLowPairs,
  MMR_LIST_NOTE,
  mmrPicked,
  notRerankedRule,
  MOVED_NAME,
  MOVED_RULE,
  movedText,
  stepMarks,
  stepMarkText,
  type StepMark,
  ordinal,
  postAnswer,
  rerankedNote,
  retrievalOnly,
  TOP_K_SLIDER,
  TOP_N_SLIDER,
  FUSION_LIMITS,
  FUSIONS_SHOWN,
  fusionNote,
  METADATA_FIELDS,
  metadataActive,
  metadataKeptSentence,
  METADATA_RULES,
  metadataSource,
  monthOptions,
  monthsSentence,
  monthText,
  PARTS_SHOWN,
  straddleSentence,
  topicIdOf,
  topicKeyOf,
  topicOptions,
  answerSentence,
  emptyListSentence,
  searchedOf,
  TYPED_LABEL,
  TYPED_LIMITS,
  TYPED_MAX,
  TYPED_METHOD,
  TYPED_PLACEHOLDER,
  shownNote,
  typedOffReason,
  typedPassagesAnswer,
  typedQuestionAnswer,
  typedTransformAnswer,
  BM25_PARAMS_METHOD,
  BM25_SLIDER_LABELS,
  BM25_SLIDER_LIMITS,
  BM25_SLIDER_NOTE,
  bm25ParamsLine,
  characterCount,
  sliderNumber,
  LAMBDA_SLIDER,
  NEAR_DUPLICATE_SLIDER,
  usesBm25,
  chunkingAnswer,
  chunkStats,
  CONTEXT_SHOWN,
  contextCopy,
  embeddingMethodText,
  cosinePairs,
  cosineSpread,
  cosineText,
  inProgressText,
  NEIGHBOURS,
  pipelineAnswer,
  subQueryRows,
  transformAnswer,
  transformMerges,
  TRANSFORMS_SHOWN,
  nearestPassages,
  pendingOf,
  type Searched,
  rankedBy,
  rankedNote,
  unitPassagesNote,
  type ChunkStats,
  type CosinePair,
  type CosineSpread,
  examplesHeading,
  examplesPointer,
  goldRankNote,
  goldUnitsSentence,
  honestExamples,
  markedParts,
  MATCH_LIMIT,
  MATCH_METHOD,
  MATCH_NAME,
  MATCH_TERM,
  matchLegend,
  nonGoldKept,
  scoreText,
  showEmoji,
  THREADS_EMOJI,
  outcomeText,
  PIPELINE_STEPS,
  QUESTION_TESTS,
  STEP_STATUS_SHOWN,
  type StepStatus,
  quartiles,
  ragNumber,
  ragShort,
  rankText,
  RETRIEVERS_SHOWN,
  scoreName,
  WAYS_SHOWN,
} from "@/lib/ragPage";

// Trang /rag-pipeline bản đầu (Thy chốt 2026-11-12, phạm vi + lý do: `docs/design/ui-contract-audit.md`, mục
// "`/rag-pipeline` — trang bản đầu thu hẹp"; khối Loading thêm sau, phương án A; bản đồ pipeline thêm sau): 5 khối theo khuôn chung (Section → lựa chọn → câu trả lời + Key
// numbers → bằng chứng → Method and limits mở sẵn), chỉ component có sẵn của AppBlock. Engine chạy trong trình duyệt
// (`lib/ragDemo/`); các bước bản đầu chưa hiện giữ mặc định của `DEFAULT_PIPELINE` (không biến đổi câu hỏi, câu ngữ
// cảnh tắt, lọc và MMR tắt, top-N = 20, top-K = 10). PR 2b: khối Chunking riêng + công tắc câu ngữ cảnh.

// Thy chọn D2 (2026-11-26): MỘT lựa chọn cách chia (và công tắc câu ngữ cảnh) chung cho khối Chunking và khối kết quả —
// hai lựa chọn riêng dễ khiến người xem đọc đoạn của cách A nhưng kết quả tìm là cách B. Cả 2 khối hiện cùng bộ nút
// (`ChunkingControls`) trỏ vào cùng một state.
// RAG PR 3a: thêm `transform` (khối 06 Pre-retrieval) — cũng một state dùng chung với khối kết quả, như D2
// RAG PR 3b: thêm `k1`, `b` = VỊ TRÍ nguyên của 2 thanh kéo (giá trị = vị trí / 100, ADR-0041 Luật chung 5); giữ nguyên
// khi đổi sang Dense (thanh kéo ẩn) để quay lại BM25 / Hybrid thấy đúng vị trí cũ
// RAG PR 3b commit 2: `source` = câu hỏi cố định hay câu tự gõ; `typed` = chữ đã gõ (giữ khi quay về câu cố định). Ở câu
// tự gõ, trang chạy cấu hình hiệu lực BM25 / không biến đổi / không rerank (`effectiveSettings`) nhưng KHÔNG ghi đè
// lựa chọn của người xem cho câu cố định — quay lại Q1 thấy đúng lựa chọn cũ
type Settings = {
  question: number;
  source: "fixed" | "typed";
  typed: string;
  way: Way;
  context: boolean;
  transform: Transform;
  retriever: Retriever;
  rerank: Rerank;
  k1: number;
  b: number;
  // RAG PR 4a commit 1: cách trộn + vị trí thanh kéo α (chỉ dùng khi Hybrid; giữ khi đổi bộ tìm, như k1 / b) và lọc
  // metadata (chạy trước bước tìm; câu tự gõ vẫn dùng được — ADR-0041 Luật chung 9)
  fusion: Fusion;
  alpha: number;
  metadata: MetadataSelection;
  // RAG PR 4a commit 2: thanh kéo N (cỡ khối rerank) và K (số đoạn danh sách cuối hiện) của khối 08; giá trị nguyên
  topN: number;
  topK: number;
  // RAG PR 4a commit 3: lọc Haiku, lọc gần trùng (vị trí thanh kéo ngưỡng 50–100), MMR (vị trí λ 0–100) — công tắc
  // mặc định tắt (ADR-0041 Luật chung 1); thanh kéo giữ vị trí khi tắt bước, như k1 / b
  haikuFilter: boolean;
  nearDuplicate: boolean;
  threshold: number;
  mmr: boolean;
  lambda: number;
};

// Mặc định khi mở trang (ADR-0041): câu 1, recursive 500, câu ngữ cảnh tắt, không biến đổi, hybrid RRF, chưa rerank,
// k1 = 1,2 / b = 0,75
const START: Settings = {
  question: 1,
  source: "fixed",
  typed: "",
  way: DEFAULT_PIPELINE.way,
  context: DEFAULT_PIPELINE.context,
  transform: DEFAULT_PIPELINE.transform,
  retriever: DEFAULT_PIPELINE.retriever,
  rerank: DEFAULT_PIPELINE.rerank,
  k1: BM25_SLIDERS.k1.start,
  b: BM25_SLIDERS.b.start,
  fusion: DEFAULT_PIPELINE.fusion,
  alpha: DEFAULT_PIPELINE.alpha,
  metadata: NO_METADATA_FILTER,
  topN: TOP_N_SLIDER.start,
  topK: TOP_K_SLIDER.start,
  haikuFilter: DEFAULT_PIPELINE.haikuFilter,
  nearDuplicate: DEFAULT_PIPELINE.nearDuplicate,
  threshold: DEFAULT_PIPELINE.nearDuplicateThreshold,
  mmr: DEFAULT_PIPELINE.mmr,
  lambda: DEFAULT_PIPELINE.lambda,
};

// Mặc định của K cho chữ không theo trạng thái (bảng thuật ngữ); khối 07 / 08 dùng `settings.topK`
const K_DEFAULT = TOP_K_SLIDER.start;

// Cấu hình thật sự chạy: câu tự gõ chỉ BM25, không biến đổi, không rerank, không lọc Haiku (ADR-0041 Luật chung 9 — engine ném lỗi nếu
// nhận câu tự gõ với bước khác). Trang hiện nút theo cấu hình này; các nút không chạy được tắt kèm lý do
function effectiveSettings(settings: Settings): Settings {
  return settings.source === "typed"
    ? { ...settings, retriever: "bm25", transform: "none", rerank: "none", haikuFilter: false }
    : settings;
}

// Ngôn ngữ gốc của 10 câu hỏi cố định (ADR-0037 D10: câu 6 tiếng Pháp, còn lại tiếng Việt)
function questionLanguage(question: Question): string {
  return question.number === 6 ? "French" : "Vietnamese";
}

// `provenance` khai báo `[key: string]: unknown` cho trường không thuộc engine: đọc có kiểm, không ép kiểu mù
function provenanceText(demo: DemoFile, read: (p: Record<string, unknown>) => unknown, fallback: string): string {
  const value = read(demo.provenance);
  return typeof value === "string" && value !== "" ? value : fallback;
}

// Bản dịch của một đoạn đến từ việc nào (`src/rag_demo/demo_file.py:266#_context_of`): đoạn là cả bài → việc
// `translate` (context null); đoạn khác → việc `context`, viết câu ngữ cảnh và dịch trong cùng một request
// (copy-reviewer vòng 3: nhãn phải ghi phiên bản prompt của đúng việc đã tạo ra bản dịch)
function translationJob(passage: { context: string | null }): "translate" | "context" {
  return passage.context === null ? "translate" : "context";
}

function promptVersion(demo: DemoFile, job: "rerank" | "translate" | "context" | "transform"): string {
  return provenanceText(
    demo,
    (p) => (p.prompt_versions as Record<string, unknown> | undefined)?.[job],
    "not recorded",
  );
}

// Câu vai trò: 2 việc dịch cùng phiên bản → ghi một số; khác nhau → ghi rõ việc nào cho đoạn nào
function translationVersions(demo: DemoFile): string {
  const whole = promptVersion(demo, "translate");
  const other = promptVersion(demo, "context");
  return whole === other
    ? `prompt version ${whole}`
    : `prompt version ${whole} for whole content units, ${other} for other passages, translated together with their context sentence`;
}

function rerankPromptVersion(demo: DemoFile): string {
  return promptVersion(demo, "rerank");
}

// Số content unit lúc đóng băng (ADR-0037 D2: 20; ADR-0040 bỏ 1 bài bị xoá) — file demo không ghi số này
const FROZEN_UNITS = 20;

function partText(parts: readonly string[]): string {
  if (parts.length > 1) return "spans the opening post and a follow-up post";
  return parts[0] === "opening" ? "opening post" : "follow-up post";
}

export function RagPipelineView() {
  const [demo, setDemo] = useState<DemoFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [settings, setSettings] = useState<Settings>(START);

  useEffect(() => {
    let alive = true;
    getRagDemoFile()
      .then((raw) => {
        if (alive) setDemo(parseDemoFile(raw));
      })
      .catch((err: unknown) => {
        // Chi tiết ở console; người xem thấy câu + nút thử lại (LoadError)
        console.error("rag-pipeline: could not load the demo file", err);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  // Index BM25 dựng lại khi đổi cách chia hoặc công tắc câu ngữ cảnh (thống kê của cả kho; ở "không chia" công tắc
  // không có hiệu lực — `buildWayIndex` tự coi là tắt)
  const index = useMemo(
    () => (demo ? buildWayIndex(demo, settings.way, settings.context) : null),
    [demo, settings.way, settings.context],
  );
  const question = demo?.questions.find((q) => q.number === settings.question) ?? null;
  const view = effectiveSettings(settings);
  // null = đang ở câu tự gõ; "" = chưa gõ gì (không chạy, khối kết quả nhắc gõ)
  const typedText = settings.source === "typed" ? settings.typed.trim() : null;
  const runs = useMemo(() => {
    if (!demo || !index || !question) return null;
    if (typedText === "") return null;
    const config = {
      ...DEFAULT_PIPELINE,
      way: view.way,
      context: view.context,
      transform: view.transform,
      retriever: view.retriever,
      rerank: view.rerank,
      bm25: bm25Params(view.k1, view.b),
      fusion: view.fusion,
      alpha: view.alpha,
      metadata: view.metadata,
      topN: view.topN,
      topK: view.topK,
      haikuFilter: view.haikuFilter,
      nearDuplicate: view.nearDuplicate,
      nearDuplicateThreshold: view.threshold,
      mmr: view.mmr,
      lambda: view.lambda,
    };
    const query = typedText === null ? { question } : { freeText: typedText };
    // Khối 07 hiện danh sách ngay sau bước tìm: chạy lại cùng cấu hình với mọi bước sau tắt (Thy chọn tách theo bước,
    // 2026-12-09); không có bước sau nào bật thì hai lần chạy cho cùng kết quả → dùng lại
    const final = runPipeline(demo, index, query, config);
    const plain = retrievalOnly(config);
    const sameAsFinal =
      plain.rerank === config.rerank &&
      plain.haikuFilter === config.haikuFilter &&
      plain.nearDuplicate === config.nearDuplicate &&
      plain.mmr === config.mmr;
    return { final, retrieved: sameAsFinal ? final : runPipeline(demo, index, query, plain) };
  }, [
    demo,
    index,
    question,
    typedText,
    view.way,
    view.context,
    view.transform,
    view.retriever,
    view.rerank,
    view.k1,
    view.b,
    view.fusion,
    view.alpha,
    view.metadata,
    view.topN,
    view.topK,
    view.haikuFilter,
    view.nearDuplicate,
    view.threshold,
    view.mmr,
    view.lambda,
  ]);

  if (failed) {
    return (
      <LoadError
        what="The demo data could not be loaded right now."
        onRetry={() => {
          setFailed(false);
          setAttempt((value) => value + 1);
        }}
      />
    );
  }
  if (!demo || !question || (!runs && typedText !== "")) {
    return (
      <div className="flex flex-col gap-10" aria-busy="true" aria-label="Loading the demo data">
        <div className="h-[320px] motion-safe:animate-pulse rounded-xl bg-bg-surface" />
        <div className="h-[640px] motion-safe:animate-pulse rounded-xl bg-bg-surface" />
      </div>
    );
  }

  // Câu tự gõ không có đáp án chốt trước → không hạng đáp án (ADR-0041 "Hạng của đáp án" mục 1). Hai hạng: sau bước tìm
  // (khối 07) và trên danh sách cuối (khối 08)
  const result = runs?.final ?? null;
  const retrieved = runs?.retrieved ?? null;
  const gold = result && typedText === null ? goldAnswer(question, result) : null;
  const goldRetrieved = retrieved && typedText === null ? goldAnswer(question, retrieved) : null;
  const update = (patch: Partial<Settings>) => setSettings((current) => ({ ...current, ...patch }));
  return (
    <div className="flex flex-col gap-10">
      <PipelineMapBlock />
      <LoadingBlock demo={demo} />
      <ChunkingBlock demo={demo} settings={view} update={update} />
      <EmbeddingBlock demo={demo} way={view.way} />
      <QuestionBlock demo={demo} question={question} settings={settings} update={update} />
      <TransformBlock demo={demo} question={question} typedText={typedText} settings={view} update={update} />
      <PassagesBlock
        demo={demo}
        question={question}
        typedText={typedText}
        settings={view}
        result={retrieved}
        gold={goldRetrieved}
        update={update}
      />
      <PostRetrievalBlock
        demo={demo}
        question={question}
        typedText={typedText}
        settings={view}
        result={result}
        gold={gold}
        before={goldRetrieved}
        received={retrieved?.final?.length ?? null}
        update={update}
      />
      <AboutBlock demo={demo} />
      <TermsBlock demo={demo} />
    </div>
  );
}

function QuestionBlock({
  demo,
  question,
  settings,
  update,
}: {
  demo: DemoFile;
  question: Question;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}) {
  const typed = settings.source === "typed";
  const typedText = settings.typed.trim();
  return (
    <Section
      id="question"
      n={ragNumber("question")}
      short={ragShort("question")}
      title="Pick a question"
      purpose={`Each of the ${demo.questions.length} fixed questions is built around one known difficulty for retrieval. On these ${demo.units.length} content units, some of those difficulties never push the answer out of first place. You can also type your own question, searched with BM25 only.`}
    >
      <div className="flex flex-col gap-5">
        {/* UI-0037-static-precomputed: câu hỏi cố định có nhãn "precomputed" */}
        <Control label="Fixed questions · precomputed">
          <ToggleGroup
            label="Question"
            mono
            options={demo.questions.map((q) => ({ key: String(q.number), label: `Q${q.number}` }))}
            // đang ở câu tự gõ → không nút nào bật
            value={typed ? null : String(question.number)}
            onChange={(key) => update({ question: Number(key), source: "fixed" })}
          />
        </Control>
        {/* RAG PR 3b: lựa chọn thứ 11 — gõ là chuyển sang câu tự gõ; chữ chỉ ở state của trang (không URL, không mạng) */}
        <TextField
          label={TYPED_LABEL}
          value={settings.typed}
          placeholder={TYPED_PLACEHOLDER}
          maxLength={TYPED_MAX}
          onChange={(value) => update({ typed: value, source: "typed" })}
        />
      </div>
      {typed ? (
        <AnswerRow
          answer={typedQuestionAnswer(typedText)}
          points={
            typedText === ""
              ? []
              : [
                  // chữ người xem gõ KHÔNG đi qua `rich()` (code-reviewer vòng 1: gõ "a**b**c" thì in đậm b, mất dấu *,
                  // trang hiện khác chữ đã gõ) — phần tử React, chữ gõ là text node thuần
                  <Fragment key="typed">
                    <strong className="font-semibold text-text-primary">Your question</strong> (searched as typed, in its own
                    language): “{typedText}”
                  </Fragment>,
                  `**Correct answer:** none fixed in advance, so block ${ragNumber("passages")} ranks passages without a verdict.`,
                ]
          }
        />
      ) : (
        /* reviewer 2026-11-12: khung ANSWER từng chứa chính câu hỏi — nay trả lời "câu này kiểm điều gì" */
        <AnswerRow
          answer={`Q${question.number} tests ${QUESTION_TESTS[question.number]}.`}
          points={[
            `**The question in English** (translation, for reading only): “${question.english}”`,
            // RAG PR 3a (lỗi chặn vòng 1): câu gốc chỉ được tìm khi khối 06 không thay nó; rerank luôn chấm câu gốc
            `**Original wording** (${questionLanguage(question)}; searched unless the option chosen in block ${ragNumber("transform")} replaces it, while Expand and Step-back search it alongside the new text; always the text both rerankers score): “${question.text}”`,
            `**Correct answer:** ${goldUnitsSentence(question)} It was fixed by post id before any retrieval ran, so no score decides it.`,
          ]}
        />
      )}
      <MethodSection
        steps={[
          {
            title: "Fixed questions",
            plain:
              "The questions and their correct content units were chosen before anything was retrieved. The questions are marked “precomputed”: their model scores (dense similarity, cross-encoder, Claude Haiku) were computed once in advance and stored in the demo file; your browser only ranks and sorts.",
          },
          // copy-reviewer RAG PR 3b commit 2 vòng 1 (lỗi chặn): ở câu tự gõ không có dòng tiếng Anh phía trên, khối 06
          // và rerank tắt → mục này chỉ đúng với câu cố định
          ...(typed
            ? []
            : [
                {
                  title: "English line",
                  plain: `The English question above is a translation for reading. Retrieval searches the original wording, the queries Claude Haiku wrote from it, or both, depending on the option chosen in block ${ragNumber("transform")}; both rerankers always score the original wording.`,
                },
              ]),
          { title: "Typed question", plain: TYPED_METHOD },
        ]}
        limits={[
          "Ten questions show mechanisms, one each; they are not a test set, so the page computes no accuracy from them.",
          ...TYPED_LIMITS,
        ]}
      />
    </Section>
  );
}

// Phần chung của danh sách xếp hạng ở khối 07 và khối 08 (RAG PR 4a commit 2): bộ tìm thật sự xếp, danh sách trước /
// sau cắt top-K, đoạn đáp án, bộ tô từ khớp, dòng không có từ tô, số câu con khi gộp
function useListView(
  demo: DemoFile,
  question: Question,
  typed: boolean,
  settings: Settings,
  result: PipelineResult | null,
) {
  const ranker = result === null ? settings.retriever : rankedBy(settings.retriever, result.retrieval.plan.status);
  const ranked = result?.final ?? [];
  const shown = result?.cut ? ranked.slice(0, result.cut.shown) : [];
  // Câu tự gõ không có đoạn trúng nào để đánh dấu ★
  const goldChunks = new Set(typed ? [] : Object.values(question.gold_chunks[settings.way]).flat());
  const withContext = contextEffective(settings.way, settings.context);
  // Từ khớp để tô (RAG PR 3b commit 3, ADR-0037 D4): từ của đúng các câu BM25 đã tìm trong lần chạy này. BM25 không chạy
  // (Dense, "in progress", chưa có kết quả) → null: không tô gì, chú giải nói vì sao
  const bm25Queries = result?.retrieval.bm25?.subQueries ?? null;
  const matcher = useMemo(
    () => (bm25Queries === null ? null : queryMatcher(bm25Queries.map((sub) => sub.text))),
    [bm25Queries],
  );
  // Dòng đang hiện mà không có từ tô nào (chữ gốc lẫn câu ngữ cảnh BM25 đã đọc): chỉ có khi Hybrid trộn thêm danh sách
  // dense — chú giải khi đó nói đoạn ấy do dense tìm thấy
  const unmarkedRow =
    matcher !== null &&
    shown.some((row) => {
      const passage = demo.passages[demo.ways[settings.way][row.chunk].passage];
      const inContext =
        withContext && passage.context !== null ? matchSpans(passage.context, matcher).length : 0;
      return matchSpans(passage.text, matcher).length + inContext === 0;
    });
  // Số câu con khi cách biến đổi qua bước gộp: điểm của dòng là tổng RRF (nhãn `scoreName`)
  const mergedQueries = transformMerges(settings.transform) ? subQueryRows(question, settings.transform).length : null;
  return { ranker, ranked, shown, goldChunks, withContext, matcher, unmarkedRow, mergedQueries };
}

function PassagesBlock({
  demo,
  question,
  typedText,
  settings,
  result,
  gold,
  update,
}: {
  demo: DemoFile;
  question: Question;
  typedText: string | null; // null = câu cố định; "" = câu tự gõ chưa có chữ (result null)
  settings: Settings; // cấu hình hiệu lực (`effectiveSettings`)
  result: PipelineResult | null;
  gold: GoldAnswer | null;
  update: (patch: Partial<Settings>) => void;
}) {
  const typed = typedText !== null;
  const searched = searchedOf(typed, settings.transform);
  const fixedCount = demo.questions.length;
  const total = demo.ways[settings.way].length;
  const pending = pendingOf(demo);
  const K = settings.topK;
  // RAG PR 4a commit 2: khối này dừng ở bước tìm (rerank ở khối 08) → câu chữ đọc cấu hình không rerank
  const retrieval: Settings = { ...settings, rerank: "none" };
  // "dense trần cần phần còn chờ" (câu ngữ cảnh bật + Dense): không có danh sách nào — khối không in số nào, kể cả 0
  // (0 đoạn đã xếp là kết quả thật của BM25, khác với "chưa tính")
  const inProgress = result !== null && result.final === null;
  const bm25Only = result !== null && result.retrieval.plan.status === "bm25-only";
  const { ranker, ranked, shown, goldChunks, withContext, matcher, unmarkedRow, mergedQueries } = useListView(
    demo,
    question,
    typed,
    settings,
    result,
  );
  // RAG PR 4a: lọc metadata đang bỏ bớt đoạn → các câu "every passage" phải nói "every passage the filter keeps"
  const filtered = result !== null && result.candidates.length < total;
  const listEmpty = result !== null && result.final !== null && result.final.length === 0;
  // Nguyên nhân "in progress" (chỉ file định dạng 2): phần chờ nào cấu hình đang cần
  const cause = {
    context: pending.context && withContext,
    transformed: pending.transformed && settings.transform !== "none",
  };
  // Số dòng thật đang hiện: nhóm hoà vắt mốc K hiện cả nhóm (> K), danh sách ngắn hơn K (< K) — ux-reviewer vòng 1
  // Hộp số chỉ hiện khi có danh sách (`inProgress` hoặc câu tự gõ còn trống → không có hộp, xem AnswerRow bên dưới)
  const noList = inProgress || result === null;
  // Câu tự gõ: bỏ hẳn ô "Correct answer rank" (luôn "—") — L5, như trạng thái "in progress" (Thy cho sửa ngay 2026-12-01)
  const rankNumber: KeyNumber[] = typed
    ? []
    : [
        {
          value: gold && gold.main.kind === "rank" ? rankText(gold.main.from, gold.main.to) : "—",
          label: "Correct answer rank",
          term: "answer-rank",
          note: goldRankNote(question, K),
        },
      ];
  const keyNumbers: KeyNumber[] = [
    ...rankNumber,
    {
      value: count(ranked.length),
      label: "Passages ranked",
      term: "passage",
      share: { part: ranked.length, whole: total, of: `${count(total)} passages` },
      note: rankedNote(ranker, searched, filtered, retrieval),
    },
    { value: count(shown.length), label: "Passages shown", term: "top-k", note: shownNote(shown.length, K) },
  ];
  const answer = typed
    ? typedPassagesAnswer(typedText, ranked.length, result?.emptyAfter ?? null, filtered)
    : inProgress
      ? inProgressText("dense", cause)
      : answerSentence(question, gold, K, searched, listEmpty);
  return (
    <Section
      id="passages"
      n={ragNumber("passages")}
      short={ragShort("passages")}
      title="What retrieval finds"
      purpose={`Choose how the content units are cut into passages, whether the question is rewritten, which content units are searched, and how passages are retrieved and fused; the ranking below updates at once. Block ${ragNumber("post")} then reranks this list.`}
    >
      <div className="flex flex-col gap-5">
        <ChunkingControls
          demo={demo}
          settings={settings}
          update={update}
          shared={`The same settings as block ${ragNumber("chunking")}: changing them here changes them there.`}
        />
        <TransformControls
          settings={settings}
          update={update}
          shared={`The same setting as block ${ragNumber("transform")}, which shows the rewritten queries.`}
          offReason={typed ? typedOffReason("transform", fixedCount) : null}
        />
        {/* RAG PR 4a (Thy chọn 2026-12-09): lọc metadata là lựa chọn đầu của bước tìm — đúng thứ tự chạy lọc → tìm */}
        <MetadataControls demo={demo} settings={settings} update={update} kept={result?.candidates.length ?? null} />
        {/* RAG PR 3b: câu tự gõ → Dense / Hybrid và 2 cách rerank VẪN HIỆN nhưng tắt, kèm một câu vì sao (hợp đồng
            UI-0037-free-query-bm25-only); bấm nút còn bật không ghi đè lựa chọn của câu cố định */}
        <Control label="Retrieval (how passages are found)">
          <ToggleGroup
            label="Retrieval"
            options={(["bm25", "dense", "hybrid"] as const).map((key) => ({
              key,
              label: RETRIEVERS_SHOWN[key],
              disabled: typed && key !== "bm25",
            }))}
            value={settings.retriever}
            onChange={(retriever) => {
              if (!typed) update({ retriever });
            }}
          />
          {typed ? <p className={`m-0 ${TYPE.note}`}>{typedOffReason("retrieval", fixedCount)}</p> : null}
        </Control>
        {/* RAG PR 3b (Thy chọn 2026-12-01): k1 / b cạnh bộ chọn Retrieval, chỉ khi BM25 tham gia (BM25 / Hybrid) */}
        {usesBm25(settings.retriever) ? <Bm25Sliders settings={settings} update={update} /> : null}
        {/* RAG PR 4a: cách trộn chỉ có nghĩa khi Hybrid (một bộ tìm thì không có bước trộn — ADR-0041) */}
        {settings.retriever === "hybrid" ? <FusionControls settings={settings} update={update} /> : null}
      </div>
      <AnswerRow
        answer={answer}
        points={noList || typed ? [] : unitPoints(question, gold, searched, K)}
        // "in progress" / câu tự gõ còn trống: không số nào có giá trị, không có danh sách → bỏ hộp số, chú giải và danh
        // sách; câu trả lời trải hết bề rộng (L5: không chừa cột phải toàn "—", không khung rỗng để lại khoảng trống)
        keyNumbers={noList ? undefined : keyNumbers}
        // Chú giải ở cột trái, cạnh hộp Key numbers: lấp khoảng trống ~330px dưới ANSWER ở 1440 (ux-reviewer 2026-11-12)
        extra={
          noList ? undefined : (
            <PassagesNotes
              hasAnswer={!typed}
              settings={retrieval}
              fallbackNote={bm25Only ? inProgressText("hybrid", cause) : null}
              shown={shown}
              moved={false}
              legend={contextCopy(pending).legend}
              matchRule={matchLegend(
                ranker,
                searched,
                matcher !== null && matcher.folded.size > 0,
                unmarkedRow,
                withContext,
                retrieval,
              )}
            />
          )
        }
        below={
          noList ? undefined : shown.length === 0 ? (
            // câu tự gõ: câu trả lời đã nói "No passage shares a word…" → không lặp ở dưới
            typed ? undefined : (
              <p className={`m-0 ${TYPE.body}`}>{emptyListSentence(searched, result?.emptyAfter ?? null, filtered)}</p>
            )
          ) : (
            <ol className="m-0 flex list-none flex-col p-0">
              {shown.map((row, i) => (
                <PassageRow
                  key={row.chunk}
                  demo={demo}
                  way={settings.way}
                  row={row}
                  position={i + 1}
                  k={K}
                  retriever={ranker}
                  rerank="none"
                  isGold={goldChunks.has(row.chunk)}
                  withContext={withContext}
                  mergedQueries={mergedQueries}
                  fusion={settings.fusion}
                  matcher={matcher}
                />
              ))}
            </ol>
          )
        }
      />
      <MethodSection
        steps={[
          // Bước Chunking chuyển sang Method của khối Chunking (PR 2b)
          // RAG PR 4a: lọc metadata đứng trước bước tìm (ADR-0041 Luật chung 1); BM25 giữ thống kê cả kho như Lucene
          {
            title: "Metadata filter",
            plain:
              "Runs before retrieval and keeps only the passages whose content unit matches what you selected. A passage that spans the opening post and a follow-up post matches both parts. BM25 still takes its word statistics from every passage, as Elasticsearch does, so filtering leaves each passage’s BM25 score and cosine similarity unchanged; fused scores can still change, because ranks and rescaling are computed over the passages it keeps.",
          },
          {
            title: "BM25",
            plain:
              `Scores a passage by the query words it contains, giving more weight to rare words and less to long passages. Words are Vietnamese syllables; a question typed without diacritics is matched against passages with diacritics removed. ${MATCH_METHOD}`,
            formula: [
              "score(q, d) = Σ_(t ∈ q) IDF(t) · f(t, d) ÷ (f(t, d) + k_1 · (1 − b + b · |d| ÷ avgdl))",
              "IDF(t) = ln(1 + (N − n(t) + 0.5) ÷ (n(t) + 0.5))",
              `f(t, d): count of word t in passage d · |d|: passage length in words · avgdl: average length · N: passages · n(t): passages containing t · ${bm25ParamsLine(settings.k1, settings.b, settings.retriever)}`,
            ],
          },
          // RAG PR 3b: nghĩa của 2 thanh kéo — mục riêng (review vòng 1: đoạn BM25 đã quá 3 câu)
          { title: "BM25 settings k1 and b", plain: BM25_PARAMS_METHOD },
          {
            title: "Dense similarity",
            // RAG PR 3a: file định dạng 3 có vector của đoạn kèm câu ngữ cảnh + của câu biến đổi; chữ câu ngữ cảnh ở
            // `contextCopy` (một nguồn có test theo cấu trúc, Thy chọn 2026-11-27)
            plain: [
              "The question and each passage are turned into vectors by OpenAI text-embedding-3-small; passages close in meaning score high even with no shared word.",
              pending.transformed ? null : `With a rewrite chosen in block ${ragNumber("transform")}, each query it gives is turned into a vector the same way.`,
              contextCopy(pending).denseMethod,
            ]
              .filter((part): part is string => part !== null)
              .join(" "),
            formula: ["cos(q, d) = (q · d) ÷ (‖q‖ ‖d‖)"],
          },
          {
            title: "Hybrid (reciprocal rank fusion, RRF)",
            plain:
              `Gives a passage 1 ÷ (${RRF_K} + its rank) in the BM25 list and in the dense list, and adds the two, so a passage near the top of either list rises. Only ranks are used, not raw scores, because the two scores are on different scales.`,
            formula: [
              "RRF(d) = Σ_(lists) 1 ÷ (k + r(d))",
              `k = ${RRF_K} (Cormack et al., 2009) · r(d): rank of passage d in that list (tied passages get their average rank); a passage missing from a list adds nothing`,
            ],
          },
          // RAG PR 4a: 2 cách trộn theo điểm (ADR-0041 bảng từng bước; nguồn DBSF: Qdrant, kiểm mã nguồn 2026-11-10)
          {
            title: "Weighted fusion",
            plain:
              "Rescales each list’s scores to the range 0–1 over every passage left after the filter, counting BM25 scores of 0, then adds them with weights. If every score in a list is the same, that list adds nothing (a design choice).",
            formula: [
              "weighted(d) = α · m_dense(d) + (1 − α) · m_BM25(d)",
              // review vòng 1 (lỗi chặn): "· α" ngay sau m(x) đọc thành phép nhân → mỗi ký hiệu một dòng
              "m(x) = (x − min) ÷ (max − min); m = 0 for every passage when max = min",
              `α: the slider, ${sliderNumber(ALPHA_SLIDER.start)} by default (a design choice: equal weights)`,
            ],
          },
          {
            title: "Distribution-based score fusion (DBSF)",
            plain:
              "Rescales each list by its own mean and spread, as the Qdrant vector database does, then adds the two values. One extreme score stretches a min-max scale for all the others; here it moves the mean and spread less. Scores are not cut to 0–1.",
            formula: [
              "DBSF(d) = Σ_(lists) (x(d) − (μ − 3σ)) ÷ (6σ)",
              "μ, σ: mean and sample standard deviation of that list’s scores over every passage left after the filter, counting BM25 scores of 0 (a design choice; Qdrant uses the results each query returns) · if all scores are equal, or there is one passage, each gets 0.5",
            ],
          },
          // RAG PR 4a commit 2: 2 mục rerank + ngoại lệ Haiku của "Ranks and ties" sang Method khối 08
          {
            title: "Ranks and ties",
            plain:
              "Scores are rounded to 6 decimals. Passages with equal rounded scores are tied: they share a rank range, shown as “3–4”, because no single order between them is more correct.",
          },
        ]}
        limits={[
          // chỉ với file còn phần chờ (định dạng 2, bản trên Blob tới lần publish kế tiếp)
          ...(pending.context || pending.transformed
            ? [
                "With a rewrite or the context sentence on, only BM25 uses them: dense similarity for rewritten questions and for passages with their context sentence is not computed yet, so Dense shows “in progress” and Hybrid falls back to BM25.",
              ]
            : []),
          "With 19 content units, a different setup often moves the answer by only a few ranks; the page shows mechanisms, not which setup is best.",
          ...BM25_SLIDER_LIMITS,
          ...FUSION_LIMITS,
          MATCH_LIMIT,
        ]}
      />
    </Section>
  );
}

// Khối 08 Post-retrieval (RAG PR 4a commit 2, Thy chọn 2026-12-09): rerank + thanh kéo N / K + danh sách cuối. Commit 3
// (Thy chọn 2026-12-10): lọc Haiku, lọc gần trùng, MMR cùng khối này, theo thứ tự pipeline; mỗi dòng ghi một dấu cho mỗi
// bước xếp lại ("rerank: 15 ▲ 14", "MMR: 3 ▲ 2"). Không bước nào bật → không lặp danh sách của khối 07 (cùng thứ tự),
// chỉ câu trả lời + Key numbers. `before` = hạng đáp án ở danh sách khối 07; `received` = số đoạn khối 07 xếp hạng
function PostRetrievalBlock({
  demo,
  question,
  typedText,
  settings,
  result,
  gold,
  before,
  received,
  update,
}: {
  demo: DemoFile;
  question: Question;
  typedText: string | null;
  settings: Settings; // cấu hình hiệu lực (`effectiveSettings`)
  result: PipelineResult | null;
  gold: GoldAnswer | null;
  before: GoldAnswer | null;
  received: number | null;
  update: (patch: Partial<Settings>) => void;
}) {
  const typed = typedText !== null;
  const searched = searchedOf(typed, settings.transform);
  const pending = pendingOf(demo);
  const K = settings.topK;
  const inProgress = result !== null && result.final === null;
  const { ranker, shown, goldChunks, withContext, matcher, unmarkedRow, mergedQueries } = useListView(
    demo,
    question,
    typed,
    settings,
    result,
  );
  const listEmpty = result !== null && result.final !== null && result.final.length === 0;
  const step = result?.rerank ?? null;
  const block = step === null ? 0 : step.output.filter((row) => !row.notReranked).length;
  // Bước của khối đang bật theo LỰA CHỌN (danh sách rỗng thì bước không chạy nhưng câu vẫn nói theo lựa chọn)
  const postOn = settings.rerank !== "none" || settings.haikuFilter || settings.nearDuplicate || settings.mmr;
  // Dấu hạng vào + mũi tên theo từng bước xếp lại (hàm thuần `stepMarks`, có test); dòng do MMR chọn
  const marks = useMemo(() => (result === null ? new Map<number, StepMark[]>() : stepMarks(result)), [result]);
  // chỉ dòng MMR thật sự chọn mang giá trị MMR (danh sách 1 đoạn đi qua nguyên vẹn — `mmrPicked`)
  const picked = useMemo(() => mmrPicked(result?.mmr ?? null), [result]);
  const haikuPairs = useMemo(() => haikuLowPairs(demo), [demo]);
  // Cosine cao nhất giữa 2 đoạn: của cách chia đang chọn (câu dưới thanh ngưỡng) và trên mọi cách chia (Limits) — đọc
  // từ file, không chép số ADR-0041 (đo trên file cũ)
  const highestHere = useMemo(() => cosineSpread(demo, settings.way)?.high.value ?? null, [demo, settings.way]);
  const highestAll = useMemo(() => {
    const values = WAYS.map((way) => cosineSpread(demo, way)?.high.value ?? null).filter((v): v is number => v !== null);
    return values.length === 0 ? null : Math.max(...values);
  }, [demo]);
  const droppedOf = (filter: FilterStep | null) =>
    filter === null ? null : { dropped: filter.dropped.length, received: filter.rows.length + filter.dropped.length };
  const haikuDropped = droppedOf(result?.haikuFilter ?? null);
  const nearDropped = droppedOf(result?.nearDuplicate ?? null);
  const firstFilter = haikuDropped ?? nearDropped;
  const droppedTotal = (haikuDropped?.dropped ?? 0) + (nearDropped?.dropped ?? 0);
  const cause = {
    context: pending.context && withContext,
    transformed: pending.transformed && settings.transform !== "none",
  };
  const noList = inProgress || result === null;
  const keyNumbers: KeyNumber[] = [
    ...(typed
      ? []
      : [
          {
            value: gold && gold.main.kind === "rank" ? rankText(gold.main.from, gold.main.to) : "—",
            label: "Final correct answer rank",
            term: "answer-rank",
            note: goldRankNote(question, K),
          },
        ]),
    ...(step === null
      ? []
      : [
          {
            value: count(block),
            label: "Passages reranked",
            term: "top-n",
            // mẫu số = danh sách rerank nhận (= khối 07), không phải danh sách cuối (lọc có thể đã bỏ bớt)
            share: { part: block, whole: step.output.length, of: `${count(step.output.length)} ranked passages` },
            note: rerankedNote(block, step.output.length, settings.topN),
          },
        ]),
    ...(firstFilter === null
      ? []
      : [
          {
            value: count(droppedTotal),
            label: "Passages dropped by filters",
            share: {
              part: droppedTotal,
              whole: firstFilter.received,
              of: `${count(firstFilter.received)} passages the filters receive`,
            },
            note: filtersDroppedNote(haikuDropped?.dropped ?? null, nearDropped?.dropped ?? null),
          },
        ]),
    {
      value: count(shown.length),
      label: "Passages shown",
      term: "top-k",
      note: shownNote(shown.length, K, droppedTotal > 0),
    },
  ];
  const answer =
    typedText === ""
      ? typedPassagesAnswer("", 0)
      : inProgress
        ? inProgressText("dense", cause)
        : postAnswer({
            question,
            typed,
            rerank: settings.rerank,
            haikuFilter: settings.haikuFilter,
            nearDuplicate: settings.nearDuplicate,
            mmr: settings.mmr,
            before: before?.main ?? null,
            after: gold?.main ?? null,
            block,
            received: received ?? undefined,
            k: K,
            searched,
            listEmpty,
          });
  const showList = !noList && postOn && !listEmpty;
  // Lọc Haiku làm rỗng danh sách (VD Q10): "no passages left after: …" (Luật chung 6) thay cho danh sách
  const emptyByPost = !noList && listEmpty && result?.emptyAfter === "haiku-filter";
  return (
    <Section
      id="post"
      n={ragNumber("post")}
      short={ragShort("post")}
      title="Where the answer lands"
      purpose={`Choose which steps run on block ${ragNumber("passages")}’s list, in pipeline order: reranking its top N passages, two filters, and MMR; then how many passages the final list shows (K). Each passage that reranking or MMR moved shows its rank going into that step and how far it moved.`}
    >
      <PostRetrievalControls
        settings={settings}
        offReason={typed ? typedOffReason("rerank", demo.questions.length) : null}
        haikuOffReason={typed ? typedOffReason("haiku-filter", demo.questions.length) : null}
        haikuDropped={haikuDropped}
        nearDropped={nearDropped}
        highestCosine={highestHere}
        haikuPairs={haikuPairs}
        update={update}
      />
      <AnswerRow
        answer={answer}
        points={noList || typed ? [] : unitPoints(question, gold, searched, K)}
        keyNumbers={noList ? undefined : keyNumbers}
        extra={
          !showList ? undefined : (
            <PassagesNotes
              hasAnswer={!typed}
              settings={settings}
              fallbackNote={null}
              shown={shown}
              moved={marks.size > 0}
              mmr={picked.size > 0}
              filtered={droppedTotal > 0}
              legend={contextCopy(pending).legend}
              matchRule={matchLegend(
                ranker,
                searched,
                matcher !== null && matcher.folded.size > 0,
                unmarkedRow,
                withContext,
                settings,
              )}
            />
          )
        }
        below={
          emptyByPost ? (
            <p className={`m-0 ${TYPE.body}`}>{emptyListSentence(searched, result?.emptyAfter ?? null)}</p>
          ) : !showList ? undefined : (
            <ol className="m-0 flex list-none flex-col p-0">
              {shown.map((row, i) => (
                <PassageRow
                  key={row.chunk}
                  demo={demo}
                  way={settings.way}
                  row={row}
                  position={i + 1}
                  k={K}
                  marks={marks.get(row.chunk) ?? []}
                  mmrPicked={picked.has(row.chunk)}
                  keep={
                    settings.rerank === "haiku" && !row.notReranked && !typed
                      ? haikuKeeps(haikuScore(demo, question, settings.way, row.chunk))
                      : null
                  }
                  retriever={ranker}
                  rerank={settings.rerank}
                  isGold={goldChunks.has(row.chunk)}
                  withContext={withContext}
                  mergedQueries={mergedQueries}
                  fusion={settings.fusion}
                  matcher={matcher}
                />
              ))}
            </ol>
          )
        }
      />
      <MethodSection steps={postMethodSteps(rerankPromptVersion(demo))} limits={postLimits(highestAll)} />
    </Section>
  );
}

// 2 thanh kéo BM25 (RAG PR 3b, hợp đồng `UI-0038-bm25-controls`): nghĩa bằng lời thường ở nhãn, mặc định + nguồn + tác
// động đo được ở câu dưới; nút về mặc định chỉ hiện khi đã kéo khỏi mặc định
function Bm25Sliders({ settings, update }: { settings: Settings; update: (patch: Partial<Settings>) => void }) {
  const moved = settings.k1 !== BM25_SLIDERS.k1.start || settings.b !== BM25_SLIDERS.b.start;
  return (
    <Control label="BM25 settings (k1 and b)">
      <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {(["k1", "b"] as const).map((key) => (
          <RangeSlider
            key={key}
            label={BM25_SLIDER_LABELS[key]}
            value={settings[key]}
            min={BM25_SLIDERS[key].min}
            max={BM25_SLIDERS[key].max}
            step={BM25_SLIDERS[key].step}
            valueText={`${key} = ${sliderNumber(settings[key])}`}
            onChange={(value) => update({ [key]: value })}
          />
        ))}
      </div>
      <p className={`m-0 ${TYPE.note}`}>{BM25_SLIDER_NOTE}</p>
      {moved ? (
        <div>
          <ActionButton onClick={() => update({ k1: BM25_SLIDERS.k1.start, b: BM25_SLIDERS.b.start })}>
            Reset to k1 = {sliderNumber(BM25_SLIDERS.k1.start)}, b = {sliderNumber(BM25_SLIDERS.b.start)}
          </ActionButton>
        </div>
      ) : null}
    </Control>
  );
}

// Lọc metadata (RAG PR 4a commit 1; ADR-0041 hàng "Lọc metadata", hợp đồng UI-0041-metadata-filter): 3 trường chọn
// nhiều (topic, tháng, phần của thread), không chọn = không lọc. Ghi chú nói thật: luật OR / AND, mốc ảnh chụp topic, số
// tháng của tập bài, số đoạn vắt qua 2 phần ở cách chia đang chọn, số đoạn bộ lọc giữ / bỏ. `kept` null = chưa có kết quả
function MetadataControls({
  demo,
  settings,
  update,
  kept,
}: {
  demo: DemoFile;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  kept: number | null;
}) {
  const selection = settings.metadata;
  const total = demo.ways[settings.way].length;
  const active = metadataActive(selection);
  const set = (patch: Partial<MetadataSelection>) => update({ metadata: { ...selection, ...patch } });
  const parts = (["opening", "continuation"] as const).map((key) => ({ key, label: PARTS_SHOWN[key] }));
  return (
    <Control label="Metadata filter (applied before retrieval)">
      <div className="flex flex-col gap-3">
        <MetadataField label={METADATA_FIELDS.topics}>
          <MultiToggleGroup
            label={METADATA_FIELDS.topics}
            options={topicOptions(demo)}
            value={selection.topics.map(topicKeyOf)}
            onChange={(keys) => set({ topics: keys.map(topicIdOf) })}
          />
        </MetadataField>
        <MetadataField label={METADATA_FIELDS.months}>
          <MultiToggleGroup
            label={METADATA_FIELDS.months}
            options={monthOptions(demo)}
            value={selection.months}
            onChange={(months) => set({ months })}
          />
        </MetadataField>
        <MetadataField label={METADATA_FIELDS.parts}>
          <MultiToggleGroup<ThreadPart>
            label={METADATA_FIELDS.parts}
            options={parts}
            value={selection.parts}
            onChange={(chosen) => set({ parts: chosen })}
          />
        </MetadataField>
      </div>
      <Bullets
        tone="muted"
        items={[
          active && kept !== null ? metadataKeptSentence(kept, total) : null,
          METADATA_RULES,
          metadataSource(demo.provenance.topics.cluster_run_at),
          `${monthsSentence(demo)} ${straddleSentence(straddlingChunks(demo, settings.way), total, settings.way)}`,
        ]}
      />
      {active ? (
        <div>
          <ActionButton onClick={() => update({ metadata: NO_METADATA_FILTER })}>Clear the filter</ActionButton>
        </div>
      ) : null}
    </Control>
  );
}

function MetadataField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className={TYPE.note}>{label}</span>
      {children}
    </div>
  );
}

// Cách trộn BM25 + dense (RAG PR 4a commit 1; ADR-0041 hàng "Trộn RRF / weighted / DBSF"): chỉ hiện khi Hybrid. Thanh
// kéo α chỉ khi weighted (RRF và DBSF không có trọng số); nút về mặc định chỉ hiện khi đã kéo khỏi 0,5 — như k1 / b
function FusionControls({ settings, update }: { settings: Settings; update: (patch: Partial<Settings>) => void }) {
  return (
    <Control label="Fusion (how the BM25 and dense lists are combined)">
      <ToggleGroup
        label="Fusion"
        options={(["rrf", "weighted", "dbsf"] as const).map((key) => ({ key, label: FUSIONS_SHOWN[key] }))}
        value={settings.fusion}
        onChange={(fusion) => update({ fusion })}
      />
      {settings.fusion === "weighted" ? (
        <div className="grid gap-x-8 sm:grid-cols-2">
          <RangeSlider
            label={ALPHA_LABEL}
            value={settings.alpha}
            min={ALPHA_SLIDER.min}
            max={ALPHA_SLIDER.max}
            step={ALPHA_SLIDER.step}
            valueText={`α = ${sliderNumber(settings.alpha)}`}
            onChange={(alpha) => update({ alpha })}
          />
        </div>
      ) : null}
      <p className={`m-0 ${TYPE.note}`}>{fusionNote(settings.fusion)}</p>
      {settings.fusion === "weighted" && settings.alpha !== ALPHA_SLIDER.start ? (
        <div>
          <ActionButton onClick={() => update({ alpha: ALPHA_SLIDER.start })}>
            Reset to α = {sliderNumber(ALPHA_SLIDER.start)}
          </ActionButton>
        </div>
      ) : null}
    </Control>
  );
}

// Nhãn đứng trên nhóm nút: kiểu chữ chung `ControlLabel` (reviewer 2026-11-12: từng là TYPE.th, lệch /analytics)
function Control({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <ControlLabel>{label}</ControlLabel>
      {children}
    </div>
  );
}

function unitPoints(question: Question, gold: GoldAnswer | null, searched: Searched, k: number): ReactNode[] {
  if (gold === null || question.gold_unit_ids.length < 2) return [];
  return question.gold_unit_ids.map(
    (unit, i) => `**Content unit ${i + 1} of the answer:** ${outcomeText(gold.units[unit], k, searched)}.`,
  );
}

// Cột trái cạnh hộp Key numbers của khối kết quả: câu "in progress — showing BM25 only", câu về điểm Haiku, chú giải.
// Nhãn chỉ chú giải khi có dòng mang nó (reviewer 2026-11-12: "Not reranked" không bao giờ hiện vì K = 10 < N = 20,
// "tied across the cut" hiện mà không có chú giải)
function PassagesNotes({
  settings,
  fallbackNote,
  shown,
  moved,
  legend,
  matchRule,
  hasAnswer,
  mmr = false,
  filtered = false,
}: {
  settings: Settings;
  fallbackNote: string | null;
  shown: Row[];
  moved: boolean; // RAG PR 4a commit 2: danh sách có dấu hạng vào + mũi tên (khối 08 khi rerank / MMR chạy)
  mmr?: boolean; // RAG PR 4a commit 3: MMR chạy → câu MMR_LIST_NOTE + mục "tied at this pick" khi có dòng mang nó
  legend: string;
  matchRule: string;
  hasAnswer: boolean; // câu tự gõ: không đoạn nào mang ★ → bỏ mục ★ khỏi chú giải
  filtered?: boolean; // khối 08: bộ lọc đã bỏ đoạn → hạng của đuôi "not reranked" được đánh số lại
}) {
  return (
    <div className="flex flex-col gap-4">
      {/* UI-0041-step-order cột E: "hybrid rơi về BM25" ghi "in progress — showing BM25 only" cạnh kết quả */}
      {fallbackNote !== null ? <p className={`m-0 ${TYPE.body}`}>{fallbackNote}</p> : null}
      {/* UI-0041-stable-rerank-ties cột E: câu ngắn cạnh kết quả rerank Haiku */}
      {settings.rerank === "haiku" ? (
        <p className={`m-0 ${TYPE.body}`}>
          Claude Haiku scores are whole numbers from 0 to 3, so many passages share a score. Equal Haiku scores keep the order
          of the retrieval step, so two setups with different retrieval can order the same Haiku scores differently.
        </p>
      ) : null}
      {/* UI-0041-stable-rerank-ties cột E: hạng sau MMR phụ thuộc bước trước, nói như với rerank Haiku */}
      {mmr ? <p className={`m-0 ${TYPE.body}`}>{MMR_LIST_NOTE}</p> : null}
      <PassageLegend
        hasAnswer={hasAnswer}
        rerank={settings.rerank}
        n={settings.topN}
        k={settings.topK}
        moved={moved}
        notReranked={settings.rerank !== "none" && shown.some((row) => row.notReranked)}
        filtered={filtered}
        acrossCut={shown.length > settings.topK}
        tiedAtPick={mmr && shown.some((row) => (row.tiedAtPick ?? 0) > 0)}
        context={contextEffective(settings.way, settings.context)}
        contextRule={legend}
        matchRule={matchRule}
      />
    </div>
  );
}

function PassageLegend({
  hasAnswer,
  rerank,
  n,
  k,
  moved,
  notReranked,
  acrossCut,
  tiedAtPick = false,
  filtered = false,
  context,
  contextRule,
  matchRule,
}: {
  hasAnswer: boolean;
  rerank: Rerank;
  n: number;
  k: number;
  moved: boolean;
  notReranked: boolean;
  acrossCut: boolean;
  tiedAtPick?: boolean;
  filtered?: boolean;
  context: boolean;
  contextRule: string;
  matchRule: string;
}) {
  const items = [
    // copy-reviewer 2026-11-12: "covers" nói quá — đoạn chỉ cần chạm phần chứa ý
    ...(hasAnswer
      ? [{ mark: <Mark>★</Mark>, name: "Correct answer", rule: "the passage belongs to the answer’s content unit (for Q5 and Q8, it must also overlap the part of the text that holds the answer)." }]
      : []),
    {
      mark: <Mark>=</Mark>,
      name: "Tied",
      rule:
        rerank === "haiku"
          ? "equal score after rounding; the rank is a range. Equal Haiku scores are tied only if they were already tied before reranking."
          : "equal score after rounding; the rank is a range.",
    },
  ];
  if (moved) items.push({ mark: <Mark>▲▼</Mark>, name: MOVED_NAME, rule: MOVED_RULE });
  if (acrossCut) {
    items.push({ mark: <Mark>+</Mark>, name: "Tied across the cut", rule: k === 1 ? "tied with the first passage, so it is shown too, even though K = 1." : `tied with the ${ordinal(k)} passage, so it is shown even though it is past the first ${k}.` });
  }
  if (tiedAtPick) {
    items.push({ mark: <Mark>≈</Mark>, name: "Tied at this pick", rule: "MMR gave other passages the same value when it picked this one; it took the passage that came first in the step before. The label says how many others." });
  }
  if (notReranked) {
    items.push({ mark: <Mark>·</Mark>, name: "Not reranked", rule: notRerankedRule(n, filtered) });
  }
  if (rerank === "haiku") {
    items.push({ mark: <Mark>✓</Mark>, name: "Keep / drop", rule: "Haiku score 2 or more is “keep”, below 2 is “drop”; the label itself does not remove the passage (the Haiku relevance filter does, when it is on)." });
  }
  if (context) {
    items.push({
      mark: <Mark>¶</Mark>,
      name: "Context sentence",
      rule: contextRule,
    });
  }
  // Từ BM25 khớp (RAG PR 3b commit 3): mục luôn có — với Dense, câu nói vì sao không từ nào được tô
  items.push({
    mark: (
      <span aria-hidden="true" className="text-[12.5px]">
        <MatchText parts={[{ text: "a", match: true }]} />
      </span>
    ),
    name: MATCH_NAME,
    rule: matchRule,
  });
  // `[emoji]` / `[French flag]` hiện trong chữ đoạn → chú giải tại chỗ (reviewer 2026-11-12)
  items.push({
    mark: <Mark>[ ]</Mark>,
    name: "[emoji], [French flag]",
    rule: "placeholders in the text: an emoji that exists only on Threads, and a flag that some systems show as two letters.",
  });
  return <Legend items={items} />;
}

function Mark({ children }: { children: ReactNode }) {
  return (
    // whitespace-nowrap: ký hiệu "[ ]" rộng hơn cột 20px của Legend, từng ngắt thành 2 dòng (ux-reviewer vòng 1)
    <span aria-hidden="true" className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-amber-700">
      {children}
    </span>
  );
}

function PassageRow({
  demo,
  way,
  row,
  position,
  k,
  marks = [],
  mmrPicked = false,
  keep = null,
  retriever,
  rerank,
  isGold,
  withContext,
  mergedQueries,
  fusion,
  matcher,
}: {
  demo: DemoFile;
  way: Way;
  row: Row;
  position: number;
  k: number;
  // RAG PR 4a commit 3 (Thy chọn 2026-12-10): mỗi bước xếp lại (rerank, MMR) một dấu "rerank: 15 ▲ 14" (ADR-0041)
  marks?: readonly StepMark[];
  mmrPicked?: boolean; // dòng do MMR chọn: điểm hiện = giá trị MMR lúc chọn
  // Nhãn keep / drop của rerank Haiku theo ĐIỂM HAIKU của đoạn (null = không nhãn) — không đọc `row.score`, vì sau MMR
  // điểm của dòng là giá trị MMR
  keep?: boolean | null;
  retriever: Retriever;
  rerank: Rerank;
  isGold: boolean;
  withContext: boolean;
  mergedQueries: number | null;
  fusion: Fusion;
  matcher: QueryMatcher | null; // null = BM25 không chạy → không tô
}) {
  const chunk = demo.ways[way][row.chunk];
  const passage = demo.passages[chunk.passage];
  const unit = demo.units.find((u) => u.id === chunk.unit)!;
  const tied = row.tiedFrom < row.tiedTo;
  const labels = [
    isGold ? "★ correct answer" : null,
    tied ? "= tied" : null,
    position > k ? "+ tied across the cut" : null,
    row.notReranked && rerank !== "none" ? "· not reranked" : null,
    keep === null ? null : keep ? "✓ keep" : "✗ drop",
    mmrPicked && (row.tiedAtPick ?? 0) > 0
      ? `≈ tied at this pick with ${row.tiedAtPick} ${row.tiedAtPick === 1 ? "other" : "others"}`
      : null,
  ].filter((label): label is string => label !== null);
  return (
    <li className="grid grid-cols-1 gap-3 border-t border-border-hairline py-5 first:border-t-0 sm:grid-cols-[112px_minmax(0,1fr)] sm:gap-6">
      {/* ux-reviewer vòng 1: ở 375 + Haiku, 4 mục trên 1 hàng bóp "rank 1" còn 30px, xuống dòng và đọc thành "rank 3" →
          hạng không bao giờ ngắt, các mục xuống hàng nguyên khối */}
      <div className="flex flex-row flex-wrap items-baseline gap-x-3 gap-y-1 sm:flex-col sm:gap-1">
        <span className={`${TYPE.mono} shrink-0 whitespace-nowrap font-semibold text-text-primary`}>
          rank {rankText(row.tiedFrom, row.tiedTo)}
        </span>
        <span className={`${TYPE.mono} text-text-secondary`}>{scoreText(row.score, rerank, row.notReranked, mmrPicked)}</span>
        <span className={TYPE.label}>{scoreName(retriever, rerank, row.notReranked, mergedQueries, fusion, mmrPicked)}</span>
        {/* UI-0037-static-precomputed: điểm Haiku là kết quả LLM → ghi model + phiên bản prompt (code-reviewer vòng 1) */}
        {rerank === "haiku" && !row.notReranked && !mmrPicked ? (
          <span className={TYPE.label}>prompt version {promptVersion(demo, "rerank")}</span>
        ) : null}
        {marks.map((mark) => (
          <MovedMark key={mark.step} mark={mark} />
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <span className={TYPE.label}>
          {monthText(unit.month)} · {partText(chunkParts(demo, way, row.chunk))}
          {labels.length > 0 ? ` · ${labels.join(" · ")}` : ""}
        </span>
        {withContext ? <ContextText demo={demo} passage={passage} matcher={matcher} /> : null}
        <PassageText demo={demo} passage={passage} unit={unit} matcher={matcher} />
      </div>
    </li>
  );
}

// Hạng vào một bước xếp lại + mũi tên (ADR-0041 mục "Mũi tên đổi hạng"): ký hiệu ẩn khỏi trình đọc màn hình, đọc câu
// đầy đủ. ux-reviewer vòng 1 commit 2: cả cụm nowrap tràn cột trái → 2 mảnh, mỗi mảnh không ngắt, xuống dòng giữa 2 mảnh
function MovedMark({ mark }: { mark: StepMark }) {
  const arrow = mark.arrow === null ? null : movedText(mark.arrow);
  return (
    <span className={`${TYPE.mono} inline-flex flex-wrap gap-x-2 text-text-secondary`}>
      <span className="whitespace-nowrap">{stepMarkText(mark)}</span>
      {arrow ? (
        <span className="whitespace-nowrap">
          <span aria-hidden="true" className="font-semibold text-amber-700">
            {arrow.shown}
          </span>
          <span className="sr-only">, {arrow.spoken}</span>
        </span>
      ) : null}
    </span>
  );
}

// Câu ngữ cảnh của một đoạn (ADR-0037 D7, Anthropic "Contextual Retrieval" 2024): bản tiếng Anh trước, chữ gốc ngay
// dưới (luật song ngữ), ghi model + phiên bản prompt (UI-0037-static-precomputed). Đoạn trùng cả bài: không có câu nào
// → không hiện gì (chú giải "¶ Context sentence" nói điều này)
function ContextText({
  demo,
  passage,
  matcher = null,
}: {
  demo: DemoFile;
  passage: Passage;
  matcher?: QueryMatcher | null;
}) {
  if (passage.context === null) return null;
  return (
    // Viền XÁM (Thy chọn 2026-11-26, ux-reviewer: amber dành cho thứ bấm được + khung ANSWER)
    <span className="flex flex-col gap-0.5 border-l-2 border-text-muted pl-3">
      <span className={TYPE.label}>
        ¶ Context sentence, English (written by Claude Haiku 5.5, prompt version {promptVersion(demo, "context")})
      </span>
      <span className={`${TYPE.body} text-text-primary`}>{showEmoji(passage.context_en ?? "")}</span>
      <span className={TYPE.label}>{contextCopy(pendingOf(demo)).originalLabel}</span>
      <span className={`${TYPE.body} text-text-primary`}>
        <OriginalText text={passage.context} matcher={matcher} />
      </span>
    </span>
  );
}

// Chữ một đoạn: bản dịch tiếng Anh trước (kèm model + phiên bản prompt), rồi chữ gốc có dòng "Topic … · original
// language" (UnitText) — một cách hiện cho khối Loading và danh sách xếp hạng. `withTopic` = false khi các đoạn cùng
// một content unit đứng liền nhau (khối Loading): topic ghi 1 lần ở đầu, không lặp ở mọi post (reviewer 2026-11-12)
function PassageText({
  demo,
  passage,
  unit,
  withTopic = true,
  matcher = null,
}: {
  demo: DemoFile;
  passage: Passage;
  unit: Unit;
  withTopic?: boolean;
  matcher?: QueryMatcher | null; // chỉ danh sách xếp hạng truyền vào; khối Loading / Chunking không tô
}) {
  return (
    <>
      <span className="flex flex-col gap-0.5">
        {/* UI-0037-static-precomputed: mỗi kết quả LLM ghi tên model + phiên bản prompt */}
        <span className={TYPE.label}>
          English (machine translation by Claude Haiku 5.5, prompt version {promptVersion(demo, translationJob(passage))})
        </span>
        <span className={`${TYPE.body} text-text-primary`}>{showEmoji(passage.en)}</span>
      </span>
      {withTopic ? (
        <UnitText
          text={showEmoji(passage.text)}
          topic={unitTopic(unit)}
          parts={matcher === null ? undefined : markedParts(passage.text, matchSpans(passage.text, matcher))}
        />
      ) : (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={TYPE.label}>Original language</span>
          <span className={`${TYPE.body} text-text-primary`}>{showEmoji(passage.text)}</span>
        </span>
      )}
    </>
  );
}

// Chữ gốc BM25 đọc (đoạn hoặc câu ngữ cảnh): tô từ khớp khi có `matcher`, không thì chữ thường — cả hai qua `showEmoji`.
// Bản dịch tiếng Anh không đi qua đây: BM25 không đọc bản dịch nên không có gì để tô
function OriginalText({ text, matcher }: { text: string; matcher: QueryMatcher | null }) {
  if (matcher === null) return <>{showEmoji(text)}</>;
  return <MatchText parts={markedParts(text, matchSpans(text, matcher))} />;
}

function unitTopic(unit: Unit): string | null {
  return unit.topic.id === null ? null : unit.topic.label_en;
}

// Bản đồ pipeline (Thy chốt 2026-11-12, sau khi hỏi "đã so với chuẩn của thầy chưa?"): đủ các bước của repo mẫu theo
// đúng số + tên, mỗi bước ghi trạng thái trên trang bản đầu và khối chứa nó — người quen chuẩn dò được bước nào ở đâu
function PipelineMapBlock() {
  const counts = (status: StepStatus) => PIPELINE_STEPS.filter((step) => step.status === status).length;
  const stages = [
    // reviewer 2026-11-12: "run once" lệch với BM25 dựng lại trong trình duyệt mỗi khi đổi cách chia
    {
      key: "indexing",
      title: "Stage 1 — Indexing",
      note: "Prepares the content units so they can be searched, before any question is asked. Here most of it was done in advance; the BM25 word counts are rebuilt in your browser when you change the chunking.",
    },
    // NIT PR 3a commit 3: ghi chú chưa có bước biến đổi câu hỏi (bước 7)
    { key: "generation", title: "Stage 2 — Generation", note: "Runs for each question: rewrite it if an option is chosen, find, then rerank, filter or reorder if those steps are on, then (in a full RAG system) write an answer." },
  ] as const;
  return (
    <Section
      id="pipeline"
      n={ragNumber("pipeline")}
      short={ragShort("pipeline")}
      title="The pipeline, step by step"
      purpose="Every step of a standard RAG pipeline, numbered as in the reference project this page follows, and where each one is on this page."
    >
      <AnswerRow
        answer={pipelineAnswer(PIPELINE_STEPS)}
        below={
          <div className="flex flex-col gap-6">
            {/* RAG PR 3a: chỉ chú giải trạng thái có bước mang nó (bước 7 lên trang → không còn "Later version") */}
            <Legend
              items={(Object.keys(STEP_STATUS_SHOWN) as StepStatus[])
                .filter((status) => counts(status) > 0)
                .map((status) => ({
                  mark: <Mark>{STEP_STATUS_SHOWN[status].mark}</Mark>,
                  name: STEP_STATUS_SHOWN[status].name,
                  rule: STEP_STATUS_SHOWN[status].rule,
                }))}
            />
            {stages.map((stage) => (
              <SubSection key={stage.key} title={stage.title} note={stage.note}>
                <ol className="m-0 flex list-none flex-col p-0">
                  {PIPELINE_STEPS.filter((step) => step.stage === stage.key).map((step) => {
                    const status = STEP_STATUS_SHOWN[step.status];
                    return (
                      <li
                        key={step.number}
                        className="grid grid-cols-[40px_minmax(0,1fr)] gap-3 border-t border-border-hairline py-4 first:border-t-0"
                      >
                        <span className={`${TYPE.mono} font-semibold text-amber-600`}>{step.number}</span>
                        <div className="flex min-w-0 flex-col gap-1">
                          {/* ux-reviewer 2026-11-12: tên bước là tiêu đề thật (h4 dưới h3 của giai đoạn) để trình đọc
                              màn hình nhảy theo bước */}
                          <H level={4} className={TYPE.h4}>
                            {step.name}
                            {step.optional ? <span className={`${TYPE.note} font-normal`}> · optional</span> : null}
                          </H>
                          <span className={`${TYPE.note} flex flex-wrap items-baseline gap-x-1.5`}>
                            <Mark>{status.mark}</Mark>
                            <span className="font-semibold text-text-primary">{status.name}</span>
                            {step.block ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <a href={`#${step.block}`} className="font-medium text-amber-700 underline underline-offset-4">
                                  {ragNumber(step.block)} {ragShort(step.block)}
                                </a>
                              </>
                            ) : null}
                          </span>
                          <p className={`m-0 ${TYPE.body}`}>{step.what}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </SubSection>
            ))}
          </div>
        }
      />
      <MethodSection
        steps={[
          {
            title: "Reference",
            plain:
              "The steps, their order and their numbers follow the README of the open-source RAG-pipeline-visualizer (vietnh1009), which this page credits; that project has no steps 5 and 6. Its Stage 2 is called Generation because a full RAG system ends by writing an answer.",
          },
        ]}
        limits={[
          "The reference project lets you pick among many tools at each step (several PDF loaders and vector databases, for example); this demo has one source and precomputed scores, so its choices are narrower.",
          "Steps 10 and 11 are left out by design: this page is kept to ranked passages so retrieval can be seen directly. Answering followers is the job of a future chatbot, built only after the knowledge base passes its quality checks.",
        ]}
      />
    </Section>
  );
}

type UnitRow = { number: number; unit: Unit; characters: number };

// Khối Loading (Thy chốt 2026-11-12, phương án A — bước đầu của pipeline trong repo mẫu): nguồn, cách ghép một content
// unit, mốc đóng băng, làm sạch; chọn một content unit để xem nó tách thành từng post. Bản dịch theo post lấy từ đoạn
// của cách chia "post": đo 2026-11-12, 19/19 bài có đoạn trùng khít vị trí từng post (63 post)
function LoadingBlock({ demo }: { demo: DemoFile }) {
  const [picked, setPicked] = useState(0);
  const units = demo.units;
  const posts = units.reduce((sum, unit) => sum + unit.posts.length, 0);
  const followUps = posts - units.length;
  const lengths = units.map((unit) => characterCount(unit.text));
  const spread = quartiles(lengths);
  const characters = lengths.reduce((sum, length) => sum + length, 0);
  const months = [...new Set(units.map((unit) => unit.month))].sort();
  const monthCounts = months.map((month) => `${units.filter((u) => u.month === month).length} from ${monthText(month)}`);
  const unit = units[Math.min(picked, units.length - 1)];
  const shownNumber = Math.min(picked, units.length - 1) + 1;
  const postChunks = demo.ways.post.filter((chunk) => chunk.unit === unit.id).sort((a, b) => a.start - b.start);
  return (
    <Section
      id="loading"
      n={ragNumber("loading")}
      short={ragShort("loading")}
      title="Load the content units"
      purpose="Where the text comes from and how one Threads thread becomes one content unit, before anything is cut into passages."
    >
      <AnswerRow
        answer={`${count(units.length)} content units were loaded, ${count(posts)} posts in all: each content unit is an opening post plus the follow-up posts its author added in the same thread.`}
        points={[
          "**Source:** the Threads API (Meta’s official interface) returns the author’s posts and replies; a scheduled job stores them in a SQLite database about every 4 hours, and this demo reads a frozen copy.",
          // ADR-0004 quyết định 1 (`src/processing/thread_reconstruction.py:49#reaches_root`): mọi mắt xích là post của tác
          // giả — code-reviewer + copy-reviewer: câu "lần ngược về post mở đầu" thiếu điều kiện này là luật lỏng cũ.
          // copy-reviewer 2026-11-12: "whose" từng gắn nhầm vào "the author"
          "**One thread, one content unit:** a follow-up post is one of the author’s replies whose chain of “replied to” links leads back to the opening post through the author’s own posts only. Comments from other people, and the author’s answers to them, are left out.",
          `**Frozen:** the channel’s ${FROZEN_UNITS} most recent content units on Nov 5, 2026, each locked by its id, length and a SHA-256 hash. The author later deleted one of them from Threads, so ${count(units.length)} remain; before each publish the text is checked against Threads again.`,
          `**Text only, in its original form:** images and videos are not read, and the text keeps its case and its Vietnamese diacritics. Emoji that exist only on Threads come back from the API as the character ${THREADS_EMOJI} (checked against the Threads app on one post), so the page shows them as **[emoji]**.`,
        ]}
        keyNumbers={[
          {
            value: count(units.length),
            label: "Content units",
            term: "content-unit",
            note: `${monthCounts.join(", ")} (month of the opening post, Paris time).`,
          },
          {
            value: count(followUps),
            label: "Follow-up posts",
            share: { part: followUps, whole: posts, of: `${count(posts)} posts` },
            note: `${count(units.filter((u) => u.posts.length > 1).length)} of ${count(units.length)} content units have at least one.`,
          },
          {
            value: count(Math.round(spread.median)),
            label: "Characters per content unit (median)",
            note: `Middle half ${count(Math.round(spread.q1))}–${count(Math.round(spread.q3))} (IQR), n = ${count(units.length)}.`,
          },
          // PR 2b (thẻ Thy duyệt 2026-11-26): tổng ký tự = toàn bộ chữ mà bước Chunking cắt; K2 tối đa 4 số mỗi hộp
          {
            value: count(characters),
            label: "Characters in all",
            note: `The text of the ${count(units.length)} content units together, which chunking then cuts into passages.`,
          },
        ]}
        below={
          <div className="flex flex-col gap-2">
            <SubSection
              title={`All ${count(units.length)} content units`}
              note="#1 = newest; month of the opening post, Paris time. Characters count the posts joined with a space."
            >
              <DataTable
                label="Every content unit of the demo, as a table"
                columns={[
                  {
                    header: "Content unit",
                    width: "18%",
                    cell: (row: UnitRow) => (
                      <>
                        #{row.number}
                        {row.number === shownNumber ? <span className={`${TYPE.label} ml-2 font-medium`}>selected</span> : null}
                      </>
                    ),
                  },
                  { header: "Month", width: "16%", cell: (row: UnitRow) => monthText(row.unit.month) },
                  { header: "Posts", width: "12%", numeric: true, cell: (row: UnitRow) => count(row.unit.posts.length) },
                  { header: "Characters", width: "16%", numeric: true, cell: (row: UnitRow) => count(row.characters) },
                  { header: "Topic (English)", width: "38%", cell: (row: UnitRow) => topicName(row.unit) },
                ]}
                rows={units.map((u, i) => ({ number: i + 1, unit: u, characters: lengths[i] }))}
                rowKey={(row) => row.unit.id}
                isSelected={(row) => row.number === shownNumber}
                minWidth={560}
                compact
              />
            </SubSection>
            <SubSection
              title="One content unit, post by post"
              note="Pick a content unit to read its posts; its row is marked “selected” in the table above."
            >
              {/* Thứ tự nút = thứ tự đóng băng, bài mới trước (`src/rag_demo/corpus.py:29#FROZEN_UNITS`) — reviewer
                  2026-11-12: nhãn phải nói #1 là bài nào */}
              <Control label="Inspect one content unit (#1 = newest)">
                <ToggleGroup
                  label="Content unit"
                  mono
                  // "#1" thay "1": nút 1 chữ số hẹp hơn vùng chạm 44px (máy đo C4); không sửa kiểu ToggleGroup dùng chung
                  options={units.map((_, i) => ({ key: String(i), label: `#${i + 1}` }))}
                  value={String(picked)}
                  onChange={(key) => setPicked(Number(key))}
                />
              </Control>
              <p className={`m-0 ${TYPE.note}`}>
                {monthText(unit.month)} · {unit.posts.length === 1 ? "1 post" : `${unit.posts.length} posts`} ·{" "}
                {count(characterCount(unit.text))} characters ·{" "}
                {unitTopic(unit) === null ? "Unclustered: fits none of the topics" : `Topic: ${unitTopic(unit)}`}
              </p>
              <ol className="m-0 flex list-none flex-col p-0">
                {postChunks.map((chunk, i) => (
                  <li
                    key={chunk.id}
                    className="flex flex-col gap-2 border-t border-border-hairline py-5 first:border-t-0"
                  >
                    <span className={`${TYPE.mono} font-semibold text-text-primary`}>
                      post {i + 1} · {i === 0 ? "opening post" : "follow-up post"}
                    </span>
                    <PassageText demo={demo} passage={demo.passages[chunk.passage]} unit={unit} withTopic={false} />
                  </li>
                ))}
              </ol>
            </SubSection>
          </div>
        }
      />
      <MethodSection
        steps={[
          {
            title: "Collect",
            plain:
              "A scheduled job reads the author’s posts and replies from the Threads API and stores them in SQLite about every 4 hours, while the author’s laptop is on.",
          },
          {
            title: "Assemble",
            plain:
              "Each reply carries a link to the post it answers. A reply is a follow-up post only if every link back to the opening post goes through the author’s own posts; a reply under someone else’s comment is not. The content unit’s text is the opening post and its follow-ups, in reading order, joined with a space.",
          },
          {
            title: "Freeze",
            plain: `The ${FROZEN_UNITS} most recent content units on Nov 5, 2026 were fixed by id, length and SHA-256 hash, so every later step reads the same text. Before each publish, a check compares them with Threads and stops if one was deleted or edited.`,
          },
        ]}
        limits={[
          "Only the text of the posts is used: images and videos are not read.",
          "Comments from other people are not stored at all.",
          "A post edited on Threads after the freeze is not updated here; the publish check stops instead, and the author decides.",
        ]}
      />
    </Section>
  );
}

// Bộ nút biến đổi câu hỏi — một component cho khối Pre-retrieval và khối kết quả, cùng một state (như Thy D2)
// RAG PR 3b: `offReason` khác null = câu tự gõ — mọi lựa chọn trừ "No rewrite" tắt, câu vì sao thay câu giải thích
function TransformControls({
  settings,
  update,
  shared,
  offReason = null,
}: {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  shared: string;
  offReason?: string | null;
}) {
  return (
    <Control label="Question rewriting (what is searched)">
      <ToggleGroup
        label="Question rewriting"
        options={TRANSFORMS.map((transform) => ({
          key: transform,
          label: TRANSFORMS_SHOWN[transform].label,
          disabled: offReason !== null && transform !== "none",
        }))}
        value={settings.transform}
        // câu tự gõ: nút còn bật duy nhất là lựa chọn hiệu lực — bấm không được ghi đè lựa chọn của câu cố định
        onChange={(transform) => {
          if (offReason === null) update({ transform });
        }}
      />
      <p className={`m-0 ${TYPE.note}`}>
        {offReason ?? `${TRANSFORMS_SHOWN[settings.transform].sentence} ${shared}`}
      </p>
    </Control>
  );
}

// Khối Pre-retrieval (bước 7 của repo mẫu; RAG PR 3a, Thy chọn khối riêng 2026-11-27): chọn cách biến đổi câu hỏi,
// xem đúng các câu con mà bước tìm nhận (thứ tự của `subQueries`, Luật chung 4), bản tiếng Anh trước, chữ gốc dưới
function TransformBlock({
  demo,
  question,
  typedText,
  settings,
  update,
}: {
  demo: DemoFile;
  question: Question;
  typedText: string | null; // null = câu cố định
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}) {
  const rows = subQueryRows(question, settings.transform);
  const written = rows.filter((row) => row.written === "haiku").length;
  const pending = pendingOf(demo);
  const version = promptVersion(demo, "transform");
  const typed = typedText !== null;
  return (
    <Section
      id="transform"
      n={ragNumber("transform")}
      short={ragShort("transform")}
      title="Rewrite the question before searching"
      purpose="Whether the question is searched as it is or rewritten first, and the exact queries the chosen option sends to retrieval."
    >
      <div className="flex flex-col gap-5">
        <TransformControls
          settings={settings}
          update={update}
          shared={`This setting also sets the ranking in block ${ragNumber("passages")}.`}
          offReason={typed ? typedOffReason("transform", demo.questions.length) : null}
        />
      </div>
      {typed ? (
        // RAG PR 3b: câu tự gõ — một câu con là chính chữ người xem gõ, không bản dịch (không có output LLM theo câu hỏi)
        <AnswerRow
          answer={typedTransformAnswer(typedText)}
          below={
            typedText === "" ? undefined : (
              <SubSection title="The query sent to retrieval" note="Your text, exactly as typed, is what is searched.">
                <p className="m-0 flex flex-col gap-2 py-5">
                  <span className={`${TYPE.mono} font-semibold text-text-primary`}>query 1 of 1 · your question</span>
                  <span className={`${TYPE.body} text-text-primary`}>{typedText}</span>
                </p>
              </SubSection>
            )
          }
        />
      ) : (
      <AnswerRow
        answer={transformAnswer(question.number, settings.transform, rows.length, written)}
        points={[
          // copy-reviewer vòng 1: ý "How it works" lặp câu dưới nút → bỏ. Lỗi chặn: expand thêm từ tiếng Pháp / Anh, câu
          // gốc giữ ngôn ngữ của nó (Q6 tiếng Pháp)
          // NIT PR 3a commit 3: "an expansion" ≠ nhãn nút "Expand"; "on purpose" → lý do thật (prompt `TRANSFORM_SYSTEM`)
          "**Language:** Claude Haiku writes its queries in Vietnamese, the main language of the posts, whatever the language of the question; they can keep French or English terms the posts might use, and the Expand list adds some because its prompt asks for them. The original question, when it is searched, keeps its own language.",
          pending.transformed
            ? "**Dense similarity:** not computed yet for rewritten queries in this demo file, so with a rewrite Dense shows “in progress” and Hybrid ranks by BM25 alone."
            : `**Each retriever:** whichever retrievers are chosen in block ${ragNumber("passages")} search every query; with several queries, each retriever merges its own lists by rank before Hybrid combines BM25 and dense.`,
        ]}
        keyNumbers={[
          {
            value: count(rows.length),
            label: "Queries searched",
            term: transformMerges(settings.transform) ? "merge" : "rewriting",
            note: transformMerges(settings.transform)
              ? `Their ranked lists are merged by rank (RRF, k = ${RRF_K}).`
              : // NIT PR 3a commit 3: "used as it is" lệch khi Hybrid (vẫn hợp BM25 + dense) — chỉ nói không gộp giữa các câu
                "A single query: no lists of queries to merge.",
          },
          {
            value: count(written),
            label: "Written by Claude Haiku",
            share: { part: written, whole: rows.length, of: `${count(rows.length)} ${rows.length === 1 ? "query" : "queries"}` },
            term: "rewriting",
            // NIT PR 3a commit 3: ô = 0 (No rewrite) từng vẫn ghi "Written in advance…"
            note: written === 0 ? "This option searches the question only." : `Written in advance, prompt version ${version}.`,
          },
        ]}
        below={
          <SubSection
            title="The queries sent to retrieval"
            note="In the order retrieval runs them. The original text, below each English line, is what is searched."
          >
            <ol className="m-0 flex list-none flex-col p-0">
              {rows.map((row, i) => (
                <li key={`${i}-${row.text}`} className="flex flex-col gap-2 border-t border-border-hairline py-5 first:border-t-0">
                  <span className={`${TYPE.mono} font-semibold text-text-primary`}>
                    query {i + 1} of {rows.length} · {row.written === "question" ? "the original question" : "written by Claude Haiku"}
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className={TYPE.label}>
                      {row.written === "question"
                        ? "English (translation, for reading only)"
                        : `English (written by Claude Haiku 5.5 in the same reply as the query, prompt version ${version})`}
                    </span>
                    <span className={`${TYPE.body} text-text-primary`}>{showEmoji(row.english)}</span>
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className={TYPE.label}>Original language (what retrieval searches)</span>
                    <span className={`${TYPE.body} text-text-primary`}>{showEmoji(row.text)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </SubSection>
        }
      />
      )}
      <MethodSection
        steps={[
          {
            title: "Rewrites written in advance",
            plain: `Before the demo was published, Claude Haiku 5.5 read each of the ${demo.questions.length} fixed questions once and wrote, in one reply, a rewrite, a list of related terms and synonyms, a HyDE post, three other phrasings, one to three sub-questions and a broader step-back question, each with an English translation (prompt version ${version}). The page only chooses which of them to search.`,
          },
          {
            title: "Which queries are searched",
            plain:
              // NIT PR 3a commit 3: viết hoa theo nhãn nút (như khối 05); nêu tên lớp LangChain có tham số đó
              "Rewrite and HyDE replace the question. Expand and Step-back search the question first, then the new text. Multi-query and Decompose search only the texts Haiku wrote, without the question (the default of LangChain’s MultiQueryRetriever, include_original=False).",
          },
          {
            title: "Merging several queries",
            // NIT PR 3a commit 3: "one scale" mơ hồ → nói thẳng điểm khối 07 là điểm gộp (nhãn của `scoreName`)
            plain: `With Expand, Step-back, Multi-query or Decompose, each query is searched on its own; each retriever then merges its lists with reciprocal rank fusion, the same formula as Hybrid’s default fusion, RRF (block ${ragNumber("passages")}), before Hybrid fuses BM25 and dense. These options always merge, even when they give a single query, so with BM25 or Dense alone, before reranking, block ${ragNumber("passages")} shows the merged score (labelled “merged over N queries (RRF)”), never a raw BM25 score or cosine.`,
            formula: [
              `merged(d) = Σ_(queries) 1 ÷ (k + r_q(d)), k = ${RRF_K}`,
              "r_q(d): rank of passage d for query q (tied passages get their average rank); a passage a query does not rank adds nothing",
            ],
          },
          {
            // NIT PR 3a commit 3: nguồn cho rewrite, step-back, RAG-Fusion. Researcher kiểm arXiv 2026-12-09: 2305.14283
            // (EMNLP 2023, rewriter huấn luyện bằng RL), 2310.06117 (ICLR 2024, tìm bằng cả câu gốc + câu step-back),
            // 2402.03367 (nhiều câu + RRF); MultiQueryRetriever gộp bằng unique_union, không RRF. Expand / Decompose: không
            // gán nguồn riêng
            title: "Where the options come from",
            plain:
              // copy-reviewer vòng 1 (chặn): bài Ma et al. cũng prompt một LLM đóng băng ("We first prompt an LLM to
              // generate the query"), rewriter huấn luyện RL là phần thêm. RAG-Fusion: Rackauckas ghi Raudaschl phổ biến
              // (Towards Data Science, 2023) — researcher kiểm ar5iv 2026-12-09
              "Rewrite follows Rewrite-Retrieve-Read (Ma et al., 2023) in its prompted form, where an LLM writes the search query; the paper’s main method also trains a small rewriter with reinforcement learning, which this page does not do. HyDE comes from Gao et al. (2022), and Step-back from step-back prompting (Zheng et al., 2023), which also searches with both the question and the broader question. Merging the lists of several written queries by reciprocal rank fusion is what RAG-Fusion does (Raudaschl, 2023; evaluated by Rackauckas, 2024); LangChain’s MultiQueryRetriever instead keeps each passage once, in the order found, without scores.",
          },
        ]}
        limits={[
          "The rewrites were written once; another model or prompt would write different ones.",
          // Thy chọn 2026-11-28 (A): một dòng cố định, ví dụ thật về rủi ro biến đổi câu hỏi. Đo 2026-11-28 trên file
          // demo: mọi câu Haiku viết cho Q1 nói về tiền cọc, trừ step-back (tranh chấp người thuê – chủ nhà nói chung)
          "A rewrite can change what is asked. Q1, typed without diacritics, asks about heating, yet the rewrite, expansion, HyDE post, other phrasings and sub-questions Claude Haiku wrote for it are all about getting a deposit back; its step-back question is about tenant–landlord disputes in general.",
          // ADR-0041 Luật chung 4 + UI-0041-step-order cột E: "trang ghi rõ" (consistency-auditor PR 3a vòng 1)
          "HyDE was designed for dense retrieval (Gao et al., 2022); searching the made-up post with BM25 as well is a variant.",
          "Expand searches the question and the expansion as two lists merged by rank, not as one joined text; that way was chosen after looking at the ranks on these same questions, not fixed in advance.",
          "The HyDE post is made up and can be wrong; it is only searched with, never shown as an answer.",
          `With ${demo.questions.length} fixed questions, the page shows what each option does, not which one is best.`,
        ]}
      />
    </Section>
  );
}

// Bộ nút cách chia + công tắc câu ngữ cảnh — một component cho khối Chunking và khối kết quả, cùng một state (Thy D2).
// `shared` = một câu nói 2 khối dùng chung thiết lập (người xem đổi ở khối này thì khối kia đổi theo)
function ChunkingControls({
  demo,
  settings,
  update,
  shared,
}: {
  demo: DemoFile;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  shared: string;
}) {
  const total = demo.ways[settings.way].length;
  return (
    <>
      <Control label="Chunking (how content units are cut into passages)">
        <ToggleGroup
          label="Chunking"
          options={WAYS.map((way) => ({ key: way, label: WAYS_SHOWN[way].label }))}
          value={settings.way}
          onChange={(way) => update({ way })}
        />
        <p className={`m-0 ${TYPE.note}`}>
          {WAYS_SHOWN[settings.way].sentence} {count(total)} passages from {count(demo.units.length)} content units.
        </p>
      </Control>
      {/* UI-0039-chunking-options cột E: công tắc tắt ở "không chia", kèm một câu vì sao */}
      <Control label="Context sentence (added to a passage before it is indexed)">
        {settings.way === "whole" ? (
          <p className={`m-0 ${TYPE.note}`}>{CONTEXT_SHOWN.whole}</p>
        ) : (
          <>
            <ToggleGroup
              label="Context sentence"
              options={[
                { key: "off", label: "Off" },
                { key: "on", label: "On" },
              ]}
              value={settings.context ? "on" : "off"}
              onChange={(key) => update({ context: key === "on" })}
            />
            <p className={`m-0 ${TYPE.note}`}>
              {settings.context ? contextCopy(pendingOf(demo)).switchOn : CONTEXT_SHOWN.off}
            </p>
          </>
        )}
      </Control>
      <p className={`m-0 ${TYPE.note}`}>{shared}</p>
    </>
  );
}

// Khối Chunking (PR 2b, thẻ Thy duyệt 2026-11-26): bước 2 của repo mẫu thành khối riêng — cỡ đoạn của cách đang chọn
// (Key numbers), bảng 7 cách cạnh nhau (Thy D3: bảng 7 dòng, không histogram), các đoạn của một content unit, công
// tắc câu ngữ cảnh. Mọi số đọc từ file demo đang chạy (`chunkStats`), không viết tay
function ChunkingBlock({
  demo,
  settings,
  update,
}: {
  demo: DemoFile;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}) {
  const [picked, setPicked] = useState(0);
  const way = settings.way;
  const rows = WAYS.map((w) => ({ way: w, stats: chunkStats(demo, w) }));
  const stats = rows.find((row) => row.way === way)!.stats;
  const spread = stats.lengths;
  const withContext = contextEffective(way, settings.context);
  const units = demo.units;
  const unit = units[Math.min(picked, units.length - 1)];
  const chunks = demo.ways[way].filter((chunk) => chunk.unit === unit.id).sort((a, b) => a.start - b.start);
  const embedding = provenanceText(demo, (p) => p.embedding_model, "text-embedding-3-small");
  const pending = pendingOf(demo);
  return (
    <Section
      id="chunking"
      n={ragNumber("chunking")}
      short={ragShort("chunking")}
      title="Cut the content units into passages"
      purpose="How each content unit is cut into the passages that retrieval scores, how long those passages are, and what a context sentence adds."
    >
      <div className="flex flex-col gap-5">
        <ChunkingControls
          demo={demo}
          settings={settings}
          update={update}
          shared={`These settings also set the ranking in block ${ragNumber("passages")}.`}
        />
      </div>
      <AnswerRow
        answer={chunkingAnswer(way, units.length, stats.count, spread?.median ?? null)}
        points={[
          `**How it cuts:** ${WAYS_SHOWN[way].sentence}`,
          spread === null
            ? null
            : `**Shortest and longest:** ${count(spread.min)} and ${count(spread.max)} characters; short passages are shown as they are.`,
          `**Context sentence:** ${
            way === "whole"
              ? "not available, because each passage is a whole content unit."
              : withContext
                ? contextCopy(pending).chunkingPoint(stats.count - stats.withContext, stats.count)
                : // code-reviewer vòng 1: không hứa "câu trên mỗi đoạn" — đoạn trùng cả bài không có câu nào
                  "off. With it on, each passage below that is not a whole content unit shows its context sentence above it."
          }`,
        ]}
        keyNumbers={[
          { value: count(stats.count), label: "Passages", term: "passage", note: `From ${count(units.length)} content units.` },
          {
            value: spread === null ? "—" : count(Math.round(spread.median)),
            label: "Characters per passage (median)",
            note:
              spread === null
                ? "No passages."
                : `Middle half ${count(Math.round(spread.q1))}–${count(Math.round(spread.q3))} (IQR), n = ${count(stats.count)}. Characters are Unicode code points, as the chunker counts them.`,
          },
          {
            value: count(stats.withContext),
            label: "Passages with a context sentence",
            term: "context-sentence",
            share: { part: stats.withContext, whole: stats.count, of: `${count(stats.count)} passages` },
            note: "A passage that is already a whole content unit has none.",
          },
        ]}
        below={
          <div className="flex flex-col gap-2">
            <SubSection
              title={`All ${WAYS.length} methods side by side`}
              note={`Passage lengths in characters; the row of the method chosen above is marked “selected”. n = number of passages.`}
            >
              <ChunkingTable rows={rows} selected={way} />
            </SubSection>
            <SubSection
              title="The passages of one content unit"
              note={unitPassagesNote(
                way,
                withContext,
                chunks.filter((chunk) => demo.passages[chunk.passage].context !== null).length,
                chunks.length,
              )}
            >
              {/* Thứ tự nút như khối Loading: thứ tự đóng băng, bài mới trước (`src/rag_demo/corpus.py:29#FROZEN_UNITS`) */}
              <Control label="Content unit (#1 = newest)">
                <ToggleGroup
                  label="Content unit for chunking"
                  mono
                  options={units.map((_, i) => ({ key: String(i), label: `#${i + 1}` }))}
                  value={String(picked)}
                  onChange={(key) => setPicked(Number(key))}
                />
              </Control>
              <p className={`m-0 ${TYPE.note}`}>
                {monthText(unit.month)} · {count(characterCount(unit.text))} characters ·{" "}
                {chunks.length === 1 ? "1 passage" : `${count(chunks.length)} passages`} ·{" "}
                {unitTopic(unit) === null ? "Unclustered: fits none of the topics" : `Topic: ${unitTopic(unit)}`}
              </p>
              <ol className="m-0 flex list-none flex-col p-0">
                {chunks.map((chunk, i) => {
                  const passage = demo.passages[chunk.passage];
                  return (
                    <li key={chunk.id} className="flex flex-col gap-2 border-t border-border-hairline py-5 first:border-t-0">
                      <span className={`${TYPE.mono} font-semibold text-text-primary`}>
                        passage {i + 1} of {chunks.length} · {count(characterCount(passage.text))} characters ·{" "}
                        {partText(chunkParts(demo, way, chunk.id))}
                      </span>
                      {withContext ? <ContextText demo={demo} passage={passage} /> : null}
                      <PassageText demo={demo} passage={passage} unit={unit} withTopic={false} />
                    </li>
                  );
                })}
              </ol>
            </SubSection>
          </div>
        }
      />
      <MethodSection
        steps={[
          {
            title: "No chunking, one per post",
            plain:
              "No chunking keeps each content unit whole. One per post cuts at the post boundaries the Threads API records, so each passage is one post (a Threads post holds at most 500 characters).",
          },
          {
            title: "Fixed windows",
            plain:
              // 3 reviewer vòng 1: câu cũ tự mâu thuẫn ("at the window's edge if there is none" vẫn cắt giữa từ). Đo
              // 2026-11-26 trên file demo: 152 chỗ cắt bên trong bài (83 / 45 / 24), 0 chỗ không nằm ở dấu cách
              "A window of 300, 500 or 800 characters ends at the last space in its second half; only if that half had no space would it end at the window’s edge, inside a word, which never happens in these content units. The next window starts at the first word inside the last 40, 60 or 100 characters, so neighbouring passages share a few words. That overlap, about 12% of the window, is within the 10–15% the reference project suggests.",
          },
          {
            title: "Recursive 500",
            plain:
              "The text is split into paragraphs; a paragraph longer than 500 characters is split into sentences. Neighbouring pieces are then joined as long as the result stays within 500 characters.",
          },
          {
            title: "Semantic",
            plain: `Each sentence is turned into a vector with OpenAI ${embedding}, and each sentence is compared with the next one. A cut goes between two sentences whose similarity is below the 25th percentile of all neighbouring pairs in the ${count(units.length)} content units, or where the next sentence would take the passage past 800 characters. The percentile and the 800 are design choices, not tuned values.`,
            formula: [
              "cut between s_i and s_(i+1) if cos(s_i, s_(i+1)) < P_25 or end(s_(i+1)) − start(passage) > 800",
              "s_i: sentence i of a content unit · P_25: 25th percentile of cos over every neighbouring pair of sentences in every content unit · start, end: character positions in the content unit",
            ],
          },
          {
            title: "Context sentence",
            // ux-reviewer vòng 1 (lỗi chặn): đoạn trùng cả bài chỉ được dịch, không có câu ngữ cảnh
            // (`src/rag_demo/demo_file.py`, hàm `_context_of`); câu cuối ở `contextCopy` (một nguồn có test)
            plain: `Before the demo was published, Claude Haiku 5.5 read each content unit and each of its passages that is not the whole content unit, and wrote 1–2 sentences that place the passage in the content unit, in the language of the post (prompt version ${promptVersion(demo, "context")}), following Anthropic’s Contextual Retrieval (2024). ${contextCopy(pending).chunkingMethod}`,
          },
          {
            title: "Lengths",
            plain:
              "A length is the number of Unicode code points in the passage, the unit the chunker itself counts in. The median and the middle half (IQR) use linear interpolation on the sorted lengths, the same method as the rest of the dashboard.",
            formula: ["Q(p) = x_(⌊h⌋) + (h − ⌊h⌋) · (x_(⌊h⌋+1) − x_(⌊h⌋)), h = (n − 1) · p, positions from 0 · IQR = Q(0.75) − Q(0.25)"],
          },
        ]}
        limits={[
          "Lengths are in characters, not in model tokens.",
          "Fixed windows and Recursive 500 can leave a short last passage, and Semantic can leave very short ones; they are shown as they are.",
          "The rerankers never see the context sentence: they score the passage alone.",
          ...(pending.context
            ? ["Dense similarity for passages with their context sentence is not computed yet; it is planned for a later version."]
            : []),
          "The context sentences were written once; another model or prompt would write different ones.",
        ]}
      />
    </Section>
  );
}

// Bảng của trang (bảng 7 cách chia, bảng 19 bài, bảng cặp cosine): một kiểu cho cả 3 (PR 2b commit 3, NIT review
// commit 1: header lệch cột vì `pr-2` bị `pr-4` đè, cột nhảy khi đổi dòng chọn, hàng có hover mà không bấm được, số
// màu secondary trong khi bảng khác dùng primary). `table-fixed` + `colgroup`: bề rộng cột cố định, chữ đậm ở dòng
// chọn không đẩy cột. Mọi ô cùng `px-3` → header thẳng cột với số. Cột số căn phải, tabular-nums (K6). Dòng chọn có
// chữ (cột đầu tự ghi "selected"), không chỉ màu nền. Màn hẹp: cuộn ngang trong khung riêng, chọn được bằng bàn phím
// (axe scrollable-region-focusable)
type Column<R> = { header: string; width: string; numeric?: boolean; cell: (row: R) => ReactNode };

function DataTable<R>({
  label,
  columns,
  rows,
  rowKey,
  isSelected,
  minWidth,
  compact = false,
}: {
  label: string;
  columns: readonly Column<R>[];
  rows: readonly R[];
  rowKey: (row: R) => string;
  isSelected?: (row: R) => boolean;
  minWidth: number;
  compact?: boolean;
}) {
  const pad = compact ? "px-3 py-1.5" : "px-3 py-3";
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full table-fixed border-collapse" style={{ minWidth }}>
        <colgroup>
          {columns.map((column) => (
            <col key={column.header} style={{ width: column.width }} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-border-hairline align-bottom">
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={`px-3 py-2.5 ${column.numeric ? "text-right" : "text-left"} ${TYPE.th}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const on = isSelected?.(row) ?? false;
            return (
              <tr
                key={rowKey(row)}
                aria-current={on ? "true" : undefined}
                className={`border-t border-border-hairline align-baseline ${on ? "bg-warm-surface" : ""}`}
              >
                {columns.map((column, i) => {
                  const kind = column.numeric
                    ? `text-right ${TYPE.mono} whitespace-nowrap`
                    : `text-left ${TYPE.cell}`;
                  const className = `${pad} ${kind} text-text-primary ${on ? "font-semibold" : "font-normal"}`;
                  return i === 0 ? (
                    <th key={column.header} scope="row" className={className}>
                      {column.cell(row)}
                    </th>
                  ) : (
                    <td key={column.header} className={className}>
                      {column.cell(row)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Bảng 7 cách chia (Thy D3)
function ChunkingTable({ rows, selected }: { rows: { way: Way; stats: ChunkStats }[]; selected: Way }) {
  const number = (value: number | undefined) => (value === undefined ? "—" : count(Math.round(value)));
  const columns: Column<{ way: Way; stats: ChunkStats }>[] = [
    {
      header: "Chunking method",
      width: "28%",
      cell: ({ way }) => (
        <>
          {WAYS_SHOWN[way].label}
          {way === selected ? <span className={`${TYPE.label} ml-2 font-medium`}>selected</span> : null}
        </>
      ),
    },
    { header: "Passages (n)", width: "13%", numeric: true, cell: ({ stats }) => count(stats.count) },
    { header: "Median", width: "12%", numeric: true, cell: ({ stats }) => number(stats.lengths?.median) },
    {
      header: "Middle half (IQR)",
      width: "19%",
      numeric: true,
      cell: ({ stats }) => (stats.lengths === null ? "—" : `${number(stats.lengths.q1)}–${number(stats.lengths.q3)}`),
    },
    { header: "Shortest", width: "14%", numeric: true, cell: ({ stats }) => number(stats.lengths?.min) },
    { header: "Longest", width: "14%", numeric: true, cell: ({ stats }) => number(stats.lengths?.max) },
  ];
  return (
    <DataTable
      label="Passage lengths of every chunking method"
      columns={columns}
      rows={rows}
      rowKey={(row) => row.way}
      isSelected={(row) => row.way === selected}
      minWidth={600}
    />
  );
}

// Màu ô heatmap cosine: cùng thang tuần tự amber với heatmap giờ đăng của /analytics (MIX_MIN–MIX_MAX), trải tuyến tính
// từ cosine thấp nhất tới cao nhất của các cặp đang vẽ
function heatBackground(value: number, lo: number, hi: number): string {
  const mix = hi <= lo ? (MIX_MIN + MIX_MAX) / 2 : MIX_MIN + ((value - lo) / (hi - lo)) * (MIX_MAX - MIX_MIN);
  return `color-mix(in oklab, var(--amber-700) ${mix.toFixed(1)}%, var(--amber-soft))`;
}

function topicName(unit: Unit): string {
  return unitTopic(unit) ?? "Unclustered";
}

// Khối Embedding (PR 2b, Thy chọn D1 2026-11-26): heatmap 19 × 19 cosine giữa các content unit (cách "whole": mỗi đoạn
// là cả bài, mã chunk = thứ tự bài — đo 2026-11-26) + top-5 láng giềng gần của 1 đoạn ở cách chia đang chọn (lưới đủ
// đoạn 102 × 102 ~3px / ô trên điện thoại). Không có thiết lập làm đổi xếp hạng → bước 3 của bản đồ vẫn "fixed"
function EmbeddingBlock({ demo, way }: { demo: DemoFile; way: Way }) {
  const [unitIndex, setUnitIndex] = useState(0);
  const [passageIndex, setPassageIndex] = useState(0);
  const [active, setActive] = useState<{ a: number; b: number } | null>(null);
  const units = demo.units;
  const whole = cosineSpread(demo, "whole");
  const embedding = provenanceText(demo, (p) => p.embedding_model, "text-embedding-3-small");
  const pending = pendingOf(demo);
  const unit = units[Math.min(unitIndex, units.length - 1)];
  const chunks = demo.ways[way].filter((chunk) => chunk.unit === unit.id).sort((a, b) => a.start - b.start);
  const chosen = chunks[Math.min(passageIndex, chunks.length - 1)];
  const neighbours = chosen ? nearestPassages(demo, way, chosen.id, NEIGHBOURS) : [];
  const unitNumber = (id: string) => units.findIndex((u) => u.id === id) + 1;
  const pairText = (a: number, b: number) =>
    `#${a + 1} (${topicName(units[a])}) and #${b + 1} (${topicName(units[b])}): cosine ${cosineText(cosineOf(demo, "whole", a, b))}`;
  return (
    <Section
      id="embedding"
      n={ragNumber("embedding")}
      short={ragShort("embedding")}
      title="Turn passages into vectors"
      purpose={`How similar the content units and their passages are once each is turned into a vector: the similarity that dense retrieval in block ${ragNumber("passages")} ranks by.`}
    >
      <AnswerRow
        answer={
          whole === null
            ? "There are too few content units to compare."
            : `Between any two of the ${count(units.length)} content units, cosine similarity runs from ${cosineText(whole.low.value)} to ${cosineText(whole.high.value)}, with a median of ${cosineText(whole.median)}.`
        }
        points={[
          `**Embedding:** before the demo was published, OpenAI ${embedding} turned every passage into a vector, a list of numbers in which texts with a similar meaning point in a similar direction.`,
          "**Cosine similarity:** compares the directions of two vectors; 1 means the same direction. It is a relative measure, not a share of meaning in common, so read the cells against each other.",
          `**Where it is used:** dense retrieval ranks the passages by the cosine between the question and each passage (block ${ragNumber("passages")}).`,
        ]}
        keyNumbers={
          whole === null
            ? undefined
            : [
                {
                  value: cosineText(whole.median),
                  label: "Cosine between two content units (median)",
                  term: "embedding",
                  note: `Middle half ${cosineText(whole.q1)}–${cosineText(whole.q3)} (IQR), n = ${count(whole.pairs)} pairs.`,
                },
                {
                  value: cosineText(whole.high.value),
                  label: "Most similar pair",
                  note: `#${whole.high.a + 1} (${topicName(units[whole.high.a])}) and #${whole.high.b + 1} (${topicName(units[whole.high.b])}).`,
                },
                {
                  value: cosineText(whole.low.value),
                  label: "Least similar pair",
                  note: `#${whole.low.a + 1} (${topicName(units[whole.low.a])}) and #${whole.low.b + 1} (${topicName(units[whole.low.b])}).`,
                },
              ]
        }
        below={
          <div className="flex flex-col gap-2">
            {whole === null ? null : (
              <SubSection
                title={`Similarity between the ${count(units.length)} content units`}
                note="Each cell is the cosine between two whole content units; darker means more similar. Rows and columns are the content units, #1 = newest."
              >
                <CosineMap
                  demo={demo}
                  spread={whole}
                  active={active}
                  onActivate={setActive}
                  readout={active ? pairText(active.a, active.b) : "Point at a cell for the two content units and their cosine; the table below lists every pair."}
                />
              </SubSection>
            )}
            <SubSection
              title="The nearest passages to one passage"
              note={`Cut with ${WAYS_SHOWN[way].label} (block ${ragNumber("chunking")}): the ${NEIGHBOURS} passages with the highest cosine to the chosen one, from all content units (${NEIGHBOURS} is a design choice).`}
            >
              <Control label="Content unit (#1 = newest)">
                <ToggleGroup
                  label="Content unit for nearest passages"
                  mono
                  options={units.map((_, i) => ({ key: String(i), label: `#${i + 1}` }))}
                  value={String(unitIndex)}
                  onChange={(key) => {
                    setUnitIndex(Number(key));
                    setPassageIndex(0);
                  }}
                />
              </Control>
              {chunks.length > 1 ? (
                <Control label="Passage of that content unit">
                  <ToggleGroup
                    label="Passage for nearest passages"
                    mono
                    options={chunks.map((_, i) => ({ key: String(i), label: `P${i + 1}` }))}
                    value={String(Math.min(passageIndex, chunks.length - 1))}
                    onChange={(key) => setPassageIndex(Number(key))}
                  />
                </Control>
              ) : null}
              {chosen ? (
                <>
                  <div className="flex flex-col gap-2 rounded-xl border border-border-hairline bg-bg-sunken px-5 py-4">
                    <span className={`${TYPE.mono} font-semibold text-text-primary`}>
                      chosen passage · #{unitNumber(chosen.unit)} · passage {chunks.indexOf(chosen) + 1} of {chunks.length}
                    </span>
                    <PassageText demo={demo} passage={demo.passages[chosen.passage]} unit={unit} />
                  </div>
                  <ol className="m-0 flex list-none flex-col p-0">
                    {neighbours.map((neighbour, i) => {
                      const chunk = demo.ways[way][neighbour.chunk];
                      const owner = units.find((u) => u.id === chunk.unit)!;
                      return (
                        <li
                          key={neighbour.chunk}
                          className="grid grid-cols-1 gap-3 border-t border-border-hairline py-5 first:border-t-0 sm:grid-cols-[112px_minmax(0,1fr)] sm:gap-6"
                        >
                          <div className="flex flex-row flex-wrap items-baseline gap-x-3 gap-y-1 sm:flex-col sm:gap-1">
                            <span className={`${TYPE.mono} whitespace-nowrap font-semibold text-text-primary`}>
                              nearest {i + 1}
                            </span>
                            <span className={`${TYPE.mono} text-text-secondary`}>{cosineText(neighbour.cosine)}</span>
                            <span className={TYPE.label}>cosine similarity</span>
                          </div>
                          <div className="flex min-w-0 flex-col gap-2">
                            <span className={TYPE.label}>
                              #{unitNumber(chunk.unit)} · {chunk.unit === chosen.unit ? "same content unit" : "another content unit"}
                            </span>
                            <PassageText demo={demo} passage={demo.passages[chunk.passage]} unit={owner} />
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </>
              ) : null}
            </SubSection>
          </div>
        }
      />
      <MethodSection
        steps={[
          {
            title: "Embedding",
            plain: embeddingMethodText(embedding, pending),
          },
          {
            title: "Cosine similarity",
            plain:
              "Each vector is first scaled to length 1, so the cosine of two vectors is their dot product. The file stores every cosine rounded to 6 decimals; the page shows 3.",
            formula: ["cos(a, b) = (a · b) ÷ (‖a‖ ‖b‖)", "a, b: the vectors of two passages · a · b: sum of the products of their coordinates · ‖a‖: length of a"],
          },
          {
            title: "Colours",
            plain:
              "The colour of a cell grows linearly from the lowest to the highest cosine among the pairs drawn, on the same amber scale as the posting-time heatmap of the Analytics page. The diagonal (a content unit with itself) is not stored and stays grey.",
          },
          {
            title: "Nearest passages",
            // code-reviewer + copy-reviewer vòng 1 (lỗi chặn): hoà theo mã chunk của cách chia (`nearestPassages`), không
            // theo mảng `passages` của file (đã gộp chữ trùng, thứ tự khác ở 6/7 cách chia). Mã chunk dựng theo bài
            // (bài mới trước) rồi vị trí trong bài (`src/rag_demo/chunking.py#build_chunks`)
            plain: `For the chosen passage, every other passage of the same chunking method is sorted by its cosine to it, highest first; the first ${NEIGHBOURS} are shown. Equal cosines keep that chunking method’s order of passages: newest content unit first, then position in the text.`,
          },
        ]}
        limits={[
          "The map and the nearest passages use the vectors of the original text, without the context sentence.",
          `The map compares whole content units only. A passage-by-passage map would need up to ${count(Math.max(...WAYS.map((w) => demo.ways[w].length)) ** 2)} cells, about 3 pixels each on a phone (a design choice); the nearest-passage list shows passages instead.`,
          `${count(units.length)} content units are too few to read groups of topics from the map.`,
        ]}
      />
    </Section>
  );
}

// Lưới 19 × 19 (D1). Ô không nhận focus (361 điểm dừng Tab quá nhiều cho bàn phím): lưới là `role="img"` có nhãn tóm
// tắt; người dùng bàn phím / trình đọc màn hình mở "Show as table" — mọi cặp, cosine cao nhất trước (Thy chọn
// 2026-11-27, như heatmap giờ đăng của /analytics). Ở màn hẹp lưới cuộn ngang trong khung riêng (như bảng), không bóp ô
// dưới cỡ đọc được
function CosineMap({
  demo,
  spread,
  active,
  onActivate,
  readout,
}: {
  demo: DemoFile;
  spread: CosineSpread;
  active: { a: number; b: number } | null;
  onActivate: (pair: { a: number; b: number } | null) => void;
  readout: string;
}) {
  const n = demo.ways.whole.length;
  const lo = spread.low.value;
  const hi = spread.high.value;
  const columns = { gridTemplateColumns: `32px repeat(${n}, minmax(0, 1fr))` };
  const units = demo.units;
  const pairs = cosinePairs(demo, "whole");
  const unitCell = (i: number) => `#${i + 1} · ${topicName(units[i])}`;
  return (
    <div className="flex flex-col gap-4">
      {/* ≥ xl: chú giải + dòng đọc cặp đứng cạnh lưới (lưới giới hạn 760px — không để ~400px trống bên phải, L5). Từ
          xl, không lg: ở 1024px cột phải chỉ còn ~120px (Thy chọn 2026-11-27). Dưới xl lưới cũng tối đa 760px (Thy chọn
          2026-11-27, ux-reviewer: ở 1024–1279px lưới 910px cao ~900px, dòng đọc cặp ngay dưới rơi khỏi màn hình) */}
      <div className="flex flex-col gap-3 xl:grid xl:grid-cols-[minmax(0,760px)_minmax(0,1fr)] xl:items-start xl:gap-8">
        <div className="w-full max-w-[760px] overflow-x-auto" tabIndex={0} role="region" aria-label="Cosine similarity map, scrolls sideways on small screens">
          <div
            role="img"
            aria-label={`Cosine similarity between every pair of the ${n} content units, from ${cosineText(lo)} to ${cosineText(hi)}; median ${cosineText(spread.median)}.`}
            // ở 1440 lưới trải hết card thì ô ~55px, cả lưới cao ~1.100px — cột 760px cho ô ~37px, vẫn đọc rõ
            className="grid min-w-[520px] gap-[2px]"
            style={columns}
            onMouseLeave={() => onActivate(null)}
          >
            <span aria-hidden="true" />
            {Array.from({ length: n }, (_, b) => (
              <span key={`c${b}`} aria-hidden="true" className={`${TYPE.mono} text-center text-text-secondary`}>
                {b + 1}
              </span>
            ))}
            {Array.from({ length: n }, (_, a) => (
              <Fragment key={`r${a}`}>
                <span aria-hidden="true" className={`${TYPE.mono} pr-1 text-right text-text-secondary`}>
                  #{a + 1}
                </span>
                {Array.from({ length: n }, (_, b) => {
                  const on = active !== null && ((active.a === a && active.b === b) || (active.a === b && active.b === a));
                  return (
                    <span
                      key={`${a}-${b}`}
                      aria-hidden="true"
                      onMouseEnter={() => onActivate(a === b ? null : { a: Math.min(a, b), b: Math.max(a, b) })}
                      className={`aspect-square rounded-[3px] border ${on ? "border-text-primary" : "border-border-hairline"}`}
                      style={{ background: a === b ? "var(--bg-sunken)" : heatBackground(cosineOf(demo, "whole", a, b), lo, hi) }}
                    />
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3 xl:sticky xl:top-6">
          <p className={`m-0 min-h-[20px] ${TYPE.note} text-text-primary`} aria-live="polite">
            {readout}
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] text-text-secondary">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono tabular-nums">{cosineText(lo)}</span>
              <span
                aria-hidden="true"
                className="h-2.5 w-28 rounded-full border border-border-hairline"
                style={{ background: `linear-gradient(90deg, ${heatBackground(lo, lo, hi)}, ${heatBackground(hi, lo, hi)})` }}
              />
              <span className="font-mono tabular-nums">{cosineText(hi)}</span>
              <span>cosine similarity</span>
            </div>
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-5 rounded-[3px] border border-border-hairline bg-bg-sunken" />
              <span>a content unit with itself (not stored)</span>
            </div>
          </div>
        </div>
      </div>
      {/* Nút mở bảng: cùng kiểu nút "Show as table" của /analytics (`PostingTimeHeatmap.tsx`) — viền + nền + chevron,
          vùng chạm 44px (C3) */}
      <details className="group">
        <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-2 rounded-full border border-border-hairline bg-bg-surface px-4 text-[13px] font-semibold text-text-primary hover:border-amber-600 hover:text-amber-700 [&::-webkit-details-marker]:hidden">
          <CaretDown size={16} aria-hidden="true" className="transition-transform duration-150 group-open:rotate-180" />
          Show as table
        </summary>
        <div className="mt-3 flex flex-col gap-2">
          <p className={`m-0 ${TYPE.note}`}>
            All {count(pairs.length)} pairs of content units, the most similar first.
          </p>
          <DataTable
            label="Cosine similarity of every pair of content units, as a table"
            columns={[
              { header: "Content unit", width: "40%", cell: (pair: CosinePair) => unitCell(pair.a) },
              { header: "Other content unit", width: "40%", cell: (pair: CosinePair) => unitCell(pair.b) },
              { header: "Cosine", width: "20%", numeric: true, cell: (pair: CosinePair) => cosineText(pair.value) },
            ]}
            rows={pairs}
            rowKey={(pair) => `${pair.a}-${pair.b}`}
            minWidth={480}
            compact
          />
        </div>
      </details>
    </div>
  );
}

type PathRow = { aspect: string; demo: ReactNode; base: ReactNode; chatbot: ReactNode };

// Thy duyệt 2026-12-11: nói rõ demo này dẫn tới đâu. Chỉ cột đầu có thật; ngưỡng của knowledge base là số tạm ở
// `docs/roadmap.md` mục F, cổng của chatbot chưa chốt. Không gọi demo là knowledge base (UI-0001-kb-next)
function PathTable({ demo }: { demo: DemoFile }) {
  const rows: PathRow[] = [
    {
      aspect: "Content",
      demo: `${count(demo.units.length)} content units, frozen on Nov 5, 2026`,
      base: "Content units and the author’s answers to followers, updated as new ones arrive",
      chatbot: "The knowledge base",
    },
    {
      aspect: "Questions",
      demo: `${count(demo.questions.length)}, fixed in advance; you can also type your own (keyword search only)`,
      base: "A test set of real follower questions, once their privacy review is done, plus some written by hand",
      chatbot: "Asked by followers",
    },
    {
      aspect: "Output",
      demo: "Ranked source passages",
      base: "Ranked source passages",
      chatbot: "A written answer based on those passages",
    },
    {
      aspect: "Bar to pass",
      demo: "None: an illustration, not an evaluation",
      base: (
        <>
          Provisional: <TermMore term="recall-at-10">recall@10</TermMore> ≥ 0.80,{" "}
          <TermMore term="ndcg-at-10">nDCG@10</TermMore> ≥ 0.60, and better than keyword search alone
        </>
      ),
      chatbot: "To be defined: does each answer stay true to its sources?",
    },
  ];
  const columns: Column<PathRow>[] = [
    { header: "Aspect", width: "13%", cell: (row) => row.aspect },
    { header: "This demo (live)", width: "29%", cell: (row) => row.demo },
    { header: "Knowledge base (next)", width: "31%", cell: (row) => row.base },
    { header: "Chatbot (next)", width: "27%", cell: (row) => row.chatbot },
  ];
  return (
    <DataTable
      label="This demo, the knowledge base and the chatbot compared"
      columns={columns}
      rows={rows}
      rowKey={(row) => row.aspect}
      minWidth={720}
    />
  );
}

function AboutBlock({ demo }: { demo: DemoFile }) {
  const partly = nonGoldKept(demo, LLM_MAX_SCORE);
  // Mẫu số = cặp NGOÀI đáp án (copy-reviewer 2026-11-12; đo 2026-11-25: 4.012 trong 4.280 cặp)
  const pairs = `the ${count(partly.allPairs)} pairs of ${count(demo.questions.length)} questions × ${count(demo.passages.length)} distinct passages from all ${WAYS.length} chunking methods, minus the pairs in the fixed answers`;
  const examples = honestExamples(demo);
  const embedding = provenanceText(demo, (p) => p.embedding_model, "text-embedding-3-small");
  const crossEncoder = provenanceText(
    demo,
    (p) => (p.cross_encoder as Record<string, unknown> | undefined)?.model,
    "BAAI/bge-reranker-v2-m3",
  );
  return (
    <Section
      id="about"
      n={ragNumber("about")}
      short={ragShort("about")}
      title="What this demo is, and is not"
      purpose="Which models were used, and what the numbers on this page can and cannot tell."
    >
      <AnswerRow
        answer={`An illustration of how retrieval steps behave, not an evaluation: ${demo.units.length} content units and ${demo.questions.length} questions are far too few to say which setup is best.`}
        points={[
          `**The correct answers stay as fixed in advance.** Of the ${count(partly.pairs)} question–passage pairs outside the fixed answers, Claude Haiku rated ${count(partly.total - partly.top)} of them 2 (“partly answers”) and ${partly.top === 0 ? "none" : count(partly.top)} ${LLM_MAX_SCORE} (“answers directly”). Some do answer in part, others are Haiku mistakes${examplesPointer(examples.length)}. These ${count(partly.total)} pairs are still not marked as ★ correct answer.`,
          // copy-reviewer 2026-11-12: bản dịch còn giữ cả từ tiếng Pháp (logement, classe énergétique…); 2026-11-25:
          // chỉ tên hãng Việt giữ tiếng Việt (Gant, Tommy thì không) — "Thiên Long" còn trong bản dịch của 7 đoạn (đo
          // 2026-11-25), UI-0040-honest-data-notes bắt buộc nêu tên hãng
          "**English text is machine translation.** Dish names and Vietnamese brand names (such as Thiên Long pens) stay in Vietnamese, and French words the author used (such as logement or déstockage) often stay in French. A passage that starts mid-sentence sometimes keeps a few Vietnamese words.",
          <>
            <strong className="font-semibold text-text-primary">Credit:</strong> the page follows the structure of the open-source{" "}
            <a
              href="https://github.com/vietnh1009/RAG-pipeline-visualizer"
              className="font-medium text-amber-700 underline underline-offset-4"
              rel="noopener noreferrer"
              target="_blank"
            >
              RAG-pipeline-visualizer
            </a>{" "}
            by vietnh1009; the code here is written from scratch.
          </>,
        ]}
        keyNumbers={[
          { value: count(demo.questions.length), label: "Questions", note: "Fixed in advance, each with its correct content units." },
          {
            value: count(partly.total),
            label: "Extra “partly answers”",
            term: "extra-partly",
            // nhãn ngắn: ở 375 chữ dài tràn mép hộp 18px (ux-shots L2, 2026-11-25); nghĩa đủ ở `note` ngay dưới
            share: { part: partly.total, whole: partly.pairs, of: `${count(partly.pairs)} other pairs` },
            note: `Question–passage pairs outside the fixed answers that Claude Haiku rated 2 or more. The ${count(partly.pairs)} are ${pairs}.`,
          },
        ]}
        below={
          <div className="flex flex-col gap-6">
            <SubSection title="From this demo to the chatbot" note="Only the demo exists today; the knowledge base comes next, then the chatbot.">
              <PathTable demo={demo} />
            </SubSection>
            {examples.length > 0 ? (
              // UI-0040-honest-data-notes: ví dụ thật cho số trên (reviewer 2026-11-12), đọc chữ từ file đang chạy
              <SubSection title={examplesHeading(examples.length, partly.total)} note="Real pairs from the demo file, in the English translation.">
                <ol className="m-0 flex list-none flex-col p-0">
                  {examples.map((example) => {
                    const q = demo.questions.find((item) => item.number === example.question)!;
                    const passage = demo.passages[example.passage];
                    return (
                      <li
                        key={`${example.question}-${example.passage}`}
                        className="flex flex-col gap-2 border-t border-border-hairline py-5 first:border-t-0"
                      >
                        <span className={`${TYPE.mono} font-semibold text-text-primary`}>
                          {example.kind} · Q{q.number} · Haiku score {scoreText(q.llm[example.passage].score, "haiku", false)}
                        </span>
                        <p className={`m-0 ${TYPE.body}`}>
                          <span className="font-semibold text-text-primary">Question:</span> “{q.english}”
                        </p>
                        <p className={`m-0 ${TYPE.body}`}>
                          <span className="font-semibold text-text-primary">Passage:</span> “{showEmoji(passage.en)}”
                        </p>
                        <p className={`m-0 ${TYPE.body}`}>
                          <span className="font-semibold text-text-primary">Why:</span> {example.why}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </SubSection>
            ) : null}
          </div>
        }
      />
      <MethodSection
        steps={[
          {
            title: "Computed in advance",
            // code-reviewer + copy-reviewer vòng 3: file không chứa vector, chỉ điểm cosine đã tính sẵn
            // NIT PR 3a commit 3: chưa nhắc câu Haiku viết × đoạn (có khi file không còn chờ phần "transformed")
            plain: `Computed once in advance and stored in one file: the similarity between every ${pendingOf(demo).transformed ? "question" : "question, and every query Claude Haiku wrote from it,"} and every passage, from OpenAI ${embedding} vectors (made through its API; the vectors themselves are not in the file), cross-encoder scores for every question–passage pair (${crossEncoder}, run on a laptop GPU), and Claude Haiku 5.5 outputs (through Anthropic’s API). Your browser downloads that file and runs BM25, fusion and sorting itself.`,
          },
          {
            title: "Claude Haiku’s roles",
            // code-reviewer vòng 1: file còn câu ngữ cảnh + câu hỏi biến đổi (gồm HyDE) do Haiku viết — nói rõ trang chưa dùng
            // PR 2b: câu ngữ cảnh nay là vai thứ 3 (công tắc ở khối Chunking); RAG PR 3a: câu biến đổi là vai thứ 4
            // (khối Pre-retrieval)
            plain: `On this page, Claude Haiku 5.5 plays four roles: translating every passage for reading (${translationVersions(demo)}), writing the context sentence of every passage that is not a whole content unit (prompt version ${promptVersion(demo, "context")}; block ${ragNumber("chunking")}), rewriting each question for searching (prompt version ${promptVersion(demo, "transform")}; block ${ragNumber("transform")}), and scoring every question–passage pair from 0 to 3 (prompt version ${rerankPromptVersion(demo)}). It never writes the final answer: the page only ranks passages from the channel.`,
          },
        ]}
        limits={[
          "A model score is stored once and never re-run, so the page always shows the same numbers for the same setup.",
          "The frozen content units are not updated by the scheduled data jobs; the rest of the dashboard is.",
        ]}
      />
    </Section>
  );
}

// Bảng thuật ngữ của trang (luật dashboard: thuật ngữ định nghĩa tại chỗ hoặc ở bảng thuật ngữ; PR 2a, Thy chốt
// 2026-11-25). Cùng markup với /topics (`TermGroups`); nhãn Key numbers link tới đây bằng `term`. Hằng số đọc từ
// engine / file demo, không gõ số tay. Chữ là bản nháp: copy-reviewer đọc, Thy duyệt.
function TermsBlock({ demo }: { demo: DemoFile }) {
  const keep = demo.provenance.llm_keep_min_score;
  const groups: TermGroup[] = [
    {
      title: "1 · The data",
      lead: "What the demo searches, and what one search result is.",
      entries: [
        {
          id: "rag",
          term: "RAG",
          plain:
            "Retrieval-augmented generation: a system first retrieves passages relevant to a question, then a language model writes an answer from them. This page shows only the retrieval part; it ranks passages and writes no answer.",
        },
        {
          id: "content-unit",
          term: "Content unit",
          // copy-reviewer vòng 1: trang này đếm "posts" trong một content unit → "One post" tự mâu thuẫn; /topics giữ
          // câu của nó (gọi phần sau là "follow-up parts")
          plain: `One thread as the author published it: the opening post plus the follow-up posts the author added in the same thread. Replies to followers are left out. This demo searches ${count(demo.units.length)} frozen content units.`,
        },
        {
          id: "passage",
          term: "Passage",
          plain:
            "A piece of a content unit that retrieval scores and ranks. The chunking method decides how a content unit is cut into passages; with “No chunking”, a passage is the whole content unit.",
        },
        {
          id: "chunking",
          term: "Chunking",
          plain: `Cutting each content unit into passages. The page offers ${WAYS.length} methods; the method changes how many passages there are and how long they are. Block ${ragNumber("chunking")} compares them.`,
        },
        {
          id: "context-sentence",
          term: "Context sentence",
          plain: contextCopy(pendingOf(demo)).term,
        },
        {
          id: "precomputed",
          term: "Precomputed",
          plain:
            "Model scores (dense similarity, cross-encoder, Claude Haiku) computed once in advance and stored in the demo file. Your browser ranks and sorts them; it never calls a model.",
        },
      ],
    },
    {
      title: "2 · Finding passages",
      lead: "How retrieval scores each passage against the question.",
      entries: [
        {
          id: "bm25",
          term: "BM25",
          plain: `A keyword score: a passage scores higher the more of the query’s words it contains (each repeat adds less); rare words weigh more, and long passages are scored down. The query is the question as searched: as typed, or a rewrite from block ${ragNumber("transform")}. A passage that shares no word with the query scores 0 and is not ranked. Formula: block ${ragNumber("passages")}, Method.`,
        },
        // PR 2b commit 3 (NIT copy-reviewer): mục cũ "Embedding, dense similarity" chỉ định nghĩa cosine câu hỏi–đoạn,
        // trong khi khối Embedding so đoạn với đoạn → 2 mục: thước đo chung, rồi cách dense retrieval dùng nó
        {
          id: "embedding",
          term: "Embedding, cosine similarity",
          plain: `An embedding turns a text into a vector (a list of numbers) so that texts with similar meaning get vectors pointing in similar directions. Cosine similarity compares the directions of two vectors: 1 means the same direction, and higher means closer in meaning. Block ${ragNumber("embedding")} uses it to compare content units and passages with each other.`,
        },
        {
          id: "dense",
          term: "Dense similarity",
          plain:
            "The cosine similarity between the question’s vector and a passage’s vector. Dense retrieval ranks passages by it, so a passage close in meaning can rank high even with no word in common with the question.",
        },
        // RAG PR 4a commit 4 (NIT vòng 2 commit 1): câu cũ "by rank, not by score" sai từ khi có weighted / DBSF
        {
          id: "hybrid",
          term: "Hybrid",
          plain: `Combines the BM25 list and the dense list into one. By default it combines them by rank, with reciprocal rank fusion (RRF): each list gives a passage 1 ÷ (${RRF_K} + its rank), and the two values are added. Weighted fusion and DBSF combine them by score instead.`,
        },
        {
          id: "score-fusion",
          term: "Weighted fusion, DBSF",
          plain: `Two ways to combine the BM25 and dense lists by score, chosen in block ${ragNumber("passages")} when retrieval is Hybrid. Weighted fusion rescales each list’s scores to 0–1 and adds them, with weight α on the dense score and 1 − α on BM25. Distribution-based score fusion (DBSF) rescales each list by its own mean and spread, as the Qdrant vector database does, and adds the two. Formulas: block ${ragNumber("passages")}, Method.`,
        },
        {
          id: "metadata-filter",
          term: "Metadata filter",
          plain: `Keeps only the passages whose topic, month or part of the thread matches what you select in block ${ragNumber("passages")}, before retrieval ranks them. It removes passages from the list; it does not change any passage’s BM25 score or cosine similarity.`,
        },
        // RAG PR 3a: khối 06 Pre-retrieval
        {
          id: "rewriting",
          term: "Question rewriting",
          // NIT PR 3a commit 3: "Changing the question" lệch Expand / Step-back (chỉ thêm câu); bản expand là danh sách từ
          plain: `Searching other texts instead of the question, or as well as it (block ${ragNumber("transform")}): a rewrite meant to be clearer, a list of related terms, a HyDE post, other phrasings, sub-questions or a broader question, all written in advance by Claude Haiku. Also called pre-retrieval or query transformation.`,
        },
        {
          id: "hyde",
          term: "HyDE",
          // NIT PR 3a commit 3: trích nguồn + nói rào (bài báo không nói "closer to"; researcher kiểm arXiv 2212.10496
          // 2026-12-09) + nói BM25 cũng tìm bằng bài giả
          plain:
            // copy-reviewer vòng 1 (chặn, researcher kiểm §3.2 ar5iv 2026-12-09): bài báo lấy trung bình vector của N bài
            // giả + vector câu hỏi (phương trình 8) — trang tìm bằng một bài giả, không kèm câu hỏi
            "Hypothetical Document Embeddings (Gao et al., 2022): a short made-up passage that would answer the question is searched in its place. The idea is that an answer-shaped text tends to land among the real passages that answer, even when some of its details are wrong. The paper averages the vectors of several made-up passages and of the question, for dense search; this page searches one made-up post alone, with BM25 as well, and never shows it as an answer.",
        },
        {
          id: "merge",
          term: "Merging several queries",
          plain: `When an option gives several queries, each is searched and each retriever merges its own lists the way Hybrid’s RRF fusion does: each list gives a passage 1 ÷ (${RRF_K} + its rank), and the values are added.`,
        },
        {
          id: "tie",
          term: "Tie, rank range",
          // 3 reviewer vòng 1: phải khớp ngoại lệ Haiku của Method khối 04 và chú giải "Tied" (`rerankHaiku`)
          plain:
            "Passages whose scores are equal after rounding to 6 decimals share a rank range such as “3–4”, because no order between them is more correct. The exception is Claude Haiku reranking: equal Haiku scores keep the order of the step before, so they share a range only if they were already tied there.",
        },
      ],
    },
    {
      // RAG PR 4a commit 4: nhóm cũ "Reranking" → mọi bước của khối 08, theo thứ tự pipeline
      title: "3 · After retrieval",
      lead: `The steps block ${ragNumber("post")} can run on the retrieved list, in pipeline order: rescoring its top, dropping passages, reordering it.`,
      entries: [
        {
          id: "top-n",
          term: "Top-N",
          // copy-reviewer vòng 2: khớp `rerankBlockSize` + Method khối 04 — nhóm hoà ở mốc N được rerank cả nhóm
          // RAG PR 4a commit 2: N là thanh kéo của khối 08 → K > N thì đoạn "not reranked" hiện được
          plain: `How many passages at the top of the retrieval list a reranker rescores: N, set in block ${ragNumber("post")} (${TOP_N_SLIDER.start} by default, a design choice), plus any passages tied with the Nth. Passages below them keep their order and score and are marked “not reranked”.`,
        },
        {
          id: "cross-encoder",
          term: "Cross-encoder",
          plain:
            "A model that reads the question and one passage together and returns one relevance score, a logit: any real number, higher means more relevant. Here: BAAI/bge-reranker-v2-m3.",
        },
        {
          id: "haiku-score",
          term: "Claude Haiku score",
          plain: `A score from 0 to 3 that Claude Haiku 5.5 gave each question–passage pair: 0 not about the question’s topic, 1 same topic but no help, 2 partly answers, 3 answers directly. ${keep} or more is labelled “keep” (a design choice). The label itself removes no passage; the Haiku relevance filter in block ${ragNumber("post")} is the step that drops passages below ${keep}.`,
        },
        // RAG PR 4a commit 4: 3 bước mới của khối 08 (commit 3). Chữ theo Method khối 08 (`postMethodSteps`)
        {
          id: "haiku-filter",
          term: "Haiku relevance filter",
          plain: `Drops every passage whose Claude Haiku score is below ${keep}, across the whole list. It is a separate step from Haiku reranking and works with any reranking choice; the passages left keep their order.`,
        },
        {
          id: "near-duplicate",
          term: "Near-duplicate filter",
          plain: `Goes down the list and drops a passage whose cosine similarity with a passage already kept above it reaches the threshold (${sliderNumber(NEAR_DUPLICATE_SLIDER.start)} by default, a design choice). Of two near-duplicates, only the one listed lower can be dropped because of the other.`,
        },
        {
          id: "mmr",
          term: "MMR (maximal marginal relevance)",
          plain: `Reorders the list one pick at a time (with reranking on, only the reranked passages): each pick is the passage that best balances relevance against similarity to the passages already picked, with λ setting the balance (${sliderNumber(LAMBDA_SLIDER.start)} by default, a design choice; 1 means relevance only). It moves passages but drops none.`,
        },
      ],
    },
    {
      title: "4 · Reading the result",
      lead: "What the marks and numbers next to the ranked passages mean.",
      entries: [
        {
          id: "correct-answer",
          term: "Correct answer (★)",
          plain:
            "The content units that answer a question, fixed by post id before any retrieval ran. A passage is marked ★ when it belongs to one of them; for Q5 and Q8 it must also overlap the part of the text that holds the answer.",
        },
        {
          id: "answer-rank",
          term: "Correct answer rank",
          plain: `The rank of the best-ranked correct passage in the full ranked list, before the top-K cut. When the answer needs 2 content units, it is the rank of the one found later. Block ${ragNumber("passages")} gives it after retrieval, block ${ragNumber("post")} on the final list.`,
        },
        {
          id: "top-k",
          term: "Top-K",
          plain: `How many passages a list shows: the first K, set in block ${ragNumber("post")} (${K_DEFAULT} by default, a design choice). Passages tied with the Kth are shown too, marked “tied across the cut”.`,
        },
        // RAG PR 4a commit 4 (NIT vòng 1 commit 2: thiếu mục cho "rerank: 15 ▲ 14")
        {
          id: "rank-going-in",
          term: "Rank going in, arrow (▲ / ▼)",
          plain: `A mark such as “rerank: 15 ▲ 14” on a passage in block ${ragNumber("post")}: the passage was 15th in the list reranking received and moved up 14 places. Only reranking and MMR reorder the list, so only they leave a mark; ▼ means down. Filters only drop passages and leave no mark.`,
        },
        // RAG PR 3b commit 3
        { id: "matched-word", term: MATCH_NAME, plain: MATCH_TERM },
        {
          id: "extra-partly",
          term: "Extra “partly answers”",
          plain: `Question–passage pairs outside the fixed answers that Claude Haiku rated ${keep} or more. Some do answer in part, others are Haiku mistakes; the fixed answers are not changed.`,
        },
        {
          id: "placeholders",
          term: "[emoji], [French flag]",
          plain: `Placeholders in the text shown on this page. [emoji] stands for an emoji that exists only on Threads and comes back from the API as the character ${THREADS_EMOJI}; [French flag] stands for a flag that some systems show as two letters. The stored text and the scores keep the original characters.`,
        },
      ],
    },
    {
      // Thy duyệt 2026-12-11: 2 thước đo ở bảng "From this demo to the chatbot" (N2: công thức + nghĩa ký hiệu)
      title: "5 · Measures for the knowledge base",
      lead: "Planned for the knowledge base’s test; neither is computed on this page.",
      entries: [
        {
          id: "recall-at-10",
          term: "recall@10",
          plain:
            "The share of a question’s correct sources that appear in the first 10 results, averaged over the test questions. 1 means every correct source is in the first 10.",
          formula: ["recall@10 = (correct sources in the first 10) ÷ (all correct sources)"],
        },
        {
          id: "ndcg-at-10",
          term: "nDCG@10",
          plain:
            "Normalized discounted cumulative gain: how high the correct sources rank within the first 10 results, averaged over the test questions. 1 means the best possible order.",
          formula: ["DCG@10 = Σ_{i=1..10} rel_i ÷ log2(i + 1)", "nDCG@10 = DCG@10 ÷ IDCG@10"],
          where: [
            "**i**: rank in the list, from 1 to 10; a correct source counts less the lower it ranks.",
            "**rel_i**: relevance of the source at rank i, for example 1 if it is correct and 0 if not.",
            "**IDCG@10**: the DCG@10 of the best possible order, so the result always lies between 0 and 1.",
          ],
        },
      ],
    },
  ];
  return (
    <Section
      id="terms"
      n={ragNumber("terms")}
      short={ragShort("terms")}
      title="Terms used on this page"
      purpose="Each term in plain words, in the order the page uses them; the formulas sit in the Method part of each block, except the two measures of group 5, which no block computes."
    >
      <TermGroups intro="Every term means exactly this everywhere on the page." groups={groups} />
    </Section>
  );
}
