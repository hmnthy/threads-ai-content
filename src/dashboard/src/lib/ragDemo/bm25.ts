// BM25 của trang demo RAG, chạy trong trình duyệt (ADR-0037 D3, ADR-0038, ADR-0039).
// Chỉ import file cùng thư mục và chỉ dùng cú pháp TypeScript xoá được: test Python chạy đúng file này
// bằng `node --experimental-strip-types` để đối chiếu với `bm25s` (tests/rag_demo/).
import { rankBm25, slider } from "./rank.ts";
import type { RankedChunk } from "./rank.ts";

// Mặc định của Lucene BM25Similarity, SQLite FTS5 cố định cùng giá trị (nguồn trong ADR-0038).
export const BM25_K1 = 1.2;
export const BM25_B = 0.75;

// Ký tự đi kèm emoji thuộc nhóm dấu: không bỏ thì dính vào chữ đứng trước và làm câu không dấu bị coi là có dấu.
// Khung số (1️⃣) đổi thành khoảng trắng để từ dính sau nó không gộp vào số.
const EMOJI_KEYCAP = /\uFE0F?\u20E3/gu;
const EMOJI_STYLE_MARKS = /[\uFE00-\uFE0F]/gu;

// Số thập phân chỉ áp cho token toàn số; token phải mở đầu bằng chữ hoặc số.
const TOKEN_PATTERN = /\p{N}+(?:[.,]\p{N}+)+|[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu;

// Gộp 2 cách đặt dấu thanh ở cụm oa, oe, uy về dấu trên nguyên âm đầu (`tuỳ` = `tùy`), cùng chiều với
// `src/processing/text.py`, thêm cụm oe vì bài thật có "khỏe". Khác text.py: chỉ ở cuối token và không
// sau `q`, để giữ nguyên `hoàng`, `quý`, `poésie`.
const TONE_ON_LAST_VOWEL = /(?<!q)(?:o[àáảãạèéẻẽẹ]|u[ýỳỷỹỵ])$/u;
const TONE_ON_FIRST_VOWEL: Record<string, string> = {
  oà: "òa",
  oá: "óa",
  oả: "ỏa",
  oã: "õa",
  oạ: "ọa",
  oè: "òe",
  oé: "óe",
  oẻ: "ỏe",
  oẽ: "õe",
  oẹ: "ọe",
  uỳ: "ùy",
  uý: "úy",
  uỷ: "ủy",
  uỹ: "ũy",
  uỵ: "ụy",
};

function toneOnFirstVowel(token: string): string {
  return token.replace(TONE_ON_LAST_VOWEL, (cluster) => TONE_ON_FIRST_VOWEL[cluster] ?? cluster);
}

function normalizeCase(text: string): string {
  return text.normalize("NFC").toLowerCase().normalize("NFC");
}

// Token theo âm tiết, không stopword; giữ số như `1,0`; dấu gạch và dấu nháy tách token (ADR-0038 D3, ADR-0039 D4).
export function tokenize(text: string): string[] {
  const visible = text.replace(EMOJI_KEYCAP, " ").replace(EMOJI_STYLE_MARKS, "");
  const tokens = normalizeCase(visible).match(TOKEN_PATTERN) ?? [];
  return tokens.map(toneOnFirstVowel);
}

// Token kèm vị trí trong chữ GỐC (đơn vị UTF-16, `end` không tính) — để trang tô sáng từ khớp (ADR-0037 D4, RAG PR 3b).
// `tokenize` bỏ ký tự kèm emoji rồi chuẩn hoá cả chuỗi nên mất vị trí; ở đây chuẩn hoá từng cụm "một ký tự không phải
// dấu + các dấu theo sau" và nhớ cụm nào đến từ đâu. Nối các cụm phải ra đúng chuỗi `tokenize` thấy; chữ mà chuẩn hoá
// phụ thuộc cụm bên cạnh (jamo tiếng Hàn ghép 2 cụm, sigma cuối từ của tiếng Hy Lạp) → null: không có vị trí đáng tin,
// trang không tô gì thay vì tô lệch.
export type TokenSpan = { token: string; start: number; end: number };

const CLUSTER = /\P{M}\p{M}*|\p{M}+/gu;
const EMOJI_MARK = /[\uFE00-\uFE0F\u20E3]/u;

export function tokenSpans(text: string): TokenSpan[] | null {
  // Cùng 2 phép thay của `tokenize`: khung số → 1 dấu cách, dấu kiểu emoji → bỏ; `origin[i]` = vị trí gốc của ký tự i
  let visible = "";
  const origin: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const unit = text[i];
    if (unit === "\uFE0F" && text[i + 1] === "\u20E3") {
      visible += " ";
      origin.push(i);
      i += 1;
    } else if (unit === "\u20E3") {
      visible += " ";
      origin.push(i);
    } else if (unit < "\uFE00" || unit > "\uFE0F") {
      visible += unit;
      origin.push(i);
    }
  }
  origin.push(text.length);
  let normalized = "";
  const startOf: number[] = [];
  const endOf: number[] = [];
  for (const cluster of visible.matchAll(CLUSTER)) {
    const piece = normalizeCase(cluster[0]);
    for (let k = 0; k < piece.length; k += 1) {
      startOf.push(origin[cluster.index]);
      endOf.push(origin[cluster.index + cluster[0].length]);
    }
    normalized += piece;
  }
  if (normalized !== normalizeCase(visible)) return null;
  return [...normalized.matchAll(TOKEN_PATTERN)].map((match) => {
    let end = endOf[match.index + match[0].length - 1];
    // Dấu kiểu emoji / khung số ngay sau token thuộc cùng một hình với ký tự cuối (1️⃣): tô cả hình, không cắt đôi
    while (end < text.length && EMOJI_MARK.test(text[end])) end += 1;
    return { token: toneOnFirstVowel(match[0]), start: startOf[match.index], end };
  });
}

// `đ` không có dấu tách rời trong Unicode nên NFD không bỏ được, phải đổi tay.
export function foldToken(token: string): string {
  return token.replaceAll("đ", "d").normalize("NFD").replace(/\p{Mn}/gu, "").normalize("NFC");
}

export type Bm25Index = {
  termCounts: Map<string, number>[];
  docFrequency: Map<string, number>;
  lengths: number[];
  averageLength: number;
};

export function buildIndex(docs: string[][]): Bm25Index {
  const docFrequency = new Map<string, number>();
  const termCounts = docs.map((doc) => {
    const counts = new Map<string, number>();
    for (const term of doc) counts.set(term, (counts.get(term) ?? 0) + 1);
    for (const term of counts.keys()) docFrequency.set(term, (docFrequency.get(term) ?? 0) + 1);
    return counts;
  });
  const lengths = docs.map((doc) => doc.length);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  return {
    termCounts,
    docFrequency,
    lengths,
    averageLength: docs.length > 0 ? total / docs.length : 0,
  };
}

// IDF của Lucene: cộng 1 trong log nên luôn dương, từ có trong quá nửa số đoạn vẫn không âm.
export function inverseDocumentFrequency(docCount: number, docFrequency: number): number {
  return Math.log(1 + (docCount - docFrequency + 0.5) / (docFrequency + 0.5));
}

// Tham số BM25 từ thanh kéo (số nguyên phần trăm): 1 − b tính sẵn là (100 − i) / 100 (ADR-0041 Luật chung 5).
export type Bm25Params = { k1: number; b: number; oneMinusB: number };

export function bm25Params(k1Hundredths: number, bHundredths: number): Bm25Params {
  const b = slider(bHundredths);
  return { k1: slider(k1Hundredths, 0, 300).value, b: b.value, oneMinusB: b.complement };
}

// 2 thanh kéo của trang (RAG PR 3b, ADR-0038 D2): vị trí nguyên, giá trị = vị trí / 100. Khoảng + bước là lựa chọn
// thiết kế của ADR-0041 Luật chung 5 (k1 0–3, b 0–1, bước 0,05); `start` = vị trí của BM25_K1, BM25_B.
export const BM25_SLIDERS = {
  k1: { min: 0, max: 300, step: 5, start: 120 },
  b: { min: 0, max: 100, step: 5, start: 75 },
} as const;

// Vị trí thanh kéo của BM25_K1, BM25_B (test kiểm hai cách viết ra cùng số).
export const DEFAULT_BM25 = bm25Params(BM25_SLIDERS.k1.start, BM25_SLIDERS.b.start);

// Tử số không có (k1 + 1), bằng đúng điểm `bm25s` `method="lucene"` (ADR-0038 D1).
export function scoreDocs(index: Bm25Index, query: string[], params: Bm25Params): number[] {
  const docCount = index.termCounts.length;
  const { k1, b, oneMinusB } = params;
  return index.termCounts.map((counts, doc) => {
    const lengthNorm = oneMinusB + (b * index.lengths[doc]) / index.averageLength;
    return query.reduce((score, term) => {
      const frequency = counts.get(term);
      if (frequency === undefined) return score;
      const idf = inverseDocumentFrequency(docCount, index.docFrequency.get(term) ?? 0);
      return score + (idf * frequency) / (frequency + k1 * lengthNorm);
    }, 0);
  });
}

export type ChunkIndex = { accented: Bm25Index; folded: Bm25Index };

export function buildChunkIndex(chunks: string[]): ChunkIndex {
  const docs = chunks.map(tokenize);
  return {
    accented: buildIndex(docs),
    folded: buildIndex(docs.map((doc) => doc.map(foldToken))),
  };
}

export type Bm25Result = {
  mode: "accented" | "folded";
  query: string[];
  scores: number[]; // điểm thô của MỌI chunk trong kho (kể cả chunk bị lọc), chưa làm tròn
  ranked: RankedChunk[];
};

// Chế độ dấu + các từ BM25 thật sự đem so của một câu: câu có ít nhất một chữ có dấu so khớp bản có dấu, câu không dấu
// so khớp bản bỏ dấu (ADR-0038 D3). Một nguồn cho `searchBm25` và cho phần tô sáng từ khớp (`highlight.ts`).
export function queryTerms(question: string): { mode: "accented" | "folded"; query: string[] } {
  const tokens = tokenize(question);
  const accented = tokens.some((token) => foldToken(token) !== token);
  return { mode: accented ? "accented" : "folded", query: accented ? tokens : tokens.map(foldToken) };
}

// `candidates` = chunk còn lại sau lọc metadata: chỉ loại đoạn, IDF và độ dài trung bình vẫn của cả kho
// (ADR-0041, bảng từng bước).
export function searchBm25(
  index: ChunkIndex,
  question: string,
  params: Bm25Params = DEFAULT_BM25,
  candidates?: readonly number[],
): Bm25Result {
  const { mode, query } = queryTerms(question);
  const scores = scoreDocs(mode === "accented" ? index.accented : index.folded, query, params);
  return { mode, query, scores, ranked: rankBm25(scores, candidates) };
}
