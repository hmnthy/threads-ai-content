// Chữ và hàm phụ của trang /rag-pipeline bản đầu (Thy chốt 2026-11-12: 3 khối + khối Loading và bản đồ pipeline thêm sau, chỉ component có sẵn — phạm vi ở
// `docs/design/ui-contract-audit.md`, mục "`/rag-pipeline` — trang bản đầu thu hẹp"). Chữ hiển thị là bản nháp,
// copy-reviewer đọc rồi Thy duyệt. File thường (không "use client") để server component import được.
import { PENDING_CONTEXT, PENDING_TRANSFORMED, RERANK_KEEP_MIN_SCORE } from "./ragDemo/demoFile.ts";
import type { DemoFile, Question, Way } from "./ragDemo/demoFile.ts";
import type { Outcome } from "./ragDemo/answer.ts";
import { BM25_SLIDERS } from "./ragDemo/bm25.ts";
import { cosineOf, NEAR_DUPLICATE_DEFAULT } from "./ragDemo/filters.ts";
import type { MetadataSelection, ThreadPart } from "./ragDemo/filters.ts";
import { LAMBDA_DEFAULT } from "./ragDemo/mmr.ts";
import { arrows, TOP_K_DEFAULT, TOP_K_RANGE } from "./ragDemo/pipeline.ts";
import type { PipelineConfig, PipelineResult, ReorderStep, StepCode } from "./ragDemo/pipeline.ts";
import { TOP_N_DEFAULT, TOP_N_RANGE } from "./ragDemo/rerank.ts";
import type { Rerank } from "./ragDemo/rerank.ts";
import { DEFAULT_RETRIEVAL } from "./ragDemo/retrieve.ts";
import type { Fusion, Retriever, RetrievalStatus, Transform } from "./ragDemo/retrieve.ts";

// Một nguồn cho dải mục lục đầu trang và nhãn trên tiêu đề mỗi khối (như `topicSections.ts`)
// Thy 2026-11-12 (phương án A): thêm khối Loading đứng đầu — bước đầu của pipeline trong repo mẫu (Loader)
// Thy 2026-11-12: thêm bản đồ pipeline đứng đầu — đối chiếu từng bước với chuẩn repo mẫu của thầy Thy
// PR 2a (Thy chốt 2026-11-25): thêm bảng thuật ngữ đứng cuối, như khối 06 của /topics
// PR 2b (thẻ Thy duyệt 2026-11-26): khối Chunking riêng ngay sau Loading — bước 2 của repo mẫu. Chữ trên trang gọi số
// khối qua `ragNumber`, không viết tay, để chèn khối không làm lệch lời dẫn
export const RAG_SECTIONS = [
  ["pipeline", "01", "Pipeline map"],
  ["loading", "02", "Loading"],
  ["chunking", "03", "Chunking"],
  ["embedding", "04", "Embedding"],
  ["question", "05", "Question"],
  // RAG PR 3a (Thy chọn 2026-11-27): khối riêng cho bước 7 của repo mẫu, giữa câu hỏi và kết quả
  ["transform", "06", "Pre-retrieval"],
  // RAG PR 4a commit 2 (Thy chọn 2026-12-09, tách theo bước): khối 07 dừng ở bước tìm, khối 08 giữ các bước sau đó và
  // danh sách cuối. Mã "passages" giữ nguyên (neo #passages đã có ngoài trang)
  ["passages", "07", "Retrieval"],
  ["post", "08", "Post-retrieval"],
  // RAG PR 4b commit 3 (bản phác Thy duyệt 2026-12-12): khối A/B sau Post-retrieval — so 2 bộ lựa chọn trên cùng câu hỏi
  ["compare", "09", "Compare A/B"],
  ["about", "10", "About this demo"],
  ["terms", "11", "Terms"],
] as const;

// Bản đồ pipeline: các bước theo đúng số + tên của repo mẫu (README vietnh1009/RAG-pipeline-visualizer, đọc
// 2026-11-12 — repo không có bước 5–6), trạng thái của từng bước trên trang bản đầu (bảng đối chiếu ở
// `docs/design/ui-contract-audit.md`, mục "`/rag-pipeline` — trang bản đầu thu hẹp")
export type StepStatus = "on-page" | "fixed" | "later" | "left-out";
export const STEP_STATUS_SHOWN: Record<StepStatus, { mark: string; name: string; rule: string }> = {
  // 3 reviewer 2026-11-12: "on-page" chỉ cho bước có thiết lập làm đổi bảng xếp hạng (khoá trong `Settings`)
  "on-page": { mark: "●", name: "On this page", rule: "change this step’s setting and the ranking updates." },
  fixed: {
    mark: "◐",
    name: "Fixed choice",
    rule: "the step runs with one fixed choice, in advance or in your browser; the linked block shows or explains it, with no setting to change.",
  },
  later: { mark: "○", name: "Later version", rule: "not on the page yet; the step’s text says what is already prepared." },
  "left-out": { mark: "×", name: "Left out on purpose", rule: "this demo stops before any answer is written." },
};

export type PipelineStep = {
  number: number;
  name: string;
  stage: "indexing" | "generation";
  optional: boolean;
  status: StepStatus;
  block: (typeof RAG_SECTIONS)[number][0] | null; // khối của trang chứa bước này
  what: string;
};

export const PIPELINE_STEPS: readonly PipelineStep[] = [
  {
    number: 1,
    name: "Loader",
    stage: "indexing",
    optional: false,
    status: "fixed",
    block: "loading",
    what: "Turns the source into documents. Here the source is the channel’s Threads posts, and one document is one content unit.",
  },
  {
    number: 2,
    name: "Chunking",
    stage: "indexing",
    optional: false,
    status: "on-page",
    block: "chunking",
    // RAG PR 3a: bỏ câu trạng thái dense ("not computed yet") — chi tiết ở khối 03, theo file đang đọc
    what: "Cuts each content unit into passages, with 7 methods to choose from, and can add a context sentence (a short note on where the passage sits in its content unit) to every passage that is not the whole content unit, before it is indexed.",
  },
  {
    number: 3,
    name: "Embedding",
    stage: "indexing",
    optional: false,
    status: "fixed",
    block: "embedding",
    // copy-reviewer 2026-11-12: "BM25 needs no vectors" dễ bị bắt bẻ — BM25 vẫn là một vector thưa (đếm từ)
    // PR 2b: khối Embedding riêng; BM25 dựng lại cả khi bật / tắt câu ngữ cảnh (copy-reviewer PR 2b vòng 1)
    what: "Dense: OpenAI text-embedding-3-small vectors, made before publishing; the page shows how similar the content units and passages are to each other. Sparse: BM25 represents a passage by its word counts instead of a learned vector; those counts are rebuilt in your browser for the chunking and context-sentence setting you pick.",
  },
  {
    number: 4,
    name: "Vector DB",
    stage: "indexing",
    optional: false,
    status: "fixed",
    block: "about",
    what: "Replaced by precomputed scores, so there is no vector database: the similarity between every question and every passage is computed in advance and shipped in one file, and the BM25 index lives in your browser. For a small, frozen set of content units and fixed questions, that is enough (a design choice).",
  },
  {
    number: 7,
    name: "Pre-retrieval",
    stage: "generation",
    optional: true,
    // RAG PR 3a commit 3: khối riêng 06, chọn được trên trang (thiết lập `transform` làm đổi bảng xếp hạng)
    status: "on-page",
    block: "transform",
    // NIT PR 3a commit 3: "Rewrites the question … no rewrite" tự mâu thuẫn; dấu phẩy Oxford cho danh sách ≥ 3 vế
    what: "Chooses what is searched: the question as it is, or texts Claude Haiku wrote from it in advance, with 6 options: rewrite, expand, HyDE, multi-query, decompose, and step-back. When an option gives several queries, each is searched and the lists are merged by rank.",
  },
  {
    number: 8,
    name: "Retrieval",
    stage: "generation",
    optional: false,
    status: "on-page",
    block: "passages",
    // RAG PR 3b commit 3: từ khớp của BM25 được tô trong danh sách kết quả (ADR-0037 D4). RAG PR 4a commit 1: lọc
    // metadata (chạy trước bước tìm, Thy chọn đặt trong khối này 2026-12-09) + trộn weighted / DBSF
    what: "Finds candidate passages with BM25, dense similarity or both fused (by rank with RRF, or by score with weighted fusion or DBSF), after an optional filter on topic, month and part of the thread, and marks the words BM25 matched in each ranked passage.",
  },
  {
    number: 9,
    name: "Post-retrieval",
    stage: "generation",
    optional: true,
    status: "on-page",
    // RAG PR 4a commit 2: khối riêng 08 — thanh kéo N / K, hạng trước rerank + mũi tên đổi hạng. Commit 3: lọc Haiku,
    // lọc gần trùng, MMR (Thy chọn 2026-12-10: cùng khối 08). Commit 4 (Thy chọn 2026-12-10): tách 2 câu, "nearly copy"
    // → "nearly duplicate"
    block: "post",
    what: "Can rerank the top N passages with a cross-encoder or Claude Haiku, then drop passages Claude Haiku scored below 2 (not even a partial answer) or that nearly duplicate a passage kept above them. Can then reorder the list so the top passages differ more (MMR); each passage that reranking or MMR moves shows how far it moved, and the final list is cut to the top K.",
  },
  {
    number: 10,
    name: "Prompt",
    stage: "generation",
    optional: false,
    status: "left-out",
    block: null,
    what: "No prompt is built: this demo is meant to show retrieval, and a written answer would hide what retrieval did.",
  },
  {
    number: 11,
    name: "Generation",
    stage: "generation",
    optional: false,
    status: "left-out",
    block: null,
    what: "No answer is written by a model. The page stops at the ranked source passages, which is what an answer would be built from.",
  },
];

// Câu trả lời của bản đồ pipeline: đếm theo trạng thái, bỏ trạng thái 0 bước (RAG PR 3a: bước 7 lên trang → không còn
// bước "later"; câu cũ viết cứng mọi trạng thái sẽ ra "0 is planned…"), động từ theo số (code-reviewer 2026-11-12)
export function pipelineAnswer(steps: readonly { status: StepStatus }[]): string {
  const n = (status: StepStatus) => steps.filter((step) => step.status === status).length;
  const is = (k: number) => (k === 1 ? "is" : "are");
  const clauses = [
    n("on-page") > 0 ? `${n("on-page")} can be changed on this page` : null,
    n("fixed") > 0
      ? `${n("fixed")} ${n("fixed") === 1 ? "runs" : "run"} with a fixed choice and ${is(n("fixed"))} shown or explained`
      : null,
    n("later") > 0 ? `${n("later")} ${is(n("later"))} planned for a later version` : null,
    n("left-out") > 0 ? `${n("left-out")} ${is(n("left-out"))} left out on purpose` : null,
  ].filter((clause): clause is string => clause !== null);
  const list =
    clauses.length <= 1 ? clauses.join("") : `${clauses.slice(0, -1).join(", ")} and ${clauses[clauses.length - 1]}`;
  return `Of the ${steps.length} steps, ${list}: this demo ranks source passages and writes no answer.`;
}

export function ragNumber(id: (typeof RAG_SECTIONS)[number][0]): string {
  return RAG_SECTIONS.find(([key]) => key === id)![1];
}

// Tứ phân vị kiểu `statistics.quantiles(n=4, method="inclusive")` của `src/analysis/stats.py` (một cách tính IQR
// cho cả sản phẩm): nội suy tuyến tính tại vị trí (n − 1) · p trên dãy đã sắp xếp
export function quartiles(values: readonly number[]): { q1: number; median: number; q3: number } {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p: number) => {
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  };
  return { q1: at(0.25), median: at(0.5), q3: at(0.75) };
}

// Độ dài theo ký tự người đọc thấy (điểm mã Unicode, như `len()` của Python) — `.length` của JS đếm đơn vị UTF-16
export function characterCount(text: string): number {
  return Array.from(text).length;
}

// Cỡ đoạn của một cách chia (khối Chunking, PR 2b — Thy chọn D3 2026-11-26: bảng 7 dòng, không histogram). Độ dài =
// `characterCount` của chữ đoạn (cùng đơn vị với bộ chia `src/rag_demo/chunking.py`, đếm điểm mã). `lengths` null khi
// cách chia không có đoạn nào: trang hiện "—", không in median của tập rỗng (luật dashboard). `withContext` = số đoạn có
// câu ngữ cảnh — đoạn trùng cả bài (bài ngắn hơn cửa sổ, thread 1 post) không có câu nào (`src/rag_demo/demo_file.py`)
export type ChunkStats = {
  count: number;
  withContext: number;
  lengths: { q1: number; median: number; q3: number; min: number; max: number } | null;
};

export function chunkStats(demo: DemoFile, way: Way): ChunkStats {
  const passages = demo.ways[way].map((chunk) => demo.passages[chunk.passage]);
  const lengths = passages.map((passage) => characterCount(passage.text));
  const withContext = passages.filter((passage) => passage.context !== null).length;
  if (lengths.length === 0) return { count: 0, withContext, lengths: null };
  return {
    count: lengths.length,
    withContext,
    lengths: { ...quartiles(lengths), min: Math.min(...lengths), max: Math.max(...lengths) },
  };
}

// Khối Embedding (PR 2b, Thy chọn D1 2026-11-26): heatmap cosine giữa các bài (cách "whole") + láng giềng gần của 1 đoạn.
// Cosine đọc từ file (`cosine[way]`, tam giác trên theo hàng, thứ tự mã chunk — `cosineOf`), không tính lại.
export type CosinePair = { value: number; a: number; b: number }; // a < b: mã chunk của cách chia
export type CosineSpread = { pairs: number; q1: number; median: number; q3: number; low: CosinePair; high: CosinePair };

// Phân bố cosine mọi cặp đoạn khác nhau của một cách chia; null khi < 2 đoạn (không có cặp nào). Hoà ở cặp thấp / cao
// nhất → cặp đứng trước theo thứ tự hàng (mã chunk nhỏ hơn) — một luật, để câu chữ không đổi giữa hai lần dựng trang
export function cosineSpread(demo: DemoFile, way: Way): CosineSpread | null {
  const n = demo.ways[way].length;
  const values = demo.cosine[way];
  if (n < 2 || values.length === 0) return null;
  let low: CosinePair | null = null;
  let high: CosinePair | null = null;
  let k = 0;
  for (let a = 0; a < n; a += 1) {
    for (let b = a + 1; b < n; b += 1) {
      const value = values[k];
      if (low === null || value < low.value) low = { value, a, b };
      if (high === null || value > high.value) high = { value, a, b };
      k += 1;
    }
  }
  return { pairs: values.length, ...quartiles(values), low: low!, high: high! };
}

// Mọi cặp đoạn khác nhau của một cách chia, cosine cao nhất trước; hoà → cặp đứng trước theo thứ tự hàng (a rồi b) —
// bảng "Show as table" của heatmap (Thy chọn 2026-11-27: lối vào bàn phím / trình đọc màn hình như /analytics)
export function cosinePairs(demo: DemoFile, way: Way): CosinePair[] {
  const n = demo.ways[way].length;
  const values = demo.cosine[way];
  const pairs: CosinePair[] = [];
  let k = 0;
  for (let a = 0; a < n; a += 1) {
    for (let b = a + 1; b < n; b += 1) {
      if (k < values.length) pairs.push({ value: values[k], a, b });
      k += 1;
    }
  }
  return pairs.sort((x, y) => y.value - x.value || x.a - y.a || x.b - y.b);
}

// Số láng giềng gần hiện cho một đoạn: lựa chọn thiết kế (Thy D1: "top-5"), không có bằng chứng tối ưu
export const NEIGHBOURS = 5;

// `count` đoạn có cosine cao nhất với đoạn `chunk` (không tính chính nó); cosine bằng nhau → đoạn đứng trước theo mã
// chunk (sắp xếp ổn định trên thứ tự mã)
export function nearestPassages(
  demo: DemoFile,
  way: Way,
  chunk: number,
  count: number,
): { chunk: number; cosine: number }[] {
  const n = demo.ways[way].length;
  const others: { chunk: number; cosine: number }[] = [];
  for (let other = 0; other < n; other += 1) {
    if (other !== chunk) others.push({ chunk: other, cosine: cosineOf(demo, way, chunk, other) });
  }
  return others.sort((x, y) => y.cosine - x.cosine || x.chunk - y.chunk).slice(0, count);
}

// Cosine hiện trên trang: 3 chữ số (file lưu 6 — Method nói rõ)
export function cosineText(value: number): string {
  return value.toFixed(3);
}

// Bộ tìm thật sự xếp danh sách: "hybrid rơi về BM25" (câu ngữ cảnh có hiệu lực, dense còn chờ — ADR-0041 Luật chung 8)
// chỉ còn BM25, nên tên điểm trên mỗi dòng phải là "BM25 score", không phải "RRF score"
export function rankedBy(retriever: Retriever, status: RetrievalStatus): Retriever {
  return retriever === "hybrid" && status === "bm25-only" ? "bm25" : retriever;
}

// Chữ của công tắc câu ngữ cảnh (UI-0039-chunking-options: tắt ở "không chia", kèm một câu vì sao) và của 2 trạng thái
// "in progress" ở khối kết quả (UI-0041-step-order cột E). Bản nháp: copy-reviewer đọc, Thy duyệt.
export const CONTEXT_SHOWN = {
  off: "Off: each passage is searched as it is.",
  whole:
    "Not available with No chunking: each passage is already a whole content unit, so there is nothing around it to describe.",
} as const;

// Phần còn chờ của file đang đọc (RAG PR 3a): định dạng 2 (bản trên Blob tới lần publish kế tiếp) còn 2 mục, định dạng
// 3 không mục nào. Chữ nói dense "chưa tính" chỉ hiện khi file thật sự còn mục đó — không viết cứng theo một bản file
export type Pending = { context: boolean; transformed: boolean };
export function pendingOf(demo: DemoFile): Pending {
  return {
    context: demo.provenance.pending.includes(PENDING_CONTEXT),
    transformed: demo.provenance.pending.includes(PENDING_TRANSFORMED),
  };
}

// MỌI chữ trang nói về câu ngữ cảnh ở MỘT chỗ (Thy chọn 2026-11-27 sau lỗi lặp lần 4 "hứa câu ngữ cảnh cho mọi đoạn" —
// đoạn trùng cả bài không có câu nào, ADR-0039 D2): test quét mọi câu của hàm này theo cấu trúc (phải nêu ngoại lệ),
// thay cho regex nới theo từng cách viết. Một cách nói chung "read … as one text" (copy-reviewer PR 3a, Thy chọn áp ở
// commit 3). `pending.context` = file định dạng 2: dense chưa có điểm kèm câu ngữ cảnh
export type ContextCopy = {
  switchOn: string; // câu dưới công tắc khi bật
  legend: string; // chú giải ¶ cạnh danh sách kết quả
  originalLabel: string; // nhãn trên chữ gốc của câu ngữ cảnh (chỉ hiện khi đoạn có câu)
  denseMethod: string | null; // câu thêm vào Method "Dense similarity" (khối kết quả)
  chunkingMethod: string; // câu cuối Method "Context sentence" (khối Chunking)
  chunkingPoint: (whole: number, total: number) => string; // ý "Context sentence: on." (khối Chunking)
  term: string; // mục thuật ngữ
};

export function contextCopy(pending: Pending): ContextCopy {
  const readers = pending.context ? "BM25 reads" : "BM25 and dense similarity both read";
  return {
    switchOn: pending.context
      ? "On: a passage that is not the whole content unit is read together with its context sentence, a note written in advance by Claude Haiku on where the passage sits in its content unit. For now only BM25 reads the two as one text: dense similarity for passages with their context sentence is not computed yet."
      : "On: a passage that is not the whole content unit is read together with its context sentence, a note written in advance by Claude Haiku on where the passage sits in its content unit. BM25 and dense similarity both read the two as one text.",
    legend:
      "shown above a passage when the context-sentence switch is on: retrieval reads the two as one text (the rerankers read the passage alone); a passage that is the whole content unit has none.",
    originalLabel: "Context sentence, original language (read with the passage as one text)",
    denseMethod: pending.context
      ? null
      : "With the context-sentence switch on, a passage that has one is turned into a vector together with it, as one text (the same text BM25 reads); a passage that is the whole content unit has none and keeps its own vector.",
    chunkingMethod: `A passage that is the whole content unit gets no context sentence. With the switch on, ${readers} the context sentence and the passage as one text.`,
    chunkingPoint: (whole, total) =>
      `on. ${readers} each passage that has one together with it; ${whole.toLocaleString("en-US")} of the ${total.toLocaleString("en-US")} passages ${whole === 1 ? "is a whole content unit and has" : "are a whole content unit and have"} none.`,
    term: `One or two sentences, written in advance by Claude Haiku, that say where a passage sits in its content unit (Anthropic’s Contextual Retrieval). With the switch on, ${readers} the sentence and the passage as one text. A passage that is already the whole content unit has none.`,
  };
}

// Câu "in progress" của khối kết quả theo NGUYÊN NHÂN (chỉ file định dạng 2): từ RAG PR 3a trang chọn được cả biến đổi
// câu hỏi, nên phần chờ có thể là dense của câu biến đổi chứ không chỉ của đoạn kèm câu ngữ cảnh
export function inProgressText(kind: "dense" | "hybrid", cause: { context: boolean; transformed: boolean }): string {
  const parts = [
    cause.transformed ? "rewritten questions" : null,
    cause.context ? "passages with their context sentence" : null,
  ].filter((part): part is string => part !== null);
  const what = `dense similarity for ${parts.join(" and for ")} is not computed yet`;
  const undo = [cause.transformed ? "choose No rewrite" : null, cause.context ? "turn the context sentence off" : null]
    .filter((part): part is string => part !== null)
    .join(" and ");
  return kind === "dense"
    ? `In progress: ${what}, so this setup has no ranking. To see one, ${undo}, or choose BM25.`
    : `In progress — showing BM25 only: ${what}, so Hybrid ranks by BM25 alone.`;
}

// Ghi chú dưới "The passages of one content unit" theo số đoạn THẬT của bài đang chọn (code-reviewer PR 2b vòng 1, lỗi
// chặn: bài #13 chỉ có 1 đoạn = cả bài ở mọi cách trừ "No chunking", câu gán câu ngữ cảnh cho từng đoạn sai). Chỉ
// đoạn trùng cả bài mới không có câu ngữ cảnh, nên `withSentence` = 0 nghĩa là bài giữ nguyên một đoạn
// PR 2b commit 3: "No chunking" không cắt gì → không viết "Cut with No chunking" (NIT copy-reviewer); câu "mọi đoạn
// có câu" ghi bằng số đếm, không bằng cụm "each passage with …" (luật `ADR0039-every-passage-context`); động từ theo số
export function unitPassagesNote(way: Way, contextOn: boolean, withSentence: number, total: number): string {
  const lead = way === "whole" ? "Kept whole with No chunking" : `Cut with ${WAYS_SHOWN[way].label}`;
  if (!contextOn) return `${lead}.`;
  if (withSentence === 0) {
    return `${lead}. This content unit stays one passage, the whole unit, so it has no context sentence.`;
  }
  if (withSentence === total) {
    return total === 1
      ? `${lead}; its one passage has a context sentence, shown above it.`
      : `${lead}; all ${total} passages have a context sentence, shown above them.`;
  }
  return `${lead}; ${withSentence} of ${total} passages ${withSentence === 1 ? "has" : "have"} a context sentence, shown above ${withSentence === 1 ? "it" : "them"}.`;
}

// Câu trả lời của khối Chunking (3 reviewer PR 2b: "No chunking cuts the 19 content units…" tự mâu thuẫn). `median`
// null khi cách chia không có đoạn nào
export function chunkingAnswer(way: Way, units: number, passages: number, median: number | null): string {
  const name = WAYS_SHOWN[way].label;
  if (median === null) return `${name} gives no passages.`;
  const length = `with a median length of ${Math.round(median).toLocaleString("en-US")} characters`;
  return way === "whole"
    ? `No chunking keeps the ${units} content units whole: ${passages.toLocaleString("en-US")} passages, ${length}.`
    : `${name} cuts the ${units} content units into ${passages.toLocaleString("en-US")} passages, ${length}.`;
}

// Ghi chú của Key number "Passages ranked" theo bộ tìm THẬT SỰ xếp danh sách (`rankedBy`): khi Hybrid rơi về BM25,
// câu "dense similarity ranks every passage" đứng cạnh số của BM25 là sai (3 reviewer PR 2b)
// RAG PR 3a (lỗi chặn vòng 1): với một cách biến đổi, BM25 tìm bằng các câu con, không bằng câu hỏi gốc
// RAG PR 3b: thêm trục câu tự gõ. Mọi câu nói BM25 khớp từ với CÁI GÌ lấy chữ từ `searchedText` — thêm một trục mà sót
// một câu viết cứng là lỗi reviewer đã bắt 2 lần ở PR 3a (luật máy `ADR0037-searched-text` trong invariants.toml)
export type Searched = "question" | "queries" | "typed";

export function searchedOf(typed: boolean, transform: Transform): Searched {
  if (typed) return "typed";
  return transform === "none" ? "question" : "queries";
}

export function searchedText(searched: Searched): string {
  if (searched === "typed") return "your question";
  if (searched === "queries") return `any of the queries searched (block ${ragNumber("transform")})`;
  return "the question";
}

// Câu dưới khối kết quả khi danh sách rỗng. `emptyAfter` = bước đầu tiên làm rỗng (Luật chung 6): RAG PR 4a — lọc
// metadata loại hết đoạn thì nói đúng bước đó (hợp đồng UI-0041-step-order: "no passages left after: …"), không đổ cho BM25
// `filtered` (review vòng 1, lỗi chặn): lọc còn giữ đoạn nhưng BM25 rỗng → chỉ các đoạn bộ lọc GIỮ không có từ chung;
// đoạn bị lọc vẫn có thể có (đo: Q2 + topic_37, không lọc BM25 xếp 53 đoạn)
export function emptyListSentence(
  searched: Searched,
  emptyAfter: StepCode | null = null,
  filtered: boolean = false,
): string {
  if (emptyAfter === "metadata") {
    return "No passages left after: metadata filter. No passage matches every field you set; add values or clear a field.";
  }
  // RAG PR 4a commit 3: lọc Haiku bỏ mọi đoạn (VD Q10 ở mọi cách chia — đúng mục đích câu không có đáp án). Lọc gần
  // trùng không làm rỗng được (đoạn đầu luôn được giữ)
  if (emptyAfter === "haiku-filter") {
    return `No passages left after: Haiku relevance filter. Claude Haiku scored every passage in the list below ${RERANK_KEEP_MIN_SCORE} for this question.`;
  }
  const which = filtered ? "No passage the metadata filter keeps" : "No passage";
  return `${which} shares a word with ${searchedText(searched)}, so BM25 returns nothing.`;
}

// Trọng số thật của 2 danh sách trong Hybrid (review vòng 1, lỗi chặn): weighted ở 2 đầu thanh kéo α bỏ hẳn một danh
// sách (α = 1 → BM25 nhân 0; α = 0 → dense nhân 0), nên câu "BM25 nâng…" / "dense tìm thấy…" phải theo trọng số
// `rerank`: review vòng 2 (lỗi chặn) — câu α = 0 "điểm 0, hoà nhau, ở cuối" chỉ đúng với điểm trộn; có rerank thì
// đoạn điểm trộn 0 vẫn lọt khối rerank và hiện điểm reranker, hạng riêng (đo: 410 / 980 ô cross-encoder)
export type FusionSetting = { fusion: Fusion; alpha: number; rerank?: Rerank };
export const RRF_SETTING: FusionSetting = { fusion: "rrf", alpha: DEFAULT_RETRIEVAL.alpha };
const reranked = (setting: FusionSetting): boolean => (setting.rerank ?? "none") !== "none";
export function fusionCounts(setting: FusionSetting): { bm25: boolean; dense: boolean } {
  if (setting.fusion !== "weighted") return { bm25: true, dense: true };
  return { bm25: setting.alpha < 100, dense: setting.alpha > 0 };
}

// `filtered` (RAG PR 4a): lọc metadata đang bỏ bớt đoạn → "every passage" chỉ còn đúng với đoạn bộ lọc giữ lại (audit
// PR 2a đã báo trước: câu này sẽ sai khi có bước lọc). Hybrid: BM25 "nâng" đoạn có từ chung — đúng cả với weighted / DBSF,
// nơi đoạn điểm 0 vẫn nhận phần BM25 nhỏ nhất (DBSF: khác 0), nên không viết "adds to"
export function rankedNote(
  ranker: Retriever,
  searched: Searched = "question",
  filtered: boolean = false,
  setting: FusionSetting = RRF_SETTING,
): string {
  const what = searchedText(searched);
  const kept = filtered ? " the metadata filter keeps" : "";
  if (ranker === "bm25") {
    return filtered
      ? `BM25 ranks only passages the metadata filter keeps, and leaves out those that share no word with ${what}.`
      : `BM25 leaves out passages that share no word with ${what}.`;
  }
  if (ranker === "dense") return `Dense similarity ranks every passage${kept}.`;
  const counts = fusionCounts(setting);
  if (!counts.bm25) return `Hybrid ranks every passage${kept}: with α = 1, only the dense scores count, so BM25 changes nothing.`;
  if (!counts.dense) {
    const after = reranked(setting) ? ", before reranking" : "";
    return `Hybrid ranks every passage${kept}: with α = 0, only the BM25 scores count, so passages that share no word with ${what} tie at the bottom${after}.`;
  }
  return `Hybrid ranks every passage${kept}: the dense list holds them all, and BM25 lifts those that share a word with ${what}.`;
}

// Method "Embedding" của khối 04 theo file đang đọc. Code-reviewer PR 3a commit 2 (lỗi chặn, lần 3 của cùng lỗi):
// không hứa câu ngữ cảnh cho mọi đoạn — đoạn trùng cả bài không có câu nào (ADR-0039 D2). Copy-reviewer vòng 2:
// "joined to that sentence" lơ lửng, ngoặc thiếu expand / step-back
export function embeddingMethodText(model: string, pending: Pending): string {
  const extra = [
    pending.context ? null : "for each passage that has a context sentence, read with it as one text",
    pending.transformed ? null : "for each text Claude Haiku wrote from a question (rewrites, expansions, other phrasings, sub-questions, broader questions, HyDE posts)",
  ].filter((part): part is string => part !== null);
  const same = extra.length === 0 ? "" : ` The same was done ${extra.join(", and ")}.`;
  return `Every passage of every chunking method, and every question, was sent once to OpenAI ${model} through its API before the demo was published.${same} The vectors themselves are not in the demo file; only the cosines computed from them are.`;
}

export function ragShort(id: (typeof RAG_SECTIONS)[number][0]): string {
  return RAG_SECTIONS.find(([key]) => key === id)![2];
}

// Hiện tượng mỗi câu hỏi phô ra — bảng D10 của ADR-0037 (Thy duyệt 2026-11-05), dịch sang tiếng Anh. Mỗi mục là
// cụm danh từ đứng sau "Q{n} tests …" (copy-reviewer 2026-11-25: "tests one difficulty: …" sai ngữ pháp ở Q1, Q7,
// và Q3, Q7 có 2 khó khăn)
export const QUESTION_TESTS: Record<number, string> = {
  1: "a question typed without Vietnamese diacritics",
  2: "an answer that uses other words, partly in another language",
  3: "one question with several parts, whose answer needs 2 content units",
  // ADR-0040: bài bị xoá trên Threads sau mốc đóng băng là bài ĐĂNG TRƯỚC (18117744790996401, 2026-10-12); bài còn
  // lại đăng 2026-10-26 → còn 1 bài đáp án (Thy chốt ý 2026-11-25; 2 reviewer vòng 1: "the second copy" nói ngược)
  4: "near-duplicate posts, but the earlier of the two was deleted from Threads after the freeze, so only one answering content unit remains",
  5: "an answer that sits in a follow-up post of the thread",
  6: "a question asked in French about a post written in Vietnamese",
  7: "a vague question whose answer needs 2 content units",
  8: "a keyword trap: another post also talks about prices",
  9: "numbers and product names",
  10: "a question that no content unit answers",
};

// 7 cách chia (ADR-0039 D1): nhãn nút + một câu giải thích
export const WAYS_SHOWN: Record<Way, { label: string; sentence: string }> = {
  whole: { label: "No chunking", sentence: "Each content unit is one passage, however long." },
  post: { label: "One per post", sentence: "Each post of a thread is one passage." },
  fixed_300: {
    label: "Fixed 300",
    sentence: "Windows of 300 characters that overlap by 40, cut at a space.",
  },
  fixed_500: {
    label: "Fixed 500",
    sentence: "Windows of 500 characters that overlap by 60, cut at a space.",
  },
  fixed_800: {
    label: "Fixed 800",
    sentence: "Windows of 800 characters that overlap by 100, cut at a space.",
  },
  recursive_500: {
    label: "Recursive 500",
    sentence: "Split by paragraph, then by sentence, and merged back up to 500 characters.",
  },
  // ADR-0039 D1: ngưỡng 1/4 thấp nhất + trần 800 là lựa chọn thiết kế (reviewer 2026-11-12: hằng số thiếu nhãn)
  semantic: {
    label: "Semantic",
    sentence:
      "Cut between two sentences when their meanings are among the least similar quarter of all neighbouring pairs, at most 800 characters (both limits are design choices).",
  },
};

// 7 lựa chọn biến đổi câu hỏi (ADR-0037 D7; khối 06 Pre-retrieval, RAG PR 3a): nhãn nút + một câu, theo đúng
// `subQueries` của engine (Luật chung 4) và prompt `TRANSFORM_SYSTEM` (`src/rag_demo/llm_jobs.py`). Bản nháp: copy-reviewer
// đọc, Thy duyệt
export const TRANSFORMS_SHOWN: Record<Transform, { label: string; sentence: string }> = {
  none: { label: "No rewrite", sentence: "The question is searched as it is." },
  // 4 reviewer RAG PR 3a vòng 1: "clearer" là mục tiêu của prompt, không bảo đảm (Q1 bị đổi nghĩa); bản expand thật
  // là danh sách từ, có cả tiếng Pháp / Anh, không phải "a longer version" của câu (0 / 10 giữ câu gốc, ADR-0041)
  rewrite: {
    label: "Rewrite",
    sentence: "A rewrite of the question by Claude Haiku, meant to be clearer and self-contained, is searched instead of the question.",
  },
  expand: {
    label: "Expand",
    sentence:
      "The question is searched, and so is a list of related terms and synonyms Claude Haiku wrote for it, some in French or English; the two lists are merged.",
  },
  hyde: {
    label: "HyDE",
    sentence:
      "Claude Haiku writes a short made-up post that would answer the question (Hypothetical Document Embeddings), and that post is searched instead. It can be wrong; it is only used to search.",
  },
  multi_query: {
    label: "Multi-query",
    sentence: "Three other phrasings are searched and their lists are merged; the question itself is not added.",
  },
  decompose: {
    label: "Decompose",
    sentence: "The question is split into one to three sub-questions; each is searched and the lists are merged.",
  },
  step_back: {
    label: "Step-back",
    sentence:
      "The question is searched, and so is a broader question about its general topic; the two lists are merged.",
  },
};

// Câu con người xem thấy, đúng thứ tự engine tìm (`subQueries`, Luật chung 4): chữ gốc + bản tiếng Anh (luật song
// ngữ) + nguồn (câu hỏi gốc hay Haiku viết). Multi-query / decompose: mỗi câu con một dòng
export type SubQueryRow = { text: string; english: string; written: "question" | "haiku" };
export function subQueryRows(question: Question, transform: Transform): SubQueryRow[] {
  const t = question.transforms;
  const original: SubQueryRow = { text: question.text, english: question.english, written: "question" };
  const haiku = (text: string, english: string): SubQueryRow => ({ text, english, written: "haiku" });
  switch (transform) {
    case "none":
      return [original];
    case "rewrite":
      return [haiku(t.rewrite, t.rewrite_en)];
    case "hyde":
      return [haiku(t.hyde, t.hyde_en)];
    case "expand":
      return [original, haiku(t.expand, t.expand_en)];
    case "step_back":
      return [original, haiku(t.step_back, t.step_back_en)];
    case "multi_query":
      return t.multi_query.map((text, i) => haiku(text, t.multi_query_en[i] ?? ""));
    case "decompose":
      return t.decompose.map((text, i) => haiku(text, t.decompose_en[i] ?? ""));
  }
}

// Lựa chọn có bước gộp câu con (RRF, Luật chung 4) — cùng tập với `MERGED` của engine (`retrieve.ts`)
export function transformMerges(transform: Transform): boolean {
  return transform === "expand" || transform === "step_back" || transform === "multi_query" || transform === "decompose";
}

// Câu trả lời của khối Pre-retrieval theo số câu con thật của câu hỏi đang chọn (không viết cứng "three")
export function transformAnswer(question: number, transform: Transform, queries: number, written: number): string {
  if (transform === "none") return `Q${question} is searched as it is: one query, the original question.`;
  if (!transformMerges(transform)) return `Q${question} is replaced by one query that Claude Haiku wrote.`;
  const lead = `Q${question} is searched as ${queries} ${queries === 1 ? "query" : "queries"}`;
  // NIT PR 3a commit 3: 1 câu con (decompose) từng ra "all written … their lists" — số ít, vẫn qua bước gộp (Luật chung 4)
  if (queries === 1) return `${lead}, written by Claude Haiku; its one list still goes through the merge by rank.`;
  return written === queries
    ? `${lead}, all written by Claude Haiku; their lists are merged by rank.`
    : `${lead}: the original question and ${written === 1 ? "one" : written} that Claude Haiku wrote; their lists are merged by rank.`;
}

export const RETRIEVERS_SHOWN: Record<Retriever, string> = {
  bm25: "BM25 (keywords)",
  dense: "Dense (meaning)",
  hybrid: "Hybrid (both, fused)",
};

// ---- Trộn BM25 + dense (RAG PR 4a commit 1; ADR-0041 bảng từng bước, hàng "Trộn RRF / weighted / DBSF") ----
// Chỉ hiện khi Hybrid (một bộ tìm thì bỏ qua bước trộn). Nhãn nút nói trộn theo hạng hay theo điểm — khác biệt chính
export const FUSIONS_SHOWN: Record<Fusion, string> = {
  rrf: "RRF (by rank)",
  weighted: "Weighted (by score)",
  dbsf: "DBSF (by score)",
};

// Thanh kéo α (ADR-0041 Luật chung 5 + hợp đồng UI-0041-step-order: 0–1 bước 0,05, mặc định 0,5 — lựa chọn thiết kế:
// trọng số bằng nhau). Giá trị = vị trí nguyên / 100 như k1 / b
export const ALPHA_SLIDER = { min: 0, max: 100, step: 5, start: DEFAULT_RETRIEVAL.alpha } as const;
export const ALPHA_LABEL = "α: weight of the dense list (BM25 gets 1 − α)";

export function fusionNote(fusion: Fusion): string {
  if (fusion === "rrf") {
    return "Default: RRF, which uses only each passage’s rank in the two lists. Weighted and DBSF rescale the two lists’ scores instead, then add them.";
  }
  if (fusion === "weighted") {
    return `Each list’s scores are rescaled to 0–1, then added with weights α and 1 − α. The default α = ${sliderNumber(ALPHA_SLIDER.start)} weighs both lists equally (a design choice).`;
  }
  return "Each list’s scores are rescaled by their own mean and spread, then added with equal weight.";
}

// Số đo 2026-12-09 (script `data/rag_demo/measure/fusion_grid.mjs` ở thư mục chính, file demo định dạng 3 sha256
// 2b7c46f4e064): Hybrid, không biến đổi, câu ngữ cảnh tắt, chưa rerank, không lọc, k1 1,2 / b 0,75, α 0,5; 10 câu × 7
// cách chia = 70 ô, 63 ô có đáp án (câu 10 không có). So với RRF, hạng đáp án (giữa khoảng hạng) đổi ở 16 / 63 ô với
// weighted, 16 / 63 với DBSF, xa nhất 5 bậc cả hai; thứ tự 5 đoạn đầu đổi ở 53 / 70 (weighted) và 56 / 70 (DBSF)
export const FUSION_LIMITS = [
  "The fusion methods were compared on Dec 9, 2026 with every other setting at its default (no rewrite, context sentence off, no reranking, no filter, α = 0.5), over the 10 questions and 7 chunking methods (70 cases).",
  "Against RRF, the correct answer moved in 16 of the 63 cases that have one, with weighted fusion and with DBSF alike, by at most 5 ranks; the order of the first 5 passages changed in 53 (weighted) and 56 (DBSF) of the 70 cases.",
] as const;

// ---- Lọc metadata (RAG PR 4a commit 1; ADR-0041 bảng từng bước, hàng "Lọc metadata"; hợp đồng UI-0041-metadata-filter) ----
// Thy chọn 2026-12-09: lựa chọn đầu tiên của khối 07, trước bộ chọn Retrieval (đúng thứ tự chạy: lọc → tìm)

// Khoá nút của topic: `topic.id`, "Unclustered" (id null) dùng khoá riêng vì nút cần khoá chuỗi
export const UNCLUSTERED_KEY = "unclustered";

export type MetadataOption = { key: string; label: string };

// Tháng "YYYY-MM" → "Oct 2026" (một kiểu cho mọi khối của trang)
export function monthText(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1, 1)).toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

// Nút topic: tên tiếng Anh + số content unit (N1: số đi kèm nghĩa — câu ghi chú định nghĩa số trong ngoặc); nhiều bài
// trước, cùng số theo tên; "Unclustered" luôn cuối (không phải một chủ đề)
export function topicOptions(demo: DemoFile): MetadataOption[] {
  const counts = new Map<string, { label: string; n: number }>();
  for (const unit of demo.units) {
    const key = unit.topic.id ?? UNCLUSTERED_KEY;
    const entry = counts.get(key) ?? { label: unit.topic.id === null ? "Unclustered" : unit.topic.label_en, n: 0 };
    entry.n += 1;
    counts.set(key, entry);
  }
  return [...counts.entries()]
    .sort(([ka, a], [kb, b]) => {
      if ((ka === UNCLUSTERED_KEY) !== (kb === UNCLUSTERED_KEY)) return ka === UNCLUSTERED_KEY ? 1 : -1;
      return b.n - a.n || a.label.localeCompare(b.label, "en");
    })
    .map(([key, { label, n }]) => ({ key, label: `${label} (${n})` }));
}

// Nút tháng: theo thời gian, kèm số content unit
export function monthOptions(demo: DemoFile): MetadataOption[] {
  const months = [...new Set(demo.units.map((unit) => unit.month))].sort();
  return months.map((month) => ({
    key: month,
    label: `${monthText(month)} (${demo.units.filter((unit) => unit.month === month).length})`,
  }));
}

export const PARTS_SHOWN: Record<ThreadPart, string> = {
  opening: "Opening post",
  continuation: "Follow-up posts",
};

export const METADATA_FIELDS = {
  topics: "Topic",
  months: "Month of the opening post (Paris time)",
  parts: "Part of the thread",
} as const;

// Khoá nút topic → giá trị của engine (null = Unclustered) và ngược lại
export function topicKeyOf(id: string | null): string {
  return id ?? UNCLUSTERED_KEY;
}
export function topicIdOf(key: string): string | null {
  return key === UNCLUSTERED_KEY ? null : key;
}

export function metadataActive(selection: MetadataSelection): boolean {
  return selection.topics.length + selection.months.length + selection.parts.length > 0;
}

// Ghi chú dưới bộ lọc (mỗi mục ≤ 2 câu, gạch đầu dòng): luật OR / AND; nghĩa số trong ngoặc + mốc ảnh chụp topic (hợp
// đồng: "ghi mốc của ảnh chụp topic"); số đoạn vắt qua 2 phần ở cách chia đang chọn (hợp đồng: "ghi số chunk vắt qua 2
// phần") — `straddleSentence`
export const METADATA_RULES =
  "Nothing selected means no filter. Within a field, any selected value matches; across fields, a passage must match every field you set.";

export function metadataSource(clusterRunAt: string | null): string {
  const snapshot =
    clusterRunAt === null
      ? "Topics are those recorded when the demo file was built."
      : `Topics are those of the topic run of ${dateOnly(clusterRunAt)}, recorded when the demo file was built.`;
  return `The number in brackets counts content units. ${snapshot}`;
}

function dateOnly(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Europe/Paris" });
}

// Nói thật (hợp đồng): tập bài chỉ có vài tháng — số tháng + số bài mỗi tháng đọc từ file, không viết cứng
export function monthsSentence(demo: DemoFile): string {
  const months = monthOptions(demo);
  const words = ["no", "one", "two", "three", "four", "five", "six"];
  const n = months.length;
  const labels = months.map((option) => option.label);
  const spread = labels.length <= 2 ? labels.join(" and ") : `${labels.slice(0, -1).join(", ")}, and ${labels.at(-1)}`;
  return `The ${demo.units.length} content units were posted in only ${words[n] ?? String(n)} ${n === 1 ? "month" : "months"}: ${spread}.`;
}

export function straddleSentence(straddling: number, total: number, way: Way): string {
  if (straddling === 0) return `No passage of ${WAYS_SHOWN[way].label} spans two parts of a thread.`;
  const which = straddling === 1 ? "1 passage" : `${straddling.toLocaleString("en-US")} passages`;
  return `${which} of the ${total.toLocaleString("en-US")} in ${WAYS_SHOWN[way].label} ${straddling === 1 ? "spans" : "span"} the opening post and a follow-up post, so ${straddling === 1 ? "it matches" : "they match"} both parts.`;
}

// Số đoạn bộ lọc giữ (bước lọc hiện số đoạn bị bỏ — hợp đồng UI-0037-rag-pipeline-page)
export function metadataKeptSentence(kept: number, total: number): string {
  const removed = total - kept;
  return `The filter keeps ${kept.toLocaleString("en-US")} of the ${total.toLocaleString("en-US")} passages and removes ${removed.toLocaleString("en-US")}.`;
}

// Thanh kéo k1 / b của BM25 (RAG PR 3b, ADR-0038 D2, hợp đồng `UI-0038-bm25-controls`: mỗi thanh có nghĩa bằng lời
// thường + mặc định + nguồn, một câu nói tác động). Số hiện = vị trí nguyên / 100: phép chia làm tròn đúng nên chuỗi
// ngắn nhất của JS ra đúng số thập phân ("1.2", "0.75", "0.05"), không cần toFixed
export function sliderNumber(hundredths: number): string {
  return String(hundredths / 100);
}

// Bộ tìm có BM25 tham gia → mới hiện 2 thanh kéo (Dense không dùng k1 / b)
export function usesBm25(retriever: Retriever): boolean {
  return retriever !== "dense";
}

// Nhãn cùng chiều với thanh kéo (review vòng 1: "how fast … stop" đọc ngược — k1 lớn = lặp lại cộng điểm LÂU hơn;
// b không chỉ phạt đoạn dài mà còn nâng đoạn ngắn hơn trung bình)
export const BM25_SLIDER_LABELS = {
  k1: "k1: how long repeats of a word keep adding score",
  b: "b: how much passage length counts",
} as const;

// Ý nghĩa 2 tham số cho Method (một mục riêng, không dồn vào đoạn BM25 — luật ≤ 3 câu mỗi đoạn)
export const BM25_PARAMS_METHOD =
  "k1 sets how long extra repeats of a word keep adding score: the higher it is, the longer they count; at 0 a word counts once however often it appears, and b then has no effect. b sets how much passage length counts: passages longer than average lose score and shorter ones gain; at 0 length is ignored, at 1 the adjustment follows the passage’s length relative to the average in full.";

// Dòng chú thích công thức BM25: giá trị đang dùng; câu "as set with the sliders above" chỉ đúng khi thanh kéo đang hiện
// (review vòng 1: chọn Dense thì thanh kéo ẩn nhưng Method vẫn ghi "as set above")
export function bm25ParamsLine(k1: number, b: number, retriever: Retriever): string {
  const where = usesBm25(retriever)
    ? "as set with the sliders above"
    : "kept from the sliders, which appear with BM25 or Hybrid";
  const defaults = `${sliderNumber(BM25_SLIDERS.k1.start)} and ${sliderNumber(BM25_SLIDERS.b.start)}`;
  return `k_1 = ${sliderNumber(k1)}, b = ${sliderNumber(b)} (${where}; Lucene’s defaults are ${defaults}; Lucene’s form, without the (k_1 + 1) factor, which does not change the order)`;
}

// Số đo 2026-12-01 (script `data/rag_demo/measure/k1b_grid.mjs`, file demo định dạng 3 sha256 2b7c46f4e064): mọi vị trí
// của 2 thanh kéo (61 × 21) × 10 câu hỏi, BM25 thuần, không biến đổi câu hỏi, câu ngữ cảnh tắt, so với 1,2 / 0,75, từng
// cách chia. Hạng đáp án đúng (giữa khoảng hạng) đổi ở 4,0 % (recursive 500) tới 12,5 % (semantic) số ô có đáp án
// (11.529 ô mỗi cách, câu 10 không có đáp án), xa nhất 12 bậc (Q7, semantic, k1 1,9 / b 1: hạng 16 → 4); thứ tự top 5
// đổi ở 40,7 % (fixed 500) tới 81,5 % (semantic) số ô (12.810). Khác số ADR-0038 (đo trên đoạn đại diện trước khi có
// cách chia thật — ADR đã ghi rủi ro này): đổi k1 1,2 → 1,5 giữ thứ tự top 5 ở 3–8 / 10 câu tuỳ cách chia, không phải 8–9.
export const BM25_SLIDER_NOTE =
  "Defaults: k1 = 1.2 and b = 0.75, the defaults of the Lucene search library. Moving them often reorders the top 5 but seldom moves the correct answer; the limits below give the measured shares.";

// Review vòng 1 (lỗi chặn): mẫu số của hạng đáp án là 9 câu có đáp án (câu 10 không có), không phải 10 câu; tách điều
// kiện đo và kết quả thành 2 dòng Limits (một câu một ý)
export const BM25_SLIDER_LIMITS = [
  "The k1 and b sliders were measured on Dec 1, 2026 against the defaults, over all 1,281 slider positions (61 × 21; the ranges and the 0.05 step are a design choice), with BM25 alone, no rewrite and the context sentence off.",
  "For the 9 questions that have a correct answer, its rank changed in 4% to 13% of the 11,529 question–position cases, depending on the chunking method, by at most 12 ranks; for all 10 questions, the order of the first 5 passages changed in 41% to 82% of cases.",
] as const;

export const RERANKS_SHOWN: Record<Rerank, string> = {
  none: "No reranking",
  cross_encoder: "Cross-encoder",
  haiku: "Claude Haiku",
};

// Tên loại điểm của một dòng: bước chấm gần nhất của dòng đó (dòng "not reranked" giữ điểm bước trước)
// `mergedQueries`: số câu con khi cách biến đổi qua bước gộp (Luật chung 4), null khi không gộp. RAG PR 3a (4 reviewer
// vòng 1, lỗi chặn): với BM25 / Dense + expand / step-back / multi-query / decompose, điểm của dòng là tổng RRF của
// các câu con (≤ n ÷ 61), không phải điểm BM25 hay cosine — Thy chọn 2026-11-28 nhãn nêu bộ tìm + số câu
export function scoreName(
  retriever: Retriever,
  rerank: Rerank,
  notReranked: boolean,
  mergedQueries: number | null = null,
  fusion: Fusion = "rrf", // RAG PR 4a: điểm Hybrid là điểm của cách trộn đang chọn, không luôn là RRF
  mmrPicked: boolean = false, // RAG PR 4a commit 3: dòng MMR mang giá trị MMR lúc được chọn (ADR-0041 hàng MMR)
): string {
  if (mmrPicked) return "MMR value at its pick";
  if (rerank === "cross_encoder" && !notReranked) return "cross-encoder logit";
  if (rerank === "haiku" && !notReranked) return "Claude Haiku 5.5 score, 0–3";
  const merged = (name: string) =>
    `${name}, merged over ${mergedQueries} ${mergedQueries === 1 ? "query" : "queries"} (RRF)`;
  if (retriever === "bm25") return mergedQueries === null ? "BM25 score" : merged("BM25");
  if (retriever === "dense") return mergedQueries === null ? "cosine similarity" : merged("cosine");
  if (fusion === "weighted") return "weighted fusion score";
  if (fusion === "dbsf") return "DBSF score";
  return "RRF score";
}

// Khoảng hạng: "3" hoặc "3–5" (hoà)
export function rankText(from: number, to: number): string {
  return from === to ? String(from) : `${from}–${to}`;
}

// Điểm hiện cạnh một dòng: điểm Haiku là số nguyên 0–3 (ADR-0041 Luật chung 3) → "3", không "3.000000"; điểm
// khác làm tròn 6 chữ số như lúc so hoà (`provenance.score_decimals`)
// Dòng MMR: giá trị MMR đã làm tròn 6 chữ số, kể cả khi bước trước là rerank Haiku (không còn là điểm nguyên)
export function scoreText(score: number, rerank: Rerank, notReranked: boolean, mmrPicked: boolean = false): string {
  return rerank === "haiku" && !notReranked && !mmrPicked ? String(Math.round(score)) : score.toFixed(6);
}

// ---- Khối 08 Post-retrieval (RAG PR 4a commit 2; ADR-0041 hàng "Rerank" + "Cắt top-K", mục "Mũi tên đổi hạng") ----
// Thy chọn 2026-12-09: tách theo bước — khối 07 dừng ở danh sách sau bước tìm, khối 08 giữ rerank, thanh kéo N / K và
// danh sách cuối; một danh sách theo thứ tự SAU rerank, mỗi dòng ghi hạng trước rerank + mũi tên (vừa khổ 375px)

// Danh sách của khối 07: cùng cấu hình nhưng mọi bước sau bước tìm tắt — engine không đổi, trang chạy 2 lần
export function retrievalOnly(config: PipelineConfig): PipelineConfig {
  return { ...config, rerank: "none", haikuFilter: false, nearDuplicate: false, mmr: false };
}

// Thanh kéo N, K (ADR-0041 Luật chung 5: N 5–50 bước 5, K 1–20 bước 1; mặc định 20 / 10 — lựa chọn thiết kế). Khác k1 /
// b / α: giá trị là số nguyên, không chia 100
export const TOP_N_SLIDER = { min: TOP_N_RANGE[0], max: TOP_N_RANGE[1], step: 5, start: TOP_N_DEFAULT } as const;
export const TOP_K_SLIDER = { min: TOP_K_RANGE[0], max: TOP_K_RANGE[1], step: 1, start: TOP_K_DEFAULT } as const;
export const TOP_N_LABEL = "N: how many passages at the top of the list are reranked";
export const TOP_K_LABEL = "K: how many passages the final list shows";

// Câu dưới thanh N và thanh K (Thy chọn 2026-12-10: mỗi thanh nằm ở bước của nó; N luôn hiện, tắt kèm lý do khi không
// rerank — cùng mẫu nút tắt kèm lý do của hợp đồng UI-0037-free-query-bm25-only)
export function topNNote(reranking: boolean): string {
  const base = `N = ${TOP_N_SLIDER.start} by default (a design choice). Passages tied with the Nth are reranked too.`;
  return reranking ? base : `N applies only with reranking. ${base}`;
}
export function topKNote(): string {
  return `K = ${TOP_K_SLIDER.start} by default (a design choice). Passages tied with the Kth are shown too. K also sets how many passages block ${ragNumber("passages")} shows.`;
}

const RERANK_NAME: Record<Exclude<Rerank, "none">, string> = {
  cross_encoder: "Cross-encoder reranking",
  haiku: "Claude Haiku reranking",
};

// Ghi chú của Key number "Passages reranked": khối = N đầu, nhóm hoà vắt mốc N vào cả nhóm (`rerankBlockSize`), danh
// sách ngắn hơn N thì cả danh sách
// "(a design choice)" chỉ cho giá trị mặc định: N / K khác mặc định là người xem tự kéo (code + copy + ux-reviewer
// vòng 1 commit 2)
export function rerankedNote(block: number, ranked: number, n: number): string {
  const why = n === TOP_N_SLIDER.start ? "a design choice" : "set in this block";
  if (block > n) {
    return `The top ${n} (N, ${why}), plus ${(block - n).toLocaleString("en-US")} tied with the ${ordinal(n)}.`;
  }
  if (block === ranked) {
    const all = ranked === 1 ? "The only ranked passage" : `All ${ranked.toLocaleString("en-US")} ranked passages`;
    return ranked < n ? `${all}: the list is shorter than N = ${n}.` : `${all} (N = ${n}, ${why}).`;
  }
  return `The top ${n} of the ${ranked.toLocaleString("en-US")} ranked passages (N, ${why}).`;
}

// Số thứ tự tiếng Anh (K kéo được tới 1: "tied with the 1st", không "1th")
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

// Đổi hạng theo TỪNG bước xếp lại (ADR-0041 mục "Mũi tên đổi hạng": chỉ rerank và MMR; Thy chọn 2026-12-10: mỗi bước
// một dòng nhỏ "rerank: 15 ▲ 14" / "MMR: 3 ▲ 2"). Số sau tên bước = khoảng hạng của đoạn ở danh sách bước đó NHẬN VÀO;
// mũi tên = vị trí vào − vị trí ra (`arrows`), null = không vẽ. Bước lọc chỉ bỏ đoạn → không mũi tên
export type ReorderName = "rerank" | "MMR";
export type StepMark = { step: ReorderName; from: number; to: number; arrow: number | null };

// Dấu của mọi dòng trong danh sách cuối, theo mã chunk: rerank trước, MMR sau (thứ tự pipeline). Đuôi "not reranked"
// không có dấu rerank; đoạn ngoài khối MMR (đuôi khi có rerank) không có dấu MMR. Hàm thuần (code-reviewer vòng 1 commit
// 2: nối dây trong component không test được)
export function stepMarks(result: Pick<PipelineResult, "rerank" | "mmr">): Map<number, StepMark[]> {
  const marks = new Map<number, StepMark[]>();
  const add = (name: ReorderName, step: ReorderStep) => {
    const input = new Map(step.input.map((row) => [row.chunk, row]));
    const moved = arrows(step);
    step.output.forEach((row, i) => {
      if (row.notReranked) return;
      const was = input.get(row.chunk);
      if (was === undefined) throw new Error(`chunk ${row.chunk} is not in the ${name} input`);
      const list = marks.get(row.chunk) ?? [];
      list.push({ step: name, from: was.tiedFrom, to: was.tiedTo, arrow: moved[i] });
      marks.set(row.chunk, list);
    });
  };
  if (result.rerank !== null) add("rerank", result.rerank);
  if (result.mmr !== null) add("MMR", result.mmr);
  return marks;
}

// Đoạn MMR thật sự chọn (dòng mang giá trị MMR). Engine trả nguyên danh sách 0 / 1 đoạn (`mmr.ts`, ADR-0041 hàng MMR)
// → dòng đó giữ điểm bước trước, `tiedAtPick` null; chỉ lượt chọn thật đặt `tiedAtPick` (số, kể cả 0). Không dựa vào
// "có mặt trong output" (review vòng 1 commit 3: 1 đoạn hiện logit −8.23 với nhãn "MMR value at its pick")
export function mmrPicked(step: ReorderStep | null): Set<number> {
  return new Set((step?.output ?? []).filter((row) => row.tiedAtPick !== null).map((row) => row.chunk));
}

// Chú giải "Not reranked": bộ lọc đứng sau rerank đánh số lại cả đuôi → hạng không còn là hạng lúc tìm (review vòng 1
// commit 3: post, Q2, cross-encoder + lọc Haiku → "rank 7" thay hạng 33)
export function notRerankedRule(n: number, filtered: boolean): string {
  return filtered
    ? // Thy chọn 2026-12-10 (NIT vòng 2 commit 3, phương án a): thêm hậu quả người xem thấy
      `outside the top ${n}; it keeps its score and order from retrieval and has no arrow, but its rank is counted again after the filters drop passages, so it can differ from its rank in block ${ragNumber("passages")}.`
    : `outside the top ${n}; it keeps its rank and score from retrieval, and has no arrow.`;
}

export function stepMarkText(mark: Pick<StepMark, "step" | "from" | "to">): string {
  return `${mark.step}: ${rankText(mark.from, mark.to)}`;
}
export function movedText(delta: number): { shown: string; spoken: string } {
  const places = (n: number) => `${n} ${n === 1 ? "place" : "places"}`;
  return delta > 0
    ? { shown: `▲ ${delta}`, spoken: `moved up ${places(delta)}` }
    : { shown: `▼ ${-delta}`, spoken: `moved down ${places(-delta)}` };
}
export const MOVED_NAME = "Moved by reranking or MMR";
export const MOVED_RULE =
  "“rerank: 15” or “MMR: 3” is the passage’s rank in the list that step received; ▲ / ▼ is how many places that step moved it, counting tied passages one by one in a fixed order. No arrow: the rank ranges before and after overlap, so it may not have moved. Filters only drop passages: they have no arrow, but the passages below a dropped one move up.";

// ---- Lọc Haiku, lọc gần trùng, MMR (RAG PR 4a commit 3; ADR-0041 bảng từng bước + Luật chung 5 / 6 / 8, hợp đồng
// UI-0041-step-order). Thy chọn 2026-12-10: cả 3 bước nằm trong khối 08, theo thứ tự pipeline ----

// Thanh kéo ngưỡng gần trùng (0,50–1,00 bước 0,01) và λ (0–1 bước 0,05), vị trí nguyên / 100 (Luật chung 5)
export const NEAR_DUPLICATE_SLIDER = { min: 50, max: 100, step: 1, start: NEAR_DUPLICATE_DEFAULT } as const;
export const LAMBDA_SLIDER = { min: 0, max: 100, step: 5, start: LAMBDA_DEFAULT } as const;
// Tên + một câu "làm gì" của 5 bước khối 08 theo thứ tự pipeline. Commit 4 (Thy chọn 2026-12-10): tên thành tiêu đề h3
// thật để quét được khối điều khiển dài ~1.050px (1440) — câu "làm gì" xuống dòng ghi chú, không nhồi vào tiêu đề
export const POST_STEPS = [
  { key: "rerank", title: "Reranking", what: "Rescores the top of the list with a second model." },
  {
    key: "haiku-filter",
    title: "Haiku relevance filter",
    what: `Drops passages Claude Haiku scored below ${RERANK_KEEP_MIN_SCORE}.`,
  },
  { key: "near-duplicate", title: "Near-duplicate filter", what: "Drops a passage too similar to one kept above it." },
  { key: "mmr", title: "MMR (maximal marginal relevance)", what: "Reorders the list so the top passages differ more." },
  { key: "top-k", title: "Top-K cut", what: "Sets how long the final list is." },
] as const;
export type PostStepKey = (typeof POST_STEPS)[number]["key"];

// Limits khối 08 — Thy chọn 2026-12-10 (commit 4): rủi ro chấp nhận của ADR-0041. Lọc gần trùng chỉ so với đoạn
// ĐÃ GIỮ đứng trước, nên trong 2 đoạn gần trùng chỉ đoạn đứng sau có thể bị bỏ vì đoạn kia; đoạn chung khoảng hạng đứng
// theo mã chunk (`rank.ts:27#rankRange`), nên mã chunk quyết định đoạn nào có thể bị bỏ.
// code-reviewer vòng 1 (chặn): chỉ nói loại hoà "chung khoảng hạng" — hoà ở một lượt chọn MMR theo thứ tự bước trước,
// thứ tự đó phụ thuộc câu hỏi (lọc gần trùng chạy trước MMR nên chỉ gặp loại thứ nhất)
export const TIED_NEAR_DUPLICATE_LIMIT =
  // code-reviewer vòng 2 (chặn): "keeps the one listed first" sai — lọc chỉ so với đoạn ĐÃ GIỮ; A ~ B, B ~ C, A ≁ C với
  // B, C hoà → B bị bỏ, C được giữ (test engine `test_near_duplicate_filter_compares_only_with_kept_passages`)
  "Passages that share a rank range (such as “3–4”) are listed by their position in the chunking, an order that has nothing to do with the question. The near-duplicate filter compares a passage only with the passages kept above it, so of two such passages that nearly duplicate each other, only the one listed second can be dropped because of the other: that order, not their content, decides it.";
export const THRESHOLD_LABEL = "Threshold: the cosine at which a passage counts as a near-duplicate";
export const LAMBDA_LABEL = "λ: how much relevance counts against variety";

// Câu tắt kèm lý do khi người xem chưa bật bước (thanh kéo vẫn hiện — Thy chọn 2026-12-10)
export const THRESHOLD_OFF = "The threshold applies only when the near-duplicate filter is on.";
export const LAMBDA_OFF = "λ applies only when MMR is on.";

// Số đoạn một bước lọc bỏ, trên số đoạn bước đó nhận vào (ADR-0041: "hiện số đoạn bị bỏ")
export function droppedNote(dropped: number, received: number): string {
  if (received === 1) return dropped === 1 ? "Drops the only passage it receives." : "Keeps the only passage it receives.";
  const of = `the ${received.toLocaleString("en-US")} passages it receives`;
  if (dropped === 0) return `Drops none of ${of}.`;
  return `Drops ${dropped.toLocaleString("en-US")} of ${of}.`;
}

// Câu lọc Haiku: chấm theo câu hỏi gốc (Luật chung 7), độc lập với lựa chọn rerank; `low` / `pairs` = số cặp câu hỏi ×
// đoạn Haiku chấm dưới 2 / tổng, đếm trên file (`haikuLowPairs`) — không chép số của ADR (đo trên file cũ)
export function haikuFilterNote(low: number, pairs: number): string {
  // "usually drops most" chỉ khi hơn nửa số cặp dưới 2 (file khác có thể không)
  const most = low * 2 > pairs ? ", so the filter usually drops most passages" : "";
  return `Uses the same precomputed Claude Haiku scores as Haiku reranking, for the original question, with or without reranking. Claude Haiku scored ${low.toLocaleString("en-US")} of the ${pairs.toLocaleString("en-US")} question–passage pairs in this demo below ${RERANK_KEEP_MIN_SCORE}${most}.`;
}
export function haikuLowPairs(demo: DemoFile): { low: number; pairs: number } {
  let low = 0;
  let pairs = 0;
  for (const question of demo.questions) {
    for (const item of question.llm) {
      pairs += 1;
      if (item.score < RERANK_KEEP_MIN_SCORE) low += 1;
    }
  }
  return { low, pairs };
}

// Câu lọc gần trùng: mặc định 0,95 là giả thuyết "gần như sao chép", chưa hiệu chuẩn (ADR-0041); nói thật cosine cao
// nhất của cách chia đang chọn (`highest` = `cosineSpread(...).high.value`, null khi < 2 đoạn) và ngưỡng hiện tại có bỏ
// được gì không. 3 chữ số: 2 chữ số làm 0,696 thành "0.70", đọc như bằng ngưỡng 0,70 mà không bỏ gì
export function nearDuplicateNote(threshold: number, highest: number | null): string {
  const base = `Threshold ${sliderNumber(NEAR_DUPLICATE_SLIDER.start)} by default (a design choice: “almost a copy”, not calibrated). Cosine is measured on the passages’ original text.`;
  if (highest === null) return base;
  const can = highest >= threshold / 100;
  const effect = can
    ? `a threshold of ${sliderNumber(threshold)} can drop passages`
    : `a threshold of ${sliderNumber(threshold)} drops nothing`;
  return `${base} The highest cosine between two passages in this chunking is ${highest.toFixed(3)}, so ${effect}.`;
}

export function lambdaNote(): string {
  return `λ = ${sliderNumber(LAMBDA_SLIDER.start)} by default, the default of LangChain’s MMR search. At λ = 1, MMR keeps the order it receives; at λ = 0, after the first pick it chooses only for variety.`;
}

// Câu cạnh danh sách khi MMR chạy (hợp đồng UI-0041-stable-rerank-ties cột E: hạng sau MMR phụ thuộc bước trước, trang
// nói điều này như với rerank Haiku)
export const MMR_LIST_NOTE =
  "Each MMR value depends on the passages picked before it, so a passage shows the value it had when it was picked. Equal values at a pick go to the passage that came first in the step before, so two setups that differ before MMR can order the same passages differently.";

// Ghi chú Key number "Passages dropped by filters": tách theo từng bộ lọc đang bật (null = bộ lọc tắt)
export function filtersDroppedNote(haiku: number | null, nearDuplicate: number | null): string {
  const parts = [
    haiku === null ? null : `${haiku.toLocaleString("en-US")} by the Haiku relevance filter`,
    nearDuplicate === null ? null : `${nearDuplicate.toLocaleString("en-US")} by the near-duplicate filter`,
  ].filter((part): part is string => part !== null);
  return `${parts.join(", ")}.`;
}

// Tên các bước khối 08 đang chạy, theo thứ tự pipeline, để đứng giữa câu
export type PostFlags = { rerank: Rerank; haikuFilter?: boolean; nearDuplicate?: boolean; mmr?: boolean };
export function postStepNames(flags: PostFlags): string[] {
  const names: string[] = [];
  if (flags.rerank === "cross_encoder") names.push("cross-encoder reranking");
  if (flags.rerank === "haiku") names.push("Claude Haiku reranking");
  if (flags.haikuFilter) names.push("the Haiku relevance filter");
  if (flags.nearDuplicate) names.push("the near-duplicate filter");
  if (flags.mmr) names.push("MMR");
  return names;
}

// "a", "a and b", "a, b, and c" (dấu phẩy Oxford như bản đồ bước 7)
export function listText(items: readonly string[]): string {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

// Câu trả lời khối 08. `before` / `after` = hạng của đáp án ở danh sách khối 07 / danh sách cuối (null = câu không có
// đáp án); `block` = số đoạn đã rerank (0 khi rerank không chạy); `received` = số đoạn khối 07 xếp hạng (mặc định =
// `block`, như commit 2). Commit 3: lọc / MMR cũng đổi hạng → khi có bước khác ngoài rerank, câu gán thay đổi cho CẢ
// các bước đang chạy, không cho riêng rerank
export function postAnswer(
  args: PostFlags & {
    question: Question;
    typed: boolean;
    before: Outcome | null;
    after: Outcome | null;
    block: number;
    received?: number;
    k: number;
    searched: Searched;
    listEmpty: boolean;
  },
): string {
  const { question, typed, rerank, before, after, block, k, searched, listEmpty } = args;
  const received = args.received ?? block;
  const steps = postStepNames(args);
  const by = listText(steps);
  const retrieval = ragNumber("passages");
  const list = `block ${retrieval}’s list, cut to the top ${k}`;
  if (typed) {
    return steps.length === 0
      ? `A typed question is not reranked, so the final list is ${list}.`
      : `A typed question is not reranked; the final list is block ${retrieval}’s list after ${by}, cut to the top ${k}.`;
  }
  const final = answerSentence(question, after === null ? null : { main: after }, k, searched, listEmpty);
  if (steps.length === 0) return `No post-retrieval step is on, so the final list is ${list}. ${final}`;
  if (received === 0) return `No passage is left after retrieval. ${final}`;
  const rerankName = rerank === "none" ? null : RERANK_NAME[rerank];
  // Chỉ rerank chạy → câu gán thay đổi cho rerank (như commit 2); có lọc / MMR → gán cho cả các bước
  const name = steps.length === 1 ? rerankName : null;
  if (before === null || after === null) {
    if (listEmpty) return final;
    return name !== null
      ? `No content unit answers Q${question.number}, so there is no correct passage to rank. ${name} reorders the top ${block} passages; the top passage is still only the closest match.`
      : `No content unit answers Q${question.number}, so there is no correct passage to rank. After ${by}, the top passage is still only the closest match.`;
  }
  if (before.kind !== "rank") {
    return name !== null
      ? `${final} Reranking only reorders the passages it receives, so it cannot bring the answer back.`
      : `${final} The steps in this block only reorder or drop the passages they receive, so they cannot bring the answer back.`;
  }
  const was = rankText(before.from, before.to);
  // Bộ lọc của khối này bỏ đáp án: câu "removed by …" + hạng lúc ra khỏi bước tìm
  if (after.kind !== "rank") return `${final} After retrieval it was at rank ${was}.`;
  const both = question.rule === "both";
  const out = outcomeText(after, k, searched);
  if (name !== null && before.from > block) {
    // Unit sau cùng nằm dưới khối → giữ hạng; unit kia (trong khối) vẫn đứng trên nó → vẫn là cùng một unit
    const lead = both ? "The later of the 2 answering content units" : "The correct answer";
    return `${lead} is at ${out}: it is below the ${block} passages that are reranked, so reranking does not move it.`;
  }
  // Câu 2 unit (code + copy-reviewer vòng 1 commit 2): các bước có thể đổi unit nào đến sau cùng (Q3: unit 2 từ 3 lên 1,
  // unit 1 từ 1 xuống 2 → chỉ số 3 → 2, không unit nào đi 3 → 2) → câu nói về CHỈ SỐ, không gán chuyển động cho 1 unit
  const object = both ? "the correct answer rank" : "the correct answer";
  const note = both ? " With 2 answering content units, this is the rank of whichever of the 2 appears later." : "";
  const verb = both ? "changed" : "moved";
  if (before.from === after.from && before.to === after.to) {
    return name !== null
      ? `${name} leaves ${object} at ${out}.${note}`
      : `After ${by}, ${object} is still at ${out}.${note}`;
  }
  if (before.from <= after.to && after.from <= before.to) {
    const lead = both ? "The correct answer rank" : "The correct answer";
    return name !== null
      ? `${lead} goes from rank ${was} to ${out}; the two ranks overlap, so reranking may not have ${verb} it.${note}`
      : `After ${by}, ${object} goes from rank ${was} to ${out}; the two ranks overlap, so these steps may not have ${verb} it.${note}`;
  }
  const way = after.to < before.from ? "up" : "down";
  return name !== null
    ? `${name} moves ${object} ${way} from rank ${was} to ${out}.${note}`
    : `After ${by}, ${object} moves ${way} from rank ${was} to ${out}.${note}`;
}

// Tên bước lọc như ADR-0041 ghi ("filtered out at: near-duplicate filter") — engine trả mã bước, không phải chữ
type FilterStep = Extract<Outcome, { kind: "filtered" }>["step"];
export const FILTER_SHOWN: Record<FilterStep, string> = {
  metadata: "metadata filter",
  "haiku-filter": "Haiku relevance filter",
  "near-duplicate": "near-duplicate filter",
};

// Câu cho một kết quả hạng (UI-0038-gold-definition): hạng tính trước khi cắt top-K
export function outcomeText(outcome: Outcome, k: number, searched: Searched = "question"): string {
  switch (outcome.kind) {
    case "rank": {
      const rank = `rank ${rankText(outcome.from, outcome.to)}${outcome.from < outcome.to ? " (tied)" : ""}`;
      return outcome.from <= k ? `${rank}, inside the top ${k}` : `${rank} (outside top ${k})`;
    }
    case "not-found":
      return `not found: BM25 gives it a score of 0, because it shares no word with ${searchedText(searched)}`;
    case "filtered":
      return `filtered out at: ${FILTER_SHOWN[outcome.step]}`;
    case "in-progress":
      return "in progress";
  }
}

// Emoji riêng của Threads: API trả về thành ký tự ▓ (U+2593) trong chữ bài — Thy đối chiếu ứng dụng Threads trên
// 1 bài 2026-11-12. Thy chọn: chỉ lúc hiển thị thay bằng nhãn "[emoji]" (dữ liệu, điểm số không đổi; BM25 vốn bỏ qua
// ký tự này vì không phải chữ / số). Bản dịch Haiku chép lại ký tự nên cũng thay. Ký tự dính chữ sau (35 / 428 đoạn,
// đo 2026-11-25) → chèn 1 dấu cách, không thì "[emoji]But" đọc như một từ.
export const THREADS_EMOJI = "▓";
// Cờ = cặp "regional indicator" (U+1F1E6–U+1F1FF). Windows không có hình cờ nên hiện 2 chữ cái ("CP"). Trong 19 bài
// chỉ có 🇨🇵 và 🇫🇷 (đo 2026-11-25) — cả hai dùng làm cờ Pháp; cặp khác → "[flag]"
const FLAG = /[\u{1F1E6}-\u{1F1FF}]{2}/gu;
const FRENCH_FLAGS = new Set(["🇨🇵", "🇫🇷"]);
export function showEmoji(text: string): string {
  return text
    .replace(/▓(?=[^\s▓])/g, "[emoji] ")
    .replaceAll(THREADS_EMOJI, "[emoji]")
    .replace(FLAG, (flag) => (FRENCH_FLAGS.has(flag) ? "[French flag]" : "[flag]"));
}

// ---- Tô sáng từ khớp của BM25 (RAG PR 3b commit 3; ADR-0037 D4) ----
// Thy chọn 2026-12-01: chỉ tô từ khớp (không bảng điểm góp từng từ), tô cả trong câu ngữ cảnh, Dense không tô + một câu
// lý do, câu tự gõ cũng tô. Vị trí từ khớp do engine tính trên chữ GỐC (`matchSpans`); trang hiện chữ qua `showEmoji`
// nên cắt chữ gốc theo vị trí rồi mới đổi từng mảnh — nối các mảnh phải ra đúng `showEmoji(cả chuỗi)` (test).
export type TextPart = { text: string; match: boolean };

export function markedParts(text: string, spans: readonly { start: number; end: number }[]): TextPart[] {
  const parts: TextPart[] = [];
  // `▓` cuối mảnh mà ký tự kế tiếp (đầu mảnh sau) dính liền → thêm dấu cách như `showEmoji` làm trên cả chuỗi
  const shown = (piece: string, next: string) => {
    const glued = piece.endsWith(THREADS_EMOJI) && next !== "" && !/[\s▓]/.test(next[0]);
    return glued ? `${showEmoji(piece)} ` : showEmoji(piece);
  };
  let at = 0;
  for (const span of spans) {
    if (span.start > at) parts.push({ text: shown(text.slice(at, span.start), text.slice(span.start)), match: false });
    parts.push({ text: shown(text.slice(span.start, span.end), text.slice(span.end)), match: true });
    at = span.end;
  }
  if (at < text.length) parts.push({ text: shown(text.slice(at), ""), match: false });
  return parts;
}

// Chú giải cạnh danh sách kết quả. `ranker` = bộ tìm THẬT SỰ xếp danh sách (`rankedBy`): khi Hybrid rơi về BM25 thì
// không đoạn nào "chỉ do dense tìm thấy". Câu nói từ khớp với CÁI GÌ lấy từ `searchedText` (luật `ADR0037-searched-text`).
// `folded` = có câu BM25 tìm ở chế độ bỏ dấu (ADR-0038 D3; Q1 — câu mở trang — là câu không dấu): không nói thì người
// xem thấy "lắm" được tô cho "lam" sẽ tưởng lỗi. `unmarkedRow` = có dòng đang hiện không mang từ tô nào (chỉ xảy ra khi
// Hybrid trộn 2 danh sách: BM25 không bao giờ xếp đoạn điểm 0) — câu giải thích chỉ hiện khi có dòng như vậy.
// `context` = công tắc câu ngữ cảnh đang có hiệu lực (`contextEffective`): từ trong câu ngữ cảnh gốc cũng được tô, nên
// chú giải phải gọi tên cả chỗ đó (2 reviewer bắt 2026-12-08: có dòng chỉ mang từ tô trong câu ngữ cảnh).
export const MATCH_NAME = "Matched word";
export function matchLegend(
  ranker: Retriever,
  searched: Searched,
  folded: boolean,
  unmarkedRow: boolean,
  context: boolean,
  setting: FusionSetting = RRF_SETTING, // review vòng 1: weighted α = 0 → dense không góp gì
): string {
  if (ranker === "dense") {
    return "not marked with Dense: it compares whole texts by meaning, as vectors, so no single word explains a score.";
  }
  const what = searchedText(searched);
  const diacritics = !folded
    ? ""
    : searched === "queries"
      ? "; a query without diacritics is compared with diacritics removed"
      : `, compared with diacritics removed because ${what} has none`;
  const where = context ? "a word of the passage, or of its context sentence, that" : "a word of the passage that";
  const base = `${where} BM25 matched with a word of ${what}${diacritics}. Only original-language text is marked, because BM25 does not read the English translations.`;
  // Khi chú giải đã tách "đoạn" và "câu ngữ cảnh", câu về dense phải nói cả 2 chỗ: dòng chỉ có từ tô trong câu ngữ
  // cảnh là dòng BM25 CÓ tìm thấy (`unmarkedRow` đã tính cả câu ngữ cảnh) — copy-reviewer vòng 2 bắt 2026-12-08.
  const nowhere = context ? "no marked word, in its own text or in its context sentence," : "no marked word";
  if (ranker !== "hybrid" || !unmarkedRow) return base;
  return fusionCounts(setting).dense
    ? `${base} A passage with ${nowhere} was found by dense similarity alone.`
    : reranked(setting)
      ? `${base} A passage with ${nowhere} shares no word with ${what}: with α = 0 its fused score, before reranking, is 0, tied with every such passage.`
      : `${base} A passage with ${nowhere} shares no word with ${what}: with α = 0 it scores 0, tied with every such passage.`;
}

// Câu thêm vào Method "BM25" của khối kết quả, dòng Limits, và mục thuật ngữ. Limits: trang chỉ tô từ khớp, không hiện
// điểm góp của từng từ (Thy chọn 2026-12-01) → phải nói từ được tô chưa chắc là từ quan trọng (không có danh sách
// stopword — ADR-0038 D3). Đo 2026-12-08 (`data/rag_demo/measure/highlight_unmarked.mjs`, file định dạng 3 sha256
// 2b7c46f4e064): Hybrid, KHÔNG rerank, mọi cách chia × công tắc câu ngữ cảnh × 10 câu × 7 cách biến đổi = 910 cấu hình,
// 9.112 dòng hiện ra, chỉ 1 dòng không có từ tô nào — gần như đoạn nào cũng chung ít nhất một từ thông dụng với câu hỏi.
// Có rerank thì nhiều hơn (cross-encoder 97 / 9.100 dòng, Claude Haiku 72 / 9.107): rerank kéo đoạn chỉ dense tìm thấy lên.
export const MATCH_METHOD = "With BM25 or Hybrid, the passage words that matched are marked in the list above.";
export const MATCH_LIMIT =
  "A marked word is not necessarily an important one: there is no list of stop words, so common words such as “là” (is) or “có” (have) are marked too, and BM25 gives them little weight. The page marks matches; it does not show how much each word adds to the score.";
export const MATCH_TERM =
  "A word in a passage’s original text, or in its context sentence when that switch is on, that BM25 matched with a word of the query. Matching follows BM25’s word rules: lower case, Vietnamese syllables, and diacritics removed when the query has none. Words are marked only when BM25 takes part (BM25 or Hybrid), and never in the English translations, which BM25 does not read.";

// Bản TypeScript của `non_gold_kept` (`src/rag_demo/demo_file.py:483#non_gold_kept`): cặp (câu hỏi, đoạn) Haiku
// giữ (điểm ≥ mức giữ) mà đoạn không trúng đáp án ở cách chia nào, cộng qua các câu hỏi (ADR-0040: trang công bố
// số này). `top` = số cặp trong đó ở điểm tối đa. Mẫu số `pairs` = số cặp NGOÀI đáp án (copy-reviewer 2026-11-12:
// mẫu số cũ là mọi cặp, tính cả cặp đáp án); `allPairs` = số câu hỏi × số đoạn khác nhau của cả 7 cách chia.
export function nonGoldKept(
  demo: DemoFile,
  maxScore: number,
): { total: number; top: number; pairs: number; allPairs: number } {
  let total = 0;
  let top = 0;
  let pairs = 0;
  for (const question of demo.questions) {
    const gold = goldPassages(demo, question);
    question.llm.forEach((cell, passage) => {
      if (gold.has(passage)) return;
      pairs += 1;
      if (cell.score >= demo.provenance.llm_keep_min_score) {
        total += 1;
        if (cell.score === maxScore) top += 1;
      }
    });
  }
  return { total, top, pairs, allPairs: demo.questions.length * demo.passages.length };
}

// Đoạn (theo số thứ tự trong `passages`) trúng đáp án của câu hỏi ở ít nhất một cách chia
function goldPassages(demo: DemoFile, question: Question): Set<number> {
  const gold = new Set<number>();
  for (const way of Object.keys(question.gold_chunks) as Way[]) {
    const chunks = demo.ways[way];
    for (const ids of Object.values(question.gold_chunks[way])) {
      for (const id of ids) gold.add(chunks[id].passage);
    }
  }
  return gold;
}

// 2 ví dụ thật cho số "Extra partly answers" (UI-0040-honest-data-notes, reviewer 2026-11-12): Claude đọc đủ 43 cặp
// 2026-11-25 rồi chọn, Thy duyệt chữ. Số thứ tự đoạn đổi khi file demo dựng lại (bài bị xoá, đổi cách chia —
// code-reviewer 2026-11-25), nên mỗi ví dụ còn khoá bằng mã bài + một mẩu chữ gốc riêng của đoạn (đo 2026-11-25:
// "Gant, Tommy" chỉ có ở các đoạn của bài 18153699859548704, "cây bút" ở bài 18645332647003724).
// `honestExamples` bỏ ví dụ không còn khớp khoá, hoặc không còn là cặp ngoài đáp án được Haiku giữ.
export const HONEST_EXAMPLES = [
  {
    question: 2,
    passage: 55,
    unit: "18153699859548704",
    anchor: "Gant, Tommy",
    kind: "Partly answers",
    // copy-reviewer 2026-11-25: đoạn văn không nói "cheap" → bỏ
    why: "the stalls sell branded clothes as clearance stock (déstockage), not second-hand.",
  },
  {
    question: 7,
    passage: 52,
    unit: "18645332647003724",
    anchor: "cây bút",
    kind: "Haiku mistake",
    why: "the passage recommends a pen sold on Amazon and says nothing about food.",
  },
] as const;

export function honestExamples(demo: DemoFile): (typeof HONEST_EXAMPLES)[number][] {
  return HONEST_EXAMPLES.filter((example) => {
    const question = demo.questions.find((q) => q.number === example.question);
    const passage = demo.passages[example.passage];
    const cell = question?.llm[example.passage];
    return (
      question !== undefined &&
      passage !== undefined &&
      passage.unit === example.unit &&
      passage.text.includes(example.anchor) &&
      cell !== undefined &&
      cell.score >= demo.provenance.llm_keep_min_score &&
      !goldPassages(demo, question).has(example.passage)
    );
  });
}

// Chữ đếm ví dụ lấy từ số ví dụ còn hiện (reviewer 2026-11-25: "Two" viết cứng cạnh danh sách đã lọc). Tên giống
// ô số "Extra “partly answers”" ngay trên (copy-reviewer 2026-11-25)
const COUNT_WORDS = ["No", "One", "Two"];
export function examplesHeading(shown: number, extra: number): string {
  return `${COUNT_WORDS[shown] ?? String(shown)} of the ${extra.toLocaleString("en-US")} extra “partly answers”`;
}
export function examplesPointer(shown: number): string {
  return shown === 0 ? "" : shown === 1 ? " (a real example below)" : " (real examples below)";
}

// Câu trả lời của khối "Where the answer lands" — một câu đúng ngữ pháp cho từng loại kết quả (reviewer 2026-11-12:
// nhánh `not-found` từng ra "The correct answer is at not found: …")
export function answerSentence(
  question: Question,
  gold: { main: Outcome } | null,
  k: number,
  searched: Searched = "question",
  listEmpty: boolean = false, // RAG PR 4a: lọc có thể làm rỗng danh sách — với câu không có đáp án, đó là kết quả đúng
): string {
  if (gold === null) {
    // ADR-0041 "Hạng của đáp án" mục 1: bộ lọc làm rỗng danh sách là đúng khi không bài nào trả lời
    if (listEmpty) {
      return `No content unit answers Q${question.number}, and no passage is left in the list: for this question, an empty list is the right result.`;
    }
    return `No content unit answers Q${question.number}, so there is no correct passage to rank. The list shows what retrieval returns anyway: the top passage is only the closest match.`;
  }
  const lead = question.rule === "both" ? "The answer needs 2 content units; the later one to appear" : "The correct answer";
  const outcome = gold.main;
  switch (outcome.kind) {
    case "rank":
      return `${lead} is at ${outcomeText(outcome, k, searched)}.`;
    case "not-found":
      return `${lead} is not found: BM25 gives it a score of 0, because it shares no word with ${searchedText(searched)}.`;
    case "filtered":
      return `${lead} was removed by the ${FILTER_SHOWN[outcome.step]}.`;
    case "in-progress":
      return `${lead} cannot be ranked yet: this setup is in progress.`;
  }
}

// Ghi chú của số "Correct answer rank" theo định nghĩa của từng câu (UI-0038-gold-definition): câu 3 / 7 = hạng của
// bài tìm thấy sau cùng; câu có vị trí đáp án (5, 8) chỉ tính đoạn chạm phần chứa ý
export function goldRankNote(question: Question, k: number): string {
  if (question.rule === "none") return "This question has no answer in the content units.";
  if (question.rule === "both") {
    return `The answer needs 2 content units: this is the rank of the one found later (each counted at its best-ranked passage), before the top-${k} cut.`;
  }
  if (Object.keys(question.gold_spans).length > 0) {
    return `Rank of the best-ranked passage that contains part of the answering text, before the top-${k} cut.`;
  }
  return `Rank of the best-ranked passage from the answering content unit, before the top-${k} cut.`;
}

export function goldUnitsSentence(question: Question): string {
  if (question.rule === "none") return "No content unit answers it.";
  if (question.rule === "both") return "The answer needs both of 2 content units.";
  return question.gold_unit_ids.length > 1
    ? `Either of ${question.gold_unit_ids.length} content units answers it.`
    : "One content unit answers it.";
}

// ---- Câu hỏi tự gõ (RAG PR 3b commit 2; ADR-0037 D11, ADR-0041 Luật chung 9, hợp đồng UI-0037-free-query-bm25-only) ----
// Chỉ BM25 trong trình duyệt; các bước cần điểm tính sẵn (dense, biến đổi câu hỏi, rerank) VẪN HIỆN nhưng tắt, kèm một
// câu vì sao (Thy chọn 2026-12-01, đúng hợp đồng). Không đáp án chốt trước → không phán quyết (ADR-0041 "Hạng của đáp
// án" mục 1). Chữ không rời trình duyệt: không request mạng, không ghi vào URL.

// Giới hạn độ dài câu tự gõ — lựa chọn thiết kế (đo 2026-12-01: câu dài nhất trong 10 câu cố định là Q3, 86 ký tự)
export const TYPED_MAX = 200;

export const TYPED_LABEL = `Or type your own question (up to ${TYPED_MAX} characters, a design choice)`;
// Không mời gõ tiếng Anh (copy + ux-reviewer vòng 1): BM25 chỉ đọc chữ gốc của đoạn (`chunkTexts` — chữ gốc + câu ngữ
// cảnh gốc, không bản dịch). Đo 2026-12-01: "landlord deposit" ra 0 đoạn; câu tiếng Anh có từ ngắn thì khớp nhầm âm
// tiết Việt sau khi bỏ dấu ("can I get a visa" 23 đoạn qua can / i / a). Ngắn để không bị cắt ở 375px
export const TYPED_PLACEHOLDER = "In Vietnamese or French";

// Bước bị tắt với câu tự gõ → một câu vì sao, ngay dưới nhóm nút của bước đó. `fixed` = số câu hỏi cố định của file
export function typedOffReason(step: "retrieval" | "transform" | "rerank" | "haiku-filter", fixed: number): string {
  // RAG PR 4a commit 3: lọc Haiku cần điểm Haiku tính sẵn (ADR-0041 Luật chung 9)
  if (step === "haiku-filter") {
    return `A typed question cannot use this filter: Claude Haiku scored passages in advance for the ${fixed} fixed questions only.`;
  }
  if (step === "retrieval") {
    return `A typed question runs BM25 only: dense similarity needs a vector of the question, computed in advance for the ${fixed} fixed questions only.`;
  }
  if (step === "transform") {
    return `A typed question is searched as it is: Claude Haiku wrote the rewrites in advance for the ${fixed} fixed questions only.`;
  }
  return `A typed question is not reranked: the cross-encoder and Claude Haiku scored passages in advance for the ${fixed} fixed questions only.`;
}

// Câu trả lời khối 05 khi đang ở câu tự gõ (`text` đã trim)
export function typedQuestionAnswer(text: string): string {
  return text === ""
    ? "Type a question in the box above, or pick one of the fixed questions."
    : "Your question has no correct answer fixed in advance, so it shows how BM25 matches words, not whether retrieval gets it right.";
}

// Câu trả lời khối 06 khi đang ở câu tự gõ
export function typedTransformAnswer(text: string): string {
  return text === ""
    ? `Type a question in block ${ragNumber("question")}; it will be searched as it is.`
    : "Your question is searched as it is: one query, your own text.";
}

// Câu trả lời khối 07 khi đang ở câu tự gõ: số đoạn BM25 xếp hạng, không phán quyết
// `emptyAfter` (RAG PR 4a): lọc metadata làm rỗng thì câu nói đúng bước đó, không đổ cho BM25
// `filtered` (review vòng 1, lỗi chặn): có lọc thì BM25 chỉ xếp đoạn bộ lọc giữ, không phải MỌI đoạn có từ chung
export function typedPassagesAnswer(
  text: string,
  ranked: number,
  emptyAfter: StepCode | null = null,
  filtered: boolean = false,
): string {
  if (text === "") return `Type a question in block ${ragNumber("question")} to see what BM25 returns.`;
  const verdict = "A typed question has no correct answer fixed in advance, so the page gives no verdict.";
  if (ranked === 0) return `${emptyListSentence("typed", emptyAfter, filtered)} ${verdict}`;
  const among = filtered ? ", among those the metadata filter keeps," : "";
  const passages =
    ranked === 1 ? `the 1 passage${among} that shares` : `the ${ranked.toLocaleString("en-US")} passages${among} that share`;
  return `BM25 ranks ${passages} a word with your question. ${verdict}`;
}

// Ghi chú của Key number "Passages shown" (trước viết tại chỗ trong RagPipelineView): nhóm hoà vắt mốc K hiện cả nhóm
// (> K), danh sách ngắn hơn K (< K). Thy cho sửa ngay 2026-12-01: câu tự gõ hay ra 0 / 1 đoạn → "Only 1 passages were
// ranked" sai ngữ pháp, "Only 0 passages…" vô nghĩa
// `filtered`: khối 08 có bộ lọc đã bỏ đoạn (RAG PR 4a commit 3) — danh sách ngắn vì bị lọc, không phải vì ít đoạn được
// xếp hạng (VD 65 đoạn xếp hạng, lọc Haiku bỏ 62 → "Only 3 passages were ranked" sai)
export function shownNote(shown: number, k: number, filtered: boolean = false): string {
  // K khác mặc định = người xem tự kéo ở khối 08 → không gọi là lựa chọn thiết kế (review vòng 1 commit 2)
  const why = k === TOP_K_SLIDER.start ? "a design choice" : `K, set in block ${ragNumber("post")}`;
  if (shown > k) {
    const first = k === 1 ? `The first passage (${why}), plus ${shown - 1} tied with it` : `The first ${k} (${why}), plus ${shown - k} tied with the ${ordinal(k)}`;
    return `${first}.`;
  }
  if (shown === 0) return filtered ? "No passage is left after the filters, so none is shown." : "No passage was ranked, so none is shown.";
  if (shown < k) {
    const few = filtered
      ? `${shown === 1 ? "passage is" : "passages are"} left after the filters`
      : `${shown === 1 ? "passage was" : "passages were"} ranked`;
    return `Only ${shown} ${few}, fewer than the ${k} the page shows (${why}).`;
  }
  return k === 1 ? `The first passage of the ranked list (${why}).` : `The first ${k} of the ranked list (${why}).`;
}

// Method + Limits của khối 05 cho câu tự gõ. Luật dấu: ADR-0038 D3 (câu có ít nhất một chữ có dấu, kể cả é, ç của tiếng
// Pháp → so khớp chỉ mục có dấu; không dấu → chỉ mục bỏ dấu)
export const TYPED_METHOD =
  "Runs BM25 alone, in your browser, with the chunking method, context sentence and k1 / b chosen on this page. A question with any diacritic is matched against passages as written; one without diacritics is matched against passages with diacritics removed.";

export const TYPED_LIMITS = [
  "Your typed text stays in your browser: nothing is sent to a server, and it is not added to the page address.",
  // Chỉ nói BM25 ĐỌC GÌ, không tóm tắt nó KHỚP GÌ (Thy chọn B 2026-12-01, sau trần 3 vòng review): câu "an English
  // question matches only English words…" sai 2 lần — vòng 2: `chunkTexts` nối câu ngữ cảnh (Haiku viết, đo 2026-12-01
  // không phân biệt hoa thường: 14 / 409 câu ngữ cảnh có từ chức năng tiếng Anh mà chữ đoạn không có); vòng 3: câu không
  // dấu so với chỉ mục bỏ dấu (ADR-0038 D3), "can I get a visa" ra 23 đoạn ở recursive 500 qua can / i / a ↔ cần / à.
  // Luật dấu đã có ở `TYPED_METHOD`. Bản dịch hiện ở khối 07, không phải "above" trong khối 05
  `BM25 searches the original text of each passage, plus its context sentence when that switch is on; it never searches the English translations shown in block ${ragNumber("passages")}.`,
  "Words are matched as Vietnamese syllables, without a list of stop words, so very common words such as “là” or “có” also count.",
] as const;
