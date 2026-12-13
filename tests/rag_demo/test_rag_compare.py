"""Khối 09 "Compare two settings (A/B)" của /rag-pipeline (`src/dashboard/src/lib/ragCompare.ts`).

RAG PR 4b commit 3. Chạy đúng file TypeScript của sản phẩm bằng node. Giá trị mong đợi viết tay
theo đặc tả (ADR-0041 đoạn "So A/B" + ADR-0042, bản phác Thy duyệt 2026-12-12), không đọc nhánh
từ chính hàm đang thử. Có ca nối dây: hai lần chạy `runPipeline` thật với 2 cách chia →
`abResult` phải đọc cách chia từ chính kết quả chạy (code-reviewer NIT 5 commit 2).
"""

import copy
from pathlib import Path
from typing import Any

from tests.rag_demo.demo_fixture import WAYS, make_demo
from tests.rag_demo.node_engine import run_driver

DRIVER = """
import { readFileSync } from "node:fs";
const dir = process.argv[2];
const ab = await import(dir + "../ragCompare.ts");
const demoFile = await import(dir + "demoFile.ts");
const retrieve = await import(dir + "retrieve.ts");
const pipeline = await import(dir + "pipeline.ts");
const cases = JSON.parse(readFileSync(process.argv[3], "utf8"));
function run(c) {
  if (c.fn === "abAnswer") return ab.abAnswer(c.args);
  const demo = demoFile.parseDemoFile(c.demo);
  if (c.fn === "settingRows") return ab.settingRows(demo, c.a, c.b);
  if (c.fn === "metadataValue") return ab.metadataValue(demo, c.selection);
  if (c.fn === "passageCountSpread") return ab.passageCountSpread(demo);
  // "ab": hai lần chạy engine thật trên cùng câu (cố định hoặc tự gõ), rồi mọi chữ của bảng A | B
  const question = demo.questions[0];
  const query = c.freeText !== undefined ? { freeText: c.freeText } : { question };
  const runs = [c.a, c.b].map((over) => {
    const config = { ...pipeline.DEFAULT_PIPELINE, ...over };
    const index = retrieve.buildWayIndex(demo, config.way, config.context);
    return pipeline.runPipeline(demo, index, query, config);
  });
  const result = ab.abResult(demo, c.freeText !== undefined ? null : question, runs[0], runs[1]);
  const gold = new Set(c.gold ?? []);
  return {
    verdict: result.verdict,
    ways: [result.a.way, result.b.way],
    passages: result.passages,
    outcome: [ab.abOutcome(result.a, 10), ab.abOutcome(result.b, 10)],
    remaining: runs.map((r) => ab.remainingText(r)),
    top: runs.map((r) => ab.topPassageText(demo, r, gold)),
  };
}
const out = cases.map((c) => {
  try {
    return { ok: run(c) };
  } catch (error) {
    return { error: error.name, message: error.message };
  }
});
console.log(JSON.stringify(out));
"""


def call(tmp_path: Path, cases: list[dict[str, Any]]) -> list[Any]:
    out = run_driver(tmp_path, DRIVER, cases)
    for result in out:
        assert "ok" in result, result
    return [result["ok"] for result in out]


def one(tmp_path: Path, case: dict[str, Any]) -> Any:
    return call(tmp_path, [case])[0]


# Lựa chọn của trang (giá trị KHÁC mặc định ở vài khoá để phân biệt), viết tay
BASE: dict[str, Any] = {
    "way": "recursive_500",
    "context": False,
    "transform": "none",
    "metadata": {"topics": [], "months": [], "parts": []},
    "retriever": "hybrid",
    "fusion": "rrf",
    "alpha": 50,
    "k1": 120,
    "b": 75,
    "rerank": "none",
    "topN": 20,
    "haikuFilter": False,
    "nearDuplicate": False,
    "threshold": 95,
    "mmr": False,
    "lambda": 50,
    "topK": 10,
}


def with_(**changes: Any) -> dict[str, Any]:
    return {**copy.deepcopy(BASE), **changes}


def rows(tmp_path: Path, a: dict[str, Any], b: dict[str, Any]) -> Any:
    return one(tmp_path, {"fn": "settingRows", "demo": make_demo(["a"]), "a": a, "b": b})


# --- Bảng cài đặt ---


def test_setting_rows_show_chunking_always_and_only_differing_settings(tmp_path: Path) -> None:
    got = rows(tmp_path, BASE, with_(k1=150, mmr=True))
    assert got["same"] is False
    assert got["rows"] == [
        {"label": "Chunking", "a": "Recursive 500", "b": "Recursive 500"},
        {"label": "BM25 k1", "a": "1.2", "b": "1.5"},
        {"label": "MMR", "a": "Off", "b": "On"},
        # λ chỉ chạy khi MMR bật: bên A "not used"
        {"label": "MMR λ", "a": "not used", "b": "0.5"},
    ]


def test_setting_rows_identical_settings_are_same(tmp_path: Path) -> None:
    got = rows(tmp_path, BASE, with_())
    assert got == {
        "same": True,
        "rows": [{"label": "Chunking", "a": "Recursive 500", "b": "Recursive 500"}],
    }


def test_setting_rows_unused_setting_difference_is_not_a_difference(tmp_path: Path) -> None:
    # α chỉ dùng ở Hybrid + weighted; cả hai bên RRF → α khác nhau không phải khác biệt. Tương tự
    # N khi không rerank, ngưỡng khi lọc gần trùng tắt, k1 / b ở Dense, câu ngữ cảnh ở "No chunking"
    cases = [
        (with_(alpha=80), with_(alpha=20)),
        (with_(topN=5), with_(topN=50)),
        (with_(threshold=60), with_(threshold=90)),
        (with_(retriever="dense", k1=0, b=0), with_(retriever="dense")),
        (with_(way="whole", context=True), with_(way="whole", context=False)),
    ]
    for a, b in cases:
        got = rows(tmp_path, a, b)
        assert got["same"] is True, (a, b, got)
        assert [row["label"] for row in got["rows"]] == ["Chunking"]


def test_setting_rows_used_setting_differences_show(tmp_path: Path) -> None:
    got = rows(
        tmp_path,
        with_(fusion="weighted", alpha=80, rerank="cross_encoder", topN=5),
        with_(fusion="weighted", alpha=20, rerank="cross_encoder", topN=50),
    )
    assert got["rows"][1:] == [
        {"label": "α (weighted fusion)", "a": "0.8", "b": "0.2"},
        {"label": "N (passages reranked)", "a": "5", "b": "50"},
    ]
    # đổi bộ tìm làm α / k1 thành "not used" ở một bên → hiện cả dòng đó
    got = rows(tmp_path, with_(fusion="weighted"), with_(retriever="dense"))
    assert [(r["label"], r["a"], r["b"]) for r in got["rows"][1:]] == [
        ("Retrieval", "Hybrid (both, fused)", "Dense (meaning)"),
        ("Fusion", "Weighted (by score)", "not used"),
        ("α (weighted fusion)", "0.5", "not used"),
        ("BM25 k1", "1.2", "not used"),
        ("BM25 b", "0.75", "not used"),
    ]


def test_setting_rows_different_chunking_and_context(tmp_path: Path) -> None:
    got = rows(tmp_path, with_(way="whole", context=True), with_(way="fixed_300", context=True))
    assert got["rows"] == [
        {"label": "Chunking", "a": "No chunking", "b": "Fixed 300"},
        {"label": "Context sentence", "a": "not used with No chunking", "b": "On"},
    ]


def test_metadata_value_is_order_insensitive(tmp_path: Path) -> None:
    demo = make_demo(["a"])
    demo["units"].append(
        {
            "id": "u2",
            "text": "y" * 20,
            "sha256": "",
            "month": "2026-11",
            "topic": {"id": "t9", "label_en": "Visa papers"},
            "posts": [{"id": "p2", "start": 0, "end": 20}],
        }
    )
    a = {
        "topics": [None, "t9"],
        "months": ["2026-11", "2026-10"],
        "parts": ["continuation", "opening"],
    }
    b = {
        "topics": ["t9", None],
        "months": ["2026-10", "2026-11"],
        "parts": ["opening", "continuation"],
    }
    got = call(
        tmp_path,
        [
            {"fn": "metadataValue", "demo": demo, "selection": a},
            {"fn": "metadataValue", "demo": demo, "selection": b},
            {"fn": "metadataValue", "demo": demo, "selection": BASE["metadata"]},
        ],
    )
    expected = (
        "Topic: Unclustered, Visa papers; Month: Oct 2026, Nov 2026; Part of the thread: "
        "Follow-up posts, "
        "Opening post"
    )
    assert got == [expected, expected, "None"]


def test_passage_count_spread_names_every_tied_method(tmp_path: Path) -> None:
    demo = make_demo(["a", "b", "c", "d"])

    def cut(way: str, n: int) -> None:
        # bớt đoạn của một cách chia: mảng cosine (tam giác trên) phải khớp số đoạn mới
        demo["ways"][way] = demo["ways"][way][:n]
        demo["cosine"][way] = [0.0] * (n * (n - 1) // 2)

    cut("whole", 1)
    cut("post", 2)
    got = one(tmp_path, {"fn": "passageCountSpread", "demo": demo})
    assert got == (
        "from 1 with No chunking to 4 with Fixed 300, Fixed 500, Fixed 800, Recursive 500, and "
        "Semantic"
    )
    for way in ["fixed_500", "fixed_800", "recursive_500", "semantic"]:
        cut(way, 3)
    got = one(tmp_path, {"fn": "passageCountSpread", "demo": demo})
    assert got == "from 1 with No chunking to 4 with Fixed 300"


# --- Câu trả lời ---


def answer(tmp_path: Path, **args: Any) -> str:
    base = {"pinned": True, "same": False, "typed": False, "questionNumber": 4, "ab": None}
    return str(one(tmp_path, {"fn": "abAnswer", "args": {**base, **args}}))


def side(main: dict[str, Any] | None, way: str = "post") -> dict[str, Any]:
    ans = None if main is None else {"main": main, "units": {}, "bm25Only": False}
    return {"answer": ans, "plan": {"status": "ok"}, "way": way}


def rk(start: int, end: int | None = None) -> dict[str, Any]:
    return {"kind": "rank", "from": start, "to": start if end is None else end}


def ab(
    v: dict[str, Any], a: dict[str, Any], b: dict[str, Any], passages: tuple[int, int] = (65, 19)
) -> dict[str, Any]:
    """Kết quả A/B dựng tay; `passages` = số đoạn của cách chia mỗi bên."""
    return {"verdict": v, "a": a, "b": b, "passages": {"a": passages[0], "b": passages[1]}}


def verdict(kind: str, **rest: Any) -> dict[str, Any]:
    return {"kind": kind, **rest}


def no_winner(reason: str, bm25_side: str | None = None) -> dict[str, Any]:
    return verdict("no-clear-winner", reason=reason, bm25OnlySide=bm25_side)


def test_answer_before_a_is_kept_and_when_settings_match(tmp_path: Path) -> None:
    assert answer(tmp_path, pinned=False) == (
        "Press “Keep current settings as A”, then change any setting in blocks 03 to 08: this "
        "block compares A with the page as it is then (B), on the same question."
    )
    result = ab(no_winner("overlap"), side(rk(2)), side(rk(2)))
    assert answer(tmp_path, same=True, ab=result) == (
        "A and B have the same settings, so they rank the same passages. Change any setting in "
        "blocks 03 to 08 to compare."
    )


def test_answer_every_verdict_branch(tmp_path: Path) -> None:
    nf = {"kind": "not-found"}
    filtered = {"kind": "filtered", "step": "near-duplicate"}
    cases: list[tuple[dict[str, Any], str]] = [
        (
            {"typed": True, "ab": ab(verdict("no-verdict"), side(None), side(None))},
            "A typed question has no fixed correct answer, so there is no winner. The table "
            "compares how many passages each side keeps and which passage comes first.",
        ),
        (
            {"questionNumber": 10, "ab": ab(verdict("no-verdict"), side(None), side(None))},
            "No content unit answers Q10, so there is no winner. The table compares how many "
            "passages each side keeps and which passage comes first; for this question, an empty "
            "list is the right result.",
        ),
        (
            {"ab": ab(no_winner("in-progress"), side(rk(1)), side(rk(1)))},
            "No clear winner: at least one side’s setup is still in progress, so it has no rank "
            "yet.",
        ),
        (
            {"ab": ab(no_winner("bm25-only", "B"), side(rk(1)), side(rk(1)))},
            "No clear winner: B used BM25 only, because the dense scores it needs are not in the "
            "demo file yet, while A used dense similarity. Set both sides to BM25 to compare the "
            "other settings alone.",
        ),
        (
            {"ab": ab(no_winner("unranked"), side(nf), side(filtered))},
            "No clear winner: neither side ranks the correct answer.",
        ),
        (
            {"ab": ab(no_winner("different-chunking"), side(rk(1)), side(rk(5)))},
            "No clear winner: A and B use different chunking methods (65 passages against 19), so "
            "a rank does not mean the same on both sides. Each side’s rank is in the table.",
        ),
        (
            {"ab": ab(no_winner("overlap"), side(rk(3)), side(rk(3)))},
            "No clear winner: both sides rank the correct answer at rank 3, a tie.",
        ),
        (
            {"ab": ab(no_winner("overlap"), side(rk(3, 4)), side(rk(4, 5)))},
            "No clear winner: A ranks the correct answer at rank 3–4 and B at rank 4–5, so both "
            "could be at rank 4.",
        ),
        (
            {
                "ab": ab(
                    verdict("winner", side="B", reason="lower-rank"), side(rk(7)), side(rk(2, 3))
                )
            },
            "B wins: it ranks the correct answer at rank 2–3, higher than A’s rank 7.",
        ),
        (
            {"ab": ab(verdict("winner", side="A", reason="only-ranked"), side(rk(12)), side(nf))},
            "A wins: it ranks the correct answer at rank 12, while for B it is not found (BM25 "
            "score 0).",
        ),
        (
            {
                "ab": ab(
                    verdict("winner", side="B", reason="only-ranked"), side(filtered), side(rk(4))
                )
            },
            "B wins: it ranks the correct answer at rank 4, while for A it is filtered out at: "
            "near-duplicate filter.",
        ),
    ]
    cases += [
        (
            {"ab": ab(no_winner("overlap"), side(rk(1, 3)), side(rk(2, 5)))},
            "No clear winner: A ranks the correct answer at rank 1–3 and B at rank 2–5, so both "
            "could be at rank 2–3.",
        ),
        (
            {"ab": ab(no_winner("different-chunking"), side(rk(1)), side(rk(1)), (1234, 7))},
            "No clear winner: A and B use different chunking methods (1,234 passages against 7), "
            "so a rank does not mean the same on both sides. Each side’s rank is in the table.",
        ),
        (
            {"ab": ab(no_winner("bm25-only", "A"), side(rk(1)), side(rk(1)))},
            "No clear winner: A used BM25 only, because the dense scores it needs are not in the "
            "demo file yet, while B used dense similarity. Set both sides to BM25 to compare the "
            "other settings alone.",
        ),
    ]
    for args, expected in cases:
        assert answer(tmp_path, **args) == expected, args


# --- Nối dây: engine thật, 2 lần chạy ---


def answered_demo() -> dict[str, Any]:
    """3 đoạn của bài "u1"; câu 1 trả lời bằng đoạn 0 ở mọi cách chia.

    BM25: chỉ đoạn 0 chứa "visa"."""
    demo = make_demo(["visa giay to", "nha o", "hoc tap"], question="visa", dense=[0.1, 0.9, 0.5])
    q = demo["questions"][0]
    q["rule"] = "single"
    q["gold_unit_ids"] = ["u1"]
    q["gold_chunks"] = {way: {"u1": [0]} for way in WAYS}
    demo["units"][0]["topic"] = {"id": "t1", "label_en": "Visa papers"}
    return demo


def test_ab_reads_each_side_chunking_from_its_own_run(tmp_path: Path) -> None:
    demo = answered_demo()
    bm25 = {"retriever": "bm25"}
    got = call(
        tmp_path,
        [
            # cùng hạng 1, khác cách chia → không phán (ADR-0042), không phải "overlap"
            {
                "fn": "ab",
                "demo": demo,
                "a": {**bm25, "way": "whole"},
                "b": {**bm25, "way": "post"},
                "gold": [0],
            },
            # cùng cách chia: BM25 hạng 1 thắng Dense (đoạn 0 có cosine thấp nhất → hạng 3)
            {
                "fn": "ab",
                "demo": demo,
                "a": {**bm25, "way": "post"},
                "b": {"retriever": "dense", "way": "post"},
            },
        ],
    )
    assert got[0]["ways"] == ["whole", "post"]
    # fixture: mọi cách chia cùng 3 đoạn
    assert got[0]["passages"] == {"a": 3, "b": 3}
    assert got[0]["verdict"] == no_winner("different-chunking")
    assert got[0]["outcome"] == ["rank 1, inside the top 10", "rank 1, inside the top 10"]
    # BM25 bỏ đoạn điểm 0: chỉ 1 đoạn còn lại; đoạn đầu = bài #1, có ★ khi chunk 0 là đáp án
    assert got[0]["remaining"] == ["1 passage", "1 passage"]
    assert got[0]["top"] == ["Content unit #1 · Visa papers · Oct 2026 · ★ correct answer"] * 2
    assert got[1]["verdict"] == verdict("winner", side="A", reason="lower-rank")
    assert got[1]["outcome"] == ["rank 1, inside the top 10", "rank 3, inside the top 10"]
    assert got[1]["remaining"] == ["1 passage", "3 passages"]


def test_ab_typed_question_has_no_verdict_and_empty_list_is_named(tmp_path: Path) -> None:
    demo = answered_demo()
    bm25 = {"retriever": "bm25", "way": "post"}
    got = one(tmp_path, {"fn": "ab", "demo": demo, "a": bm25, "b": bm25, "freeText": "khong co"})
    assert got["verdict"] == {"kind": "no-verdict"}
    assert got["outcome"] == ["no correct answer", "no correct answer"]
    assert got["remaining"] == ["0 passages", "0 passages"]
    assert got["top"] == ["none: the list is empty", "none: the list is empty"]


def test_ab_tied_top_passage_is_marked(tmp_path: Path) -> None:
    # Dense: đoạn 0 và 1 cùng cosine → hoà ở hạng 1–2
    demo = answered_demo()
    demo["questions"][0]["dense"] = [0.7, 0.7, 0.1]
    dense = {"retriever": "dense", "way": "post"}
    got = one(tmp_path, {"fn": "ab", "demo": demo, "a": dense, "b": dense, "gold": []})
    assert got["top"][0] == "Content unit #1 · Visa papers · Oct 2026 · tied, rank 1–2"
    assert got["outcome"][0] == "rank 1–2 (tied), inside the top 10"
    assert got["verdict"] == no_winner("overlap")
