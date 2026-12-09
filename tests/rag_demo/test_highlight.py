"""Tô sáng từ khớp của BM25 (ADR-0037 D4; RAG PR 3b): `tokenSpans` của `bm25.ts` + `highlight.ts`.

Chạy đúng file TypeScript của sản phẩm bằng node. Giá trị mong đợi viết tay: từ nào được tô ghi
bằng chính mẩu chữ gốc, không đọc từ engine. Hai phép đối chiếu độc lập: dãy token so với
`reference_tokens` (bản Python đi từng ký tự, tests/rag_demo/test_bm25_engine.py) và "đoạn có từ
được tô" so với danh sách BM25 của `retrieve`. Mọi câu là câu tự đặt, không dùng chữ của bài thật.
"""

import random
from pathlib import Path
from typing import Any

from tests.rag_demo.demo_fixture import make_demo_v3
from tests.rag_demo.node_engine import run_driver
from tests.rag_demo.test_bm25_engine import reference_tokens

DRIVER = """
import { readFileSync } from "node:fs";
const dir = process.argv[2];
const bm25 = await import(dir + "bm25.ts");
const highlight = await import(dir + "highlight.ts");
const demoFile = await import(dir + "demoFile.ts");
const retrieve = await import(dir + "retrieve.ts");
const cases = JSON.parse(readFileSync(process.argv[3], "utf8"));
const out = cases.map((c) => {
  if (c.op === "spans") return bm25.tokenSpans(c.text);
  if (c.op === "match") return highlight.matchSpans(c.text, highlight.queryMatcher(c.queries));
  // Như trang: từ của đúng các câu BM25 đã tìm; chữ BM25 đọc = chữ gốc + câu ngữ cảnh khi công
  // tắc có hiệu lực
  const demo = demoFile.parseDemoFile(c.demo);
  const config = { ...retrieve.DEFAULT_RETRIEVAL, retriever: "bm25", ...c.config };
  const index = retrieve.buildWayIndex(demo, config.way, config.context);
  const typed = c.freeText !== undefined;
  const query = typed ? { freeText: c.freeText } : { question: demo.questions[0] };
  const result = retrieve.retrieve(demo, index, query, config);
  const matcher = highlight.queryMatcher(result.bm25.subQueries.map((sub) => sub.text));
  const withContext = retrieve.contextEffective(config.way, config.context);
  const marked = [];
  demo.ways[config.way].forEach((chunk, id) => {
    const passage = demo.passages[chunk.passage];
    let marks = highlight.matchSpans(passage.text, matcher).length;
    if (withContext && passage.context !== null) {
      marks += highlight.matchSpans(passage.context, matcher).length;
    }
    if (marks > 0) marked.push(id);
  });
  return { found: result.list.map((row) => row.chunk).sort((a, b) => a - b), marked };
});
console.log(JSON.stringify(out));
"""


def run(tmp_path: Path, cases: list[dict[str, Any]]) -> list[Any]:
    return run_driver(tmp_path, DRIVER, cases)


def utf16_slice(text: str, start: int, end: int) -> str:
    """Cắt theo đơn vị UTF-16 như JavaScript (emoji ngoài BMP chiếm 2 đơn vị)."""
    return text.encode("utf-16-le")[2 * start : 2 * end].decode("utf-16-le")


def slices(text: str, spans: list[dict[str, Any]]) -> list[str]:
    return [utf16_slice(text, span["start"], span["end"]) for span in spans]


# (chữ gốc, token mong đợi, mẩu chữ gốc của từng token) — viết tay theo ADR-0038 D3 / ADR-0039 D4
SPAN_CASES: list[tuple[str, list[str], list[str]]] = [
    # hoa → thường, dấu thanh `uỳ` cuối token về nguyên âm đầu, dấu câu không thuộc token
    ("Xin chào, TUỲ bạn!", ["xin", "chào", "tùy", "bạn"], ["Xin", "chào", "TUỲ", "bạn"]),
    # khung số 1️⃣: token là "1", phần tô gồm cả 2 ký tự khung (không cắt đôi hình emoji)
    ("Mục 1\ufe0f\u20e3xong", ["mục", "1", "xong"], ["Mục", "1\ufe0f\u20e3", "xong"]),
    ("số 2⃣", ["số", "2"], ["số", "2⃣"]),
    # dấu kiểu emoji giữa 2 chữ bị bỏ → một token, vị trí vẫn phủ cả ký tự bị bỏ
    ("a️b c", ["ab", "c"], ["a️b", "c"]),
    # chữ gốc ở dạng tách dấu (NFD): token ở dạng ghép, vị trí theo chuỗi gốc dài hơn
    ("Việt Nam", ["việt", "nam"], ["Việt", "Nam"]),
    # số thập phân là một token; số dính chữ tách ở chỗ hết số
    ("giá 1,0 € và 2.5kg", ["giá", "1,0", "và", "2.5", "kg"], ["giá", "1,0", "và", "2.5", "kg"]),
    # emoji riêng của Threads (▓) dính chữ không thuộc token
    ("▓But đi làm▓", ["but", "đi", "làm"], ["But", "đi", "làm"]),
    # ký tự ngoài BMP đứng trước làm lệch vị trí UTF-16 so với điểm mã
    ("😀 học 🇫🇷 bổng", ["học", "bổng"], ["học", "bổng"]),
    # `oà` → `òa`, nhưng `uý` sau q giữ nguyên
    ("HOÀ quý", ["hòa", "quý"], ["HOÀ", "quý"]),
    ("", [], []),
    ("?! … —", [], []),
]


def test_token_spans_give_tokens_and_their_place_in_the_raw_text(tmp_path: Path) -> None:
    got = run(tmp_path, [{"op": "spans", "text": text} for text, _, _ in SPAN_CASES])
    for (text, tokens, pieces), spans in zip(SPAN_CASES, got, strict=True):
        assert [span["token"] for span in spans] == tokens, text
        assert slices(text, spans) == pieces, text
        # bản tham chiếu độc lập cho cùng dãy token
        assert reference_tokens(text) == tokens, text


def test_token_spans_refuse_text_whose_normalisation_depends_on_neighbours(tmp_path: Path) -> None:
    # Sigma cuối từ của tiếng Hy Lạp: cả từ hạ chữ ra "ς", một ký tự riêng ra "σ"; jamo tiếng Hàn:
    # 2 ký tự ghép thành 1 âm tiết khi chuẩn hoá. Vị trí không đáng tin → null, và không tô gì
    greek = "ΟΔΟΣ"
    jamo = "가"
    assert greek.lower() == "οδος"  # điều kiện của ca thử: sigma cuối từ khác sigma thường
    got = run(
        tmp_path,
        [
            {"op": "spans", "text": greek},
            {"op": "spans", "text": jamo},
            {"op": "match", "text": greek, "queries": [greek]},
        ],
    )
    assert got == [None, None, []]


ALPHABET = (
    list("aăâeêoôơuưyiAÂĐOÔUY bcdđhlmnqtQ  0123456789.,-'\n▓")
    + ["́", "̀", "̉", "̃", "̣", "̂"]  # dấu tách rời
    + ["️", "⃣", "️⃣", "😀", "🇫", "🇷", "à", "ỳ", "ý", "ệ", "é", "ç"]
)


def test_token_spans_match_the_reference_tokeniser_on_random_text(tmp_path: Path) -> None:
    rng = random.Random(20261208)
    texts = ["".join(rng.choice(ALPHABET) for _ in range(rng.randint(0, 40))) for _ in range(400)]
    got = run(tmp_path, [{"op": "spans", "text": text} for text in texts])
    checked = 0
    for text, spans in zip(texts, got, strict=True):
        assert spans is not None, repr(text)  # bảng chữ này không có ký tự phụ thuộc cụm bên cạnh
        assert [span["token"] for span in spans] == reference_tokens(text), repr(text)
        last = 0
        for span in spans:
            assert last <= span["start"] < span["end"], repr(text)
            last = span["end"]
            # mẩu chữ gốc ở vị trí đó, tách riêng, cho ra đúng token ấy
            piece = utf16_slice(text, span["start"], span["end"])
            assert reference_tokens(piece) == [span["token"]], (repr(text), repr(piece))
            checked += 1
        assert last <= len(text.encode("utf-16-le")) // 2, repr(text)
    assert checked > 1000  # ca thử không rỗng


TEXT = "Đi làm ở Pháp, di lam o Phap"


def test_match_spans_follow_the_diacritics_rule_of_each_query(tmp_path: Path) -> None:
    cases: list[tuple[str, list[str], list[str]]] = [
        # câu có dấu: khớp đúng chữ (không phân biệt hoa thường), không khớp bản không dấu
        (TEXT, ["đi làm"], ["Đi", "làm"]),
        # câu không dấu: khớp sau khi bỏ dấu, kể cả đ → d
        (TEXT, ["di lam"], ["Đi", "làm", "di", "lam"]),
        # luật áp cho CẢ CÂU, không cho từng từ: câu có một chữ có dấu thì từ không dấu "lam" của nó
        # cũng chỉ khớp đúng chữ "lam", không khớp "làm" (cách viết "theo từng từ" sẽ tô cả "làm")
        (TEXT, ["đi lam"], ["Đi", "lam"]),
        # nhiều câu, mỗi câu tự chọn chế độ dấu: "làm" khớp đúng chữ, "phap" khớp bỏ dấu
        (TEXT, ["làm", "phap"], ["làm", "Pháp", "Phap"]),
        # 2 cách đặt dấu thanh là một từ
        ("tuỳ bạn", ["tùy"], ["tuỳ"]),
        (TEXT, ["xyz"], []),
        (TEXT, ["?! …"], []),
        (TEXT, [], []),
    ]
    got = run(tmp_path, [{"op": "match", "text": t, "queries": q} for t, q, _ in cases])
    for (text, queries, pieces), spans in zip(cases, got, strict=True):
        assert slices(text, spans) == pieces, queries


PASSAGES = ["Đi làm ở Pháp", "di lam o Phap", "học bổng du học", "visa du lịch", "không liên quan"]
CONTEXTS = ["bối cảnh visa", None, "ngữ cảnh làm việc", None, None]


def test_a_passage_has_a_marked_word_exactly_when_bm25_ranks_it(tmp_path: Path) -> None:
    demo = make_demo_v3(
        PASSAGES,
        contexts=CONTEXTS,
        question="học",
        transforms={"expand": "visa", "multi_query": ["lam", "lịch"]},
    )
    cases: list[tuple[dict[str, Any], list[int]]] = [
        ({"freeText": "làm", "config": {"way": "post", "context": False}}, [0]),
        ({"freeText": "lam", "config": {"way": "post", "context": False}}, [0, 1]),
        ({"freeText": "visa", "config": {"way": "post", "context": False}}, [3]),
        ({"freeText": "xyz", "config": {"way": "post", "context": False}}, []),
        # câu có dấu chứa từ không dấu: "lam" chỉ khớp đoạn 1 ("di lam…"), không khớp "làm" (đoạn 0)
        ({"freeText": "học lam", "config": {"way": "post", "context": False}}, [1, 2]),
        # công tắc câu ngữ cảnh bật: từ trong câu ngữ cảnh cũng tính điểm và cũng được tô
        ({"freeText": "visa", "config": {"way": "post", "context": True}}, [0, 3]),
        ({"freeText": "làm", "config": {"way": "post", "context": True}}, [0, 2]),
        # "không chia": công tắc không có hiệu lực → câu ngữ cảnh không được đọc, không được tô
        ({"freeText": "visa", "config": {"way": "whole", "context": True}}, [3]),
        # câu cố định: không biến đổi → chỉ câu gốc; expand → câu gốc + câu mở rộng;
        # multi-query → chỉ 2 câu Haiku viết, mỗi câu một chế độ dấu ("lam" bỏ dấu, "lịch" có dấu)
        ({"config": {"way": "post", "context": False, "transform": "none"}}, [2]),
        ({"config": {"way": "post", "context": False, "transform": "expand"}}, [2, 3]),
        ({"config": {"way": "post", "context": False, "transform": "multi_query"}}, [0, 1, 3]),
    ]
    got = run(tmp_path, [{"op": "retrieved", "demo": demo, **case} for case, _ in cases])
    for (case, expected), result in zip(cases, got, strict=True):
        assert result["found"] == expected, case
        assert result["marked"] == expected, case
