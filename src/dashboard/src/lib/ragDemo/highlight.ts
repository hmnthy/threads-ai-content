// Từ khớp của BM25 trong chữ một đoạn — để trang tô sáng (ADR-0037 D4; RAG PR 3b, Thy chọn 2026-12-01: chỉ tô từ
// khớp, không bảng điểm góp từng từ). Dùng đúng bộ tách từ + luật dấu của engine (`tokenSpans`, `queryTerms`), nên một
// từ được tô ⇔ BM25 cộng điểm cho nó: đoạn có ít nhất một từ tô ⇔ điểm BM25 của đoạn > 0 (test đối chiếu với
// `searchBm25` ở tests/rag_demo/test_highlight.py).
import { foldToken, queryTerms, tokenSpans } from "./bm25.ts";

// Từ của mọi câu BM25 đã tìm, tách theo chế độ dấu của TỪNG câu (ADR-0038 D3; với expand / step-back mỗi câu con tự
// chọn chế độ — ADR-0041 Luật chung 4): câu có dấu khớp đúng chữ, câu không dấu khớp sau khi bỏ dấu.
export type QueryMatcher = { accented: ReadonlySet<string>; folded: ReadonlySet<string> };

export function queryMatcher(queries: readonly string[]): QueryMatcher {
  const accented = new Set<string>();
  const folded = new Set<string>();
  for (const text of queries) {
    const { mode, query } = queryTerms(text);
    for (const term of query) (mode === "accented" ? accented : folded).add(term);
  }
  return { accented, folded };
}

// Vị trí trong chữ GỐC (đơn vị UTF-16, `end` không tính), tăng dần, không chồng nhau.
export type Span = { start: number; end: number };

// `text` = chữ BM25 đọc: chữ gốc của đoạn, hoặc câu ngữ cảnh gốc của nó (hai phần cách nhau bằng xuống dòng trong
// `chunkTexts` nên không token nào vắt qua — tô riêng từng phần cho cùng kết quả). Chữ không lấy được vị trí
// (`tokenSpans` trả null) → không tô gì.
export function matchSpans(text: string, matcher: QueryMatcher): Span[] {
  const tokens = tokenSpans(text);
  if (tokens === null) return [];
  return tokens
    .filter(({ token }) => matcher.accented.has(token) || matcher.folded.has(foldToken(token)))
    .map(({ start, end }) => ({ start, end }));
}
