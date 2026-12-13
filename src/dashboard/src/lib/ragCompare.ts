// Khối 09 "Compare two settings (A/B)" của /rag-pipeline (RAG PR 4b commit 3). Thy chọn 2026-12-12: nút "Keep current
// settings as A" chụp mọi lựa chọn trừ câu hỏi, B = trang hiện tại, hai bên chạy trên cùng một câu; bảng A | B chỉ các
// dòng cài đặt khác nhau (dòng cách chia luôn hiện — hợp đồng UI-0042-ab-different-chunking) + hạng đáp án, số đoạn
// trước top-K, đoạn đứng đầu. Phán quyết: `compareAB` (ADR-0041 mục "Hạng của đáp án", đoạn "So A/B" + ADR-0042).
// File thường, import tương đối có đuôi `.ts`: test chạy đúng file này bằng node. Chữ hiển thị là bản nháp, Thy duyệt.
import { WAYS } from "./ragDemo/demoFile.ts";
import type { DemoFile, Question, Way } from "./ragDemo/demoFile.ts";
import { compareAB, goldAnswer, listSummary } from "./ragDemo/answer.ts";
import type { Outcome, Side, Verdict } from "./ragDemo/answer.ts";
import type { MetadataSelection } from "./ragDemo/filters.ts";
import type { PipelineResult } from "./ragDemo/pipeline.ts";
import type { Rerank } from "./ragDemo/rerank.ts";
import type { Fusion, Retriever, Transform } from "./ragDemo/retrieve.ts";
import {
  FUSIONS_SHOWN,
  METADATA_FIELDS,
  monthText,
  outcomeText,
  PARTS_SHOWN,
  ragNumber,
  rankText,
  RERANKS_SHOWN,
  RETRIEVERS_SHOWN,
  sliderNumber,
  TRANSFORMS_SHOWN,
  usesBm25,
  WAYS_SHOWN,
} from "./ragPage.ts";

// Các lựa chọn A giữ (mọi khoá `Settings` của trang trừ câu hỏi / nguồn câu / chữ đã gõ). Kiểu cấu trúc: `Settings` của
// trang là kiểu cha, truyền thẳng được
export type AbSettings = {
  way: Way;
  context: boolean;
  transform: Transform;
  metadata: MetadataSelection;
  retriever: Retriever;
  fusion: Fusion;
  alpha: number; // vị trí thanh kéo, như trên trang
  k1: number;
  b: number;
  rerank: Rerank;
  topN: number;
  haikuFilter: boolean;
  nearDuplicate: boolean;
  threshold: number;
  mmr: boolean;
  lambda: number;
  topK: number;
};

// Lựa chọn không có tác dụng ở cấu hình này (VD α khi trộn RRF): ghi "not used" để hai bên chỉ khác nhau ở lựa chọn
// thật sự chạy — α khác nhau mà cả hai đều RRF thì không phải một dòng khác biệt
export const NOT_USED = "not used";
const ON_OFF = (on: boolean) => (on ? "On" : "Off");

export type SettingValue = { key: keyof AbSettings; label: string; value: string };

// Giá trị hiển thị của mọi lựa chọn, theo thứ tự pipeline (khối 03 → 08)
export function settingValues(demo: DemoFile, s: AbSettings): SettingValue[] {
  const hybrid = s.retriever === "hybrid";
  const bm25 = usesBm25(s.retriever);
  const reranking = s.rerank !== "none";
  return [
    { key: "way", label: "Chunking", value: WAYS_SHOWN[s.way].label },
    // `contextEffective`: ở "No chunking" đoạn đã là cả bài, công tắc không có tác dụng
    // Thy chọn 2026-12-13: ghi lý do "not used with No chunking" (dòng vẫn hiện khi chỉ đổi cách chia)
    {
      key: "context",
      label: "Context sentence",
      value: s.way === "whole" ? `${NOT_USED} with ${WAYS_SHOWN.whole.label}` : ON_OFF(s.context),
    },
    { key: "transform", label: "Question rewriting", value: TRANSFORMS_SHOWN[s.transform].label },
    { key: "metadata", label: "Metadata filter", value: metadataValue(demo, s.metadata) },
    { key: "retriever", label: "Retrieval", value: RETRIEVERS_SHOWN[s.retriever] },
    { key: "fusion", label: "Fusion", value: hybrid ? FUSIONS_SHOWN[s.fusion] : NOT_USED },
    { key: "alpha", label: "α (weighted fusion)", value: hybrid && s.fusion === "weighted" ? sliderNumber(s.alpha) : NOT_USED },
    { key: "k1", label: "BM25 k1", value: bm25 ? sliderNumber(s.k1) : NOT_USED },
    { key: "b", label: "BM25 b", value: bm25 ? sliderNumber(s.b) : NOT_USED },
    { key: "rerank", label: "Reranking", value: RERANKS_SHOWN[s.rerank] },
    { key: "topN", label: "N (passages reranked)", value: reranking ? String(s.topN) : NOT_USED },
    { key: "haikuFilter", label: "Haiku relevance filter", value: ON_OFF(s.haikuFilter) },
    { key: "nearDuplicate", label: "Near-duplicate filter", value: ON_OFF(s.nearDuplicate) },
    { key: "threshold", label: "Near-duplicate threshold", value: s.nearDuplicate ? sliderNumber(s.threshold) : NOT_USED },
    { key: "mmr", label: "MMR", value: ON_OFF(s.mmr) },
    { key: "lambda", label: "MMR λ", value: s.mmr ? sliderNumber(s.lambda) : NOT_USED },
    { key: "topK", label: "K (passages shown)", value: String(s.topK) },
  ];
}

// Bộ lọc metadata thành chữ: tên trường + giá trị đã chọn, sắp xếp cố định (thứ tự bấm không làm hai bên "khác nhau")
export function metadataValue(demo: DemoFile, selection: MetadataSelection): string {
  const topicName = (id: string | null) =>
    id === null ? "Unclustered" : (demo.units.find((unit) => unit.topic.id === id)?.topic.label_en ?? id);
  const fields = [
    { name: METADATA_FIELDS.topics, values: selection.topics.map(topicName).sort((a, b) => a.localeCompare(b, "en")) },
    { name: "Month", values: [...selection.months].sort().map(monthText) },
    { name: METADATA_FIELDS.parts, values: [...selection.parts].sort().map((part) => PARTS_SHOWN[part]) },
  ].filter((field) => field.values.length > 0);
  if (fields.length === 0) return "None";
  return fields.map((field) => `${field.name}: ${field.values.join(", ")}`).join("; ");
}

export type SettingRow = { label: string; a: string; b: string };

// Dòng cài đặt của bảng A | B: chỉ dòng khác nhau, riêng cách chia luôn hiện (UI-0042: bảng ghi cách chia mỗi bên).
// `same` = không lựa chọn nào khác nhau (kể cả cách chia)
export function settingRows(demo: DemoFile, a: AbSettings, b: AbSettings): { rows: SettingRow[]; same: boolean } {
  const va = settingValues(demo, a);
  const vb = settingValues(demo, b);
  const rows = va
    .map((entry, i) => ({ key: entry.key, label: entry.label, a: entry.value, b: vb[i].value }))
    .filter((row) => row.key === "way" || row.a !== row.b)
    .map(({ label, a: left, b: right }) => ({ label, a: left, b: right }));
  return { rows, same: va.every((entry, i) => entry.value === vb[i].value) };
}

// Một bên của phán quyết, dựng từ kết quả pipeline (cách chia + kế hoạch tìm đọc từ chính lần chạy, không truyền
// riêng — code-reviewer NIT 5 commit 2). `question` null = câu tự gõ: không đáp án chốt trước
export function sideOf(question: Question | null, result: PipelineResult): Side {
  return {
    answer: question === null ? null : goldAnswer(question, result),
    plan: result.retrieval.plan,
    way: result.way,
  };
}

// `passages` = số đoạn của cách chia mỗi bên (câu lý do khác cách chia ghi hai số này — Thy duyệt 2026-12-13)
export type AbResult = { verdict: Verdict; a: Side; b: Side; passages: { a: number; b: number } };

export function abResult(demo: DemoFile, question: Question | null, a: PipelineResult, b: PipelineResult): AbResult {
  const sideA = sideOf(question, a);
  const sideB = sideOf(question, b);
  return {
    verdict: compareAB(sideA, sideB),
    a: sideA,
    b: sideB,
    passages: { a: demo.ways[a.way].length, b: demo.ways[b.way].length },
  };
}

// Hạng của đáp án ở một bên, gọn cho ô bảng; "BM25 only" = "hybrid rơi về BM25" (ADR-0041 Luật chung 8)
export function abOutcome(side: Side, k: number): string {
  if (side.answer === null) return "no correct answer";
  const main = side.answer.main;
  const text = main.kind === "not-found" ? "not found (BM25 score 0)" : outcomeText(main, k);
  return side.answer.bm25Only ? `${text} · BM25 only` : text;
}

// Số đoạn còn lại TRƯỚC khi cắt top-K (ADR-0041 A/B luật 1)
export function remainingText(result: PipelineResult): string {
  const { remaining } = listSummary(result);
  if (remaining === null) return "in progress";
  return `${remaining.toLocaleString("en-US")} ${remaining === 1 ? "passage" : "passages"}`;
}

// Đoạn đứng đầu danh sách cuối: content unit (số # như bảng khối 02), topic tiếng Anh, tháng; nhãn hoà theo khoảng
// hạng của dòng hoặc "tied at this pick" của MMR (ADR-0041 A/B luật 1)
export function topPassageText(demo: DemoFile, result: PipelineResult, goldChunks: ReadonlySet<number>): string {
  const { remaining, top } = listSummary(result);
  if (remaining === null) return "in progress";
  if (top === null) return "none: the list is empty";
  const chunk = demo.ways[result.way][top.chunk];
  const number = demo.units.findIndex((unit) => unit.id === chunk.unit) + 1;
  const unit = demo.units[number - 1];
  const topic = unit.topic.id === null ? "Unclustered" : unit.topic.label_en;
  const marks = [
    goldChunks.has(top.chunk) ? "★ correct answer" : null,
    top.tiedFrom < top.tiedTo ? `tied, rank ${rankText(top.tiedFrom, top.tiedTo)}` : null,
    (top.tiedAtPick ?? 0) > 0 ? "tied at this pick" : null,
  ].filter((mark): mark is string => mark !== null);
  const base = `Content unit #${number} · ${topic} · ${monthText(unit.month)}`;
  return marks.length > 0 ? `${base} · ${marks.join(" · ")}` : base;
}

const RANK = (o: Outcome) => (o.kind === "rank" ? rankText(o.from, o.to) : "");

// Hạng chung của hai khoảng chồng nhau (chỉ gọi ở nhánh "overlap", nơi cả hai là hạng)
function common(a: Outcome, b: Outcome): string {
  if (a.kind !== "rank" || b.kind !== "rank") throw new Error("common rank needs two ranks");
  return rankText(Math.max(a.from, b.from), Math.min(a.to, b.to));
}

function missingText(o: Outcome): string {
  if (o.kind === "not-found") return "it is not found (BM25 score 0)";
  if (o.kind === "filtered") return `it is ${outcomeText(o, 0)}`;
  return "it has no rank";
}

// Câu trả lời của khối 09. `pinned` = đã có A; `same` = A và B cùng mọi lựa chọn; `typed` = câu tự gõ; `questionNumber`
// = số câu cố định (câu tự gõ không dùng). Mỗi nhánh của `Verdict` một câu (test viết tay từng nhánh)
export function abAnswer(args: {
  pinned: boolean;
  same: boolean;
  typed: boolean;
  questionNumber: number;
  ab: AbResult | null;
}): string {
  const settingsBlocks = `blocks ${ragNumber("chunking")} to ${ragNumber("post")}`;
  if (!args.pinned || args.ab === null) {
    return `Press “Keep current settings as A”, then change any setting in ${settingsBlocks}: this block compares A with the page as it is then (B), on the same question.`;
  }
  if (args.same) {
    return `A and B have the same settings, so they rank the same passages. Change any setting in ${settingsBlocks} to compare.`;
  }
  const { verdict, a, b, passages } = args.ab;
  switch (verdict.kind) {
    case "no-verdict":
      return args.typed
        ? "A typed question has no fixed correct answer, so there is no winner. The table compares how many passages each side keeps and which passage comes first."
        : `No content unit answers Q${args.questionNumber}, so there is no winner. The table compares how many passages each side keeps and which passage comes first; for this question, an empty list is the right result.`;
    case "no-clear-winner":
      switch (verdict.reason) {
        case "in-progress":
          return "No clear winner: at least one side’s setup is still in progress, so it has no rank yet.";
        case "bm25-only":
          // Review vòng 1 (chặn): hybrid rơi về BM25 vì thiếu dense của câu biến đổi HOẶC của đoạn kèm câu ngữ cảnh
          // (`retrievalPlan`, Luật chung 8) → câu nói chung, không gán một nguyên nhân; không "also" (bên rơi về không dùng dense)
          // Thy chọn 2026-12-13: nhãn "<bên đó> used BM25 only" như hợp đồng UI-0038-gold-definition; gọi tên bên kia
          return `No clear winner: ${verdict.bm25OnlySide} used BM25 only, because the dense scores it needs are not in the demo file yet, while ${verdict.bm25OnlySide === "A" ? "B" : "A"} used dense similarity. Set both sides to BM25 to compare the other settings alone.`;
        case "unranked":
          return "No clear winner: neither side ranks the correct answer.";
        case "different-chunking":
          // Thy duyệt 2026-12-13 thay câu nháp ADR-0042 ("cut the posts … different units": "units" lẫn với "content
          // unit", "No chunking" không cắt): số đoạn mỗi bên đọc từ file
          return `No clear winner: A and B use different chunking methods (${passages.a.toLocaleString("en-US")} passages against ${passages.b.toLocaleString("en-US")}), so a rank does not mean the same on both sides. Each side’s rank is in the table.`;
        case "overlap": {
          const ra = RANK(a.answer!.main);
          const rb = RANK(b.answer!.main);
          // Thy chọn 2026-12-13: có chữ "rank" + nêu hạng chung. Review vòng 1 (chặn): [3, 4] với [4, 5] chồng nhau nhưng
          // B không thể cao hơn A — chỉ "có thể cùng hạng" luôn đúng; hạng chung = [max đầu, min cuối] (khoảng chồng nhau
          // theo `overlaps` luôn khác rỗng)
          return ra === rb
            ? `No clear winner: both sides rank the correct answer at rank ${ra}, a tie.`
            : `No clear winner: A ranks the correct answer at rank ${ra} and B at rank ${rb}, so both could be at rank ${common(a.answer!.main, b.answer!.main)}.`;
        }
      }
      break;
    case "winner": {
      const win = verdict.side === "A" ? a : b;
      const lose = verdict.side === "A" ? b : a;
      const other = verdict.side === "A" ? "B" : "A";
      if (verdict.reason === "only-ranked") {
        return `${verdict.side} wins: it ranks the correct answer at rank ${RANK(win.answer!.main)}, while for ${other} ${missingText(lose.answer!.main)}.`;
      }
      return `${verdict.side} wins: it ranks the correct answer at rank ${RANK(win.answer!.main)}, higher than ${other}’s rank ${RANK(lose.answer!.main)}.`;
    }
  }
  throw new Error("unhandled A/B verdict");
}

// Số đoạn ít nhất / nhiều nhất qua các cách chia (luật 5 của Method: thang hạng khác nhau), đọc từ file, không chép số
// ADR-0042. Hoà thì kể mọi cách chia cùng số (đo 2026-12-12: Fixed 300 và Semantic cùng 102)
export function passageCountSpread(demo: DemoFile): string {
  const ways = WAYS.filter((way) => way in demo.ways);
  const size = (way: Way) => demo.ways[way].length;
  const end = (n: number) => {
    const names = ways.filter((way) => size(way) === n).map((way) => WAYS_SHOWN[way].label);
    const list = names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
    return `${n.toLocaleString("en-US")} with ${list}`;
  };
  const sizes = ways.map(size);
  return `from ${end(Math.min(...sizes))} to ${end(Math.max(...sizes))}`;
}
