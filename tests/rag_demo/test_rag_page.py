"""Hàm chữ / số của trang /rag-pipeline (`src/dashboard/src/lib/ragPage.ts`).

PR 2a (Thy chốt 2026-11-25). Chạy đúng file TypeScript của sản phẩm bằng node (như các test
engine). Giá trị mong đợi viết tay, không đọc từ chính hàm đang thử; `nonGoldKept` còn được đối
chiếu với bản Python `non_gold_kept` (một định nghĩa cho trang và bước dựng file).
"""

import copy
from pathlib import Path
from typing import Any

import pytest

from src.rag_demo.demo_file import non_gold_kept
from tests.rag_demo.demo_fixture import WAYS, make_demo, make_demo_v3
from tests.rag_demo.node_engine import run_driver

DRIVER = """
import { readFileSync } from "node:fs";
const dir = process.argv[2];
const page = await import(dir + "../ragPage.ts");
const demoFile = await import(dir + "demoFile.ts");
const cases = JSON.parse(readFileSync(process.argv[3], "utf8"));
const out = cases.map((c) => {
  if (c.fn === "nonGoldKept") return page.nonGoldKept(demoFile.parseDemoFile(c.demo), c.max);
  if (c.fn === "chunkStats") return page.chunkStats(demoFile.parseDemoFile(c.demo), c.way);
  if (c.fn === "cosineSpread") return page.cosineSpread(demoFile.parseDemoFile(c.demo), c.way);
  if (c.fn === "cosinePairs") return page.cosinePairs(demoFile.parseDemoFile(c.demo), c.way);
  if (c.fn === "pendingOf") return page.pendingOf(demoFile.parseDemoFile(c.demo));
  if (c.fn === "haikuLowPairs") return page.haikuLowPairs(demoFile.parseDemoFile(c.demo));
  if (c.fn === "stepMarks") return [...page.stepMarks(c.args[0])];
  if (c.fn === "mmrPicked") return [...page.mmrPicked(c.args[0])];
  if (["topicOptions", "monthOptions", "monthsSentence"].includes(c.fn)) {
    return page[c.fn](demoFile.parseDemoFile(c.demo));
  }
  if (c.const !== undefined) return page[c.const];
  if (c.fn === "contextCopy") {
    const copy = page.contextCopy(c.args[0]);
    return { ...copy, chunkingPoint: copy.chunkingPoint(c.args[1], c.args[2]) };
  }
  if (c.fn === "nearestPassages") {
    return page.nearestPassages(demoFile.parseDemoFile(c.demo), c.way, c.chunk, c.count);
  }
  if (c.fn === "honestExamples") {
    return page.honestExamples(demoFile.parseDemoFile(c.demo)).map((e) => [e.question, e.passage]);
  }
  return page[c.fn](...c.args);
});
process.stdout.write(JSON.stringify(out));
"""


def call(tmp_path: Path, cases: list[dict[str, Any]]) -> list[Any]:
    return run_driver(tmp_path, DRIVER, cases)


def test_quartiles_inclusive_method(tmp_path: Path) -> None:
    # statistics.quantiles([1, 2, 3, 4], n=4, method="inclusive") = [1.75, 2.5, 3.25];
    # đầu vào chưa sắp xếp
    got = call(
        tmp_path,
        [
            {"fn": "quartiles", "args": [[4, 1, 3, 2]]},
            {"fn": "quartiles", "args": [[7]]},
        ],
    )
    assert got[0] == {"q1": 1.75, "median": 2.5, "q3": 3.25}
    assert got[1] == {"q1": 7, "median": 7, "q3": 7}


def test_character_count_counts_code_points_not_utf16_units(tmp_path: Path) -> None:
    # 🇨🇵 = 2 điểm mã (4 đơn vị UTF-16): "🇨🇵a" có `.length` = 5 trong JS,
    # nhưng 3 ký tự như len() của Python
    got = call(tmp_path, [{"fn": "characterCount", "args": ["🇨🇵a"]}])
    assert got == [len("🇨🇵a")] == [3]


def test_show_emoji_spaces_glued_placeholders_and_names_flags(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "showEmoji", "args": ["▓But this"]},  # dính chữ sau → chèn 1 dấu cách
            {"fn": "showEmoji", "args": ["rice ▓) and"]},  # dính dấu câu cũng tách
            {"fn": "showEmoji", "args": ["end ▓ next"]},  # đã có dấu cách → không nhân đôi
            {"fn": "showEmoji", "args": ["▓▓x"]},  # 2 emoji liền nhau → chỉ tách trước chữ
            {"fn": "showEmoji", "args": ["the end▓"]},
            {"fn": "showEmoji", "args": ["France 🇨🇵 and 🇫🇷!"]},
            {"fn": "showEmoji", "args": ["Hanoi 🇻🇳"]},  # cờ khác → nhãn chung
            {"fn": "showEmoji", "args": ["no placeholder"]},
        ],
    )
    assert got == [
        "[emoji] But this",
        "rice [emoji] ) and",
        "end [emoji] next",
        "[emoji][emoji] x",
        "the end[emoji]",
        "France [French flag] and [French flag]!",
        "Hanoi [flag]",
        "no placeholder",
    ]


def test_score_text_haiku_is_a_whole_number(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "scoreText", "args": [3, "haiku", False]},
            {"fn": "scoreText", "args": [0, "haiku", False]},
            # dòng "not reranked" giữ điểm của bước trước → 6 chữ số
            {"fn": "scoreText", "args": [0.0163934426, "haiku", True]},
            {"fn": "scoreText", "args": [-2.5, "cross_encoder", False]},
            {"fn": "scoreText", "args": [3, "none", False]},
        ],
    )
    assert got == ["3", "0", "0.016393", "-2.500000", "3.000000"]


def test_outcome_text_every_kind_and_the_k_boundary(tmp_path: Path) -> None:
    rank = {"kind": "rank"}
    got = call(
        tmp_path,
        [
            {"fn": "outcomeText", "args": [{**rank, "from": 3, "to": 3}, 10]},
            {"fn": "outcomeText", "args": [{**rank, "from": 10, "to": 10}, 10]},
            {"fn": "outcomeText", "args": [{**rank, "from": 11, "to": 11}, 10]},
            # khoảng hoà vắt mốc K → tính là trong top-K khi đầu khoảng ≤ K (ADR-0041)
            {"fn": "outcomeText", "args": [{**rank, "from": 9, "to": 12}, 10]},
            {"fn": "outcomeText", "args": [{"kind": "not-found"}, 10]},
            {"fn": "outcomeText", "args": [{"kind": "filtered", "step": "haiku-filter"}, 10]},
            {"fn": "outcomeText", "args": [{"kind": "filtered", "step": "near-duplicate"}, 10]},
            {"fn": "outcomeText", "args": [{"kind": "filtered", "step": "metadata"}, 10]},
            {"fn": "outcomeText", "args": [{"kind": "in-progress"}, 10]},
        ],
    )
    assert got == [
        "rank 3, inside the top 10",
        "rank 10, inside the top 10",
        "rank 11 (outside top 10)",
        "rank 9–12 (tied), inside the top 10",
        "not found: BM25 gives it a score of 0, because it shares no word with the question",
        "filtered out at: Haiku relevance filter",
        "filtered out at: near-duplicate filter",
        "filtered out at: metadata filter",
        "in progress",
    ]


def _question(rule: str, number: int = 4, spans: dict[str, Any] | None = None) -> dict[str, Any]:
    return {"number": number, "rule": rule, "gold_spans": spans or {}, "gold_unit_ids": []}


def test_answer_sentence_is_grammatical_for_every_outcome(tmp_path: Path) -> None:
    one = _question("single")
    both = _question("both")

    def sentence(question: dict[str, Any], main: dict[str, Any] | None) -> dict[str, Any]:
        return {
            "fn": "answerSentence",
            "args": [question, None if main is None else {"main": main}, 10],
        }

    got = call(
        tmp_path,
        [
            sentence(one, {"kind": "rank", "from": 2, "to": 2}),
            sentence(both, {"kind": "rank", "from": 14, "to": 14}),
            sentence(one, {"kind": "not-found"}),
            sentence(both, {"kind": "not-found"}),
            sentence(one, {"kind": "filtered", "step": "near-duplicate"}),
            sentence(one, {"kind": "in-progress"}),
            sentence(_question("none", number=10), None),
        ],
    )
    assert got == [
        "The correct answer is at rank 2, inside the top 10.",
        "The answer needs 2 content units; the later one to appear is at rank 14 (outside top 10).",
        "The correct answer is not found: BM25 gives it a score of 0, "
        "because it shares no word with the question.",
        "The answer needs 2 content units; the later one to appear is not found: "
        "BM25 gives it a score of 0, because it shares no word with the question.",
        "The correct answer was removed by the near-duplicate filter.",
        "The correct answer cannot be ranked yet: this setup is in progress.",
        "No content unit answers Q10, so there is no correct passage to rank. "
        "The list shows what retrieval returns anyway: the top passage is only the closest match.",
    ]
    # nhánh cũ ghép "is at" với câu not-found → "is at not found" (lỗi reviewer 2026-11-12)
    assert not any("at not found" in s for s in got)


def test_answer_sentence_not_found_names_what_was_searched(tmp_path: Path) -> None:
    # RAG PR 3b (code-reviewer vòng 1): luật máy ADR0037-searched-text không miễn ragPage.ts nữa, và
    # nhánh not-found của `answerSentence` phải đổi theo trục — viết cứng lại "the question" thì đỏ
    one = _question("single")
    got = call(
        tmp_path,
        [
            {"fn": "answerSentence", "args": [one, {"main": {"kind": "not-found"}}, 10, s]}
            for s in ["queries", "question"]
        ],
    )
    assert got == [
        "The correct answer is not found: BM25 gives it a score of 0, because it shares no word "
        "with any of the queries searched (block 06).",
        "The correct answer is not found: BM25 gives it a score of 0, because it shares no word "
        "with the question.",
    ]


def test_typed_limits_say_bm25_reads_the_original_text_not_the_translation(tmp_path: Path) -> None:
    # copy + ux-reviewer vòng 1: placeholder từng mời gõ tiếng Anh; BM25 chỉ đọc chữ gốc
    # (`chunkTexts`)
    placeholder, limits = call(
        tmp_path, [{"const": "TYPED_PLACEHOLDER"}, {"const": "TYPED_LIMITS"}]
    )
    assert "English" not in placeholder
    # Lỗi bắt lần 2 (code + copy-reviewer vòng 2): câu "BM25 đọc gì" phải khớp `chunkTexts` — chữ
    # gốc cộng câu ngữ cảnh khi bật, không bản dịch (hiện ở khối 07)
    line = next(line for line in limits if "English translations" in line)
    assert "plus its context sentence when that switch is on" in line
    assert "never searches the English translations shown in block 07" in line
    assert "the posts themselves use" not in line
    # Lỗi vòng 3 (code + copy-reviewer): câu không dấu so với chỉ mục bỏ dấu, "can" khớp "cần" →
    # không được tóm tắt "an English question matches only …" (Thy chọn bỏ câu đó 2026-12-01)
    assert "matches only" not in line and "An English question" not in line


def test_shown_note_counts_singular_plural_zero_and_ties(tmp_path: Path) -> None:
    # Thy cho sửa ngay 2026-12-01: câu tự gõ hay ra 0 / 1 đoạn ("Only 1 passages were ranked")
    got = call(tmp_path, [{"fn": "shownNote", "args": [n, 10]} for n in [0, 1, 7, 10, 12]])
    assert got == [
        "No passage was ranked, so none is shown.",
        "Only 1 passage was ranked, fewer than the 10 the page shows (a design choice).",
        "Only 7 passages were ranked, fewer than the 10 the page shows (a design choice).",
        "The first 10 of the ranked list (a design choice).",
        "The first 10 (a design choice), plus 2 tied with the 10th.",
    ]


def test_shown_note_says_filters_left_the_list_short(tmp_path: Path) -> None:
    # Khối 08 khi bộ lọc đã bỏ đoạn: 65 đoạn được xếp hạng, lọc Haiku bỏ 62 → không viết
    # "Only 3 passages were ranked" (đo trên trang 2026-12-10, Q1 recursive 500)
    got = call(tmp_path, [{"fn": "shownNote", "args": [n, 10, True]} for n in [0, 1, 3, 10]])
    assert got == [
        "No passage is left after the filters, so none is shown.",
        "Only 1 passage is left after the filters, fewer than the 10 the page shows "
        "(a design choice).",
        "Only 3 passages are left after the filters, fewer than the 10 the page shows "
        "(a design choice).",
        "The first 10 of the ranked list (a design choice).",
    ]


def test_shown_note_names_a_k_the_viewer_set(tmp_path: Path) -> None:
    # Review vòng 1 commit 2: K khác mặc định 10 là người xem kéo ở khối 08;
    # K = 1 không in "first 1" / "1th"
    got = call(
        tmp_path,
        [
            {"fn": "shownNote", "args": [1, 1]},
            {"fn": "shownNote", "args": [3, 1]},
            {"fn": "shownNote", "args": [4, 2]},
            {"fn": "shownNote", "args": [20, 20]},
            {"fn": "shownNote", "args": [7, 20]},
        ],
    )
    assert got == [
        "The first passage of the ranked list (K, set in block 08).",
        "The first passage (K, set in block 08), plus 2 tied with it.",
        "The first 2 (K, set in block 08), plus 2 tied with the 2nd.",
        "The first 20 of the ranked list (K, set in block 08).",
        "Only 7 passages were ranked, fewer than the 20 the page shows (K, set in block 08).",
    ]


def test_ordinal_suffixes(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [{"fn": "ordinal", "args": [n]} for n in [1, 2, 3, 4, 11, 12, 13, 20, 21, 22, 50, 111]],
    )
    assert got == [
        "1st",
        "2nd",
        "3rd",
        "4th",
        "11th",
        "12th",
        "13th",
        "20th",
        "21st",
        "22nd",
        "50th",
        "111th",
    ]


def test_gold_rank_note_by_question_rule(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "goldRankNote", "args": [_question("none"), 10]},
            {"fn": "goldRankNote", "args": [_question("both"), 10]},
            {"fn": "goldRankNote", "args": [_question("single", spans={"u1": [[0, 5]]}), 10]},
            {"fn": "goldRankNote", "args": [_question("single"), 7]},
        ],
    )
    assert got == [
        "This question has no answer in the content units.",
        "The answer needs 2 content units: this is the rank of the one found later "
        "(each counted at its best-ranked passage), before the top-10 cut.",
        "Rank of the best-ranked passage that contains part of the answering text, "
        "before the top-10 cut.",
        "Rank of the best-ranked passage from the answering content unit, before the top-7 cut.",
    ]


def _scored_demo() -> dict[str, Any]:
    """2 câu hỏi × 4 đoạn.

    Câu 1: đáp án = đoạn 1 ở cách chia "whole", đoạn 0 ở mọi cách khác (đáp án gộp qua mọi cách
    chia → đoạn 0 và 1); Haiku chấm 3, 2, 3, 1 → ngoài đáp án giữ đoạn 2 (điểm 3).
    Câu 2: không đáp án, chấm 2, 0, 3, 2."""
    demo = make_demo(["a", "b", "c", "d"])
    first = demo["questions"][0]
    first["rule"] = "single"
    first["gold_unit_ids"] = ["u1"]
    first["gold_chunks"] = {way: {"u1": [0]} for way in WAYS}
    first["gold_chunks"]["whole"] = {"u1": [1]}

    def llm(scores: list[int]) -> list[dict[str, Any]]:
        return [
            {"score": s, "quote": None, "quote_en": None, "quote_dropped": None} for s in scores
        ]

    first["llm"] = llm([3, 2, 3, 1])
    second = copy.deepcopy(first)
    second.update(number=2, rule="none", gold_unit_ids=[], gold_chunks={way: {} for way in WAYS})
    second["llm"] = llm([2, 0, 3, 2])
    demo["questions"] = [first, second]
    return demo


def test_non_gold_kept_denominator_is_pairs_outside_the_answers(tmp_path: Path) -> None:
    demo = _scored_demo()
    [got] = call(tmp_path, [{"fn": "nonGoldKept", "demo": demo, "max": 3}])
    # câu 1: ngoài đáp án = đoạn 2, 3 → giữ 1 (đoạn 2, điểm 3);
    # câu 2: cả 4 đoạn → giữ 3 (một ở điểm 3)
    assert got == {"total": 4, "top": 2, "pairs": 2 + 4, "allPairs": 2 * 4}
    # một định nghĩa với bản Python mà bước dựng file dùng
    assert got["total"] == sum(non_gold_kept(demo).values())


# Khoá của 2 ví dụ (`HONEST_EXAMPLES` trong ragPage.ts) — viết tay ở đây, không đọc từ code đang thử
UNIT_55 = "18153699859548704"
UNIT_52 = "18645332647003724"


def _example_demo(
    *,
    score_2: int = 2,
    score_7: int = 2,
    gold_7: bool = False,
    unit_55: str = UNIT_55,
    text_52: str = "Có trên Amazon. Lượt đánh giá cỡ này chỉ có thể là cây bút quốc dân.",
) -> dict[str, Any]:
    """Đủ 56 đoạn để chạm 2 cặp cố định (câu 2 · đoạn 55, câu 7 · đoạn 52).

    Đoạn 55 thuộc bài `unit_55`, đoạn 52 thuộc bài UNIT_52; câu tự đặt, chỉ mang mẩu chữ neo."""
    demo = make_demo([f"t{i}" for i in range(56)])
    base_unit = demo["units"][0]
    for uid in {unit_55, UNIT_52} - {"u1"}:
        demo["units"].append(
            {
                **copy.deepcopy(base_unit),
                "id": uid,
                "posts": [{"id": f"p{uid}", "start": 0, "end": 20}],
            }
        )
    for index, uid, text in (
        (55, unit_55, "Chợ có đồ marque của Gant, Tommy kiểu déstockage."),
        (52, UNIT_52, text_52),
    ):
        demo["passages"][index].update(unit=uid, text=text, en=text)
        for way in WAYS:
            demo["ways"][way][index]["unit"] = uid
    base = demo["questions"][0]
    questions = []
    for number, passage, score in ((2, 55, score_2), (7, 52, score_7)):
        q = copy.deepcopy(base)
        q["number"] = number
        q["llm"] = [dict(cell) for cell in base["llm"]]
        q["llm"][passage] = {**q["llm"][passage], "score": score}
        questions.append(q)
    if gold_7:
        questions[1].update(rule="single", gold_unit_ids=[UNIT_52])
        questions[1]["gold_chunks"] = {way: {UNIT_52: [52]} for way in WAYS}
    demo["questions"] = questions
    return demo


def test_honest_examples_keep_only_pairs_that_still_match_their_key(tmp_path: Path) -> None:
    cases = [
        _example_demo(score_7=3),
        _example_demo(score_2=1),  # câu 2 chấm 1 < mức giữ → bỏ
        _example_demo(gold_7=True),  # đoạn 52 nay là đáp án câu 7 → bỏ
        # file dựng lại: đoạn số 55 nay thuộc bài khác (vẫn được giữ, ngoài đáp án) → bỏ
        _example_demo(unit_55="u1"),
        # đoạn 52 vẫn đúng bài nhưng không còn mẩu chữ neo → bỏ
        _example_demo(text_52="Một đoạn khác của cùng bài."),
        make_demo(["only"]),  # không có câu 2 / 7 → không ví dụ nào
    ]
    got = call(tmp_path, [{"fn": "honestExamples", "demo": demo} for demo in cases])
    assert got == [[[2, 55], [7, 52]], [[7, 52]], [[2, 55]], [[7, 52]], [[2, 55]], []]


def test_example_count_words_follow_how_many_examples_are_shown(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "examplesHeading", "args": [2, 43]},
            {"fn": "examplesHeading", "args": [1, 43]},
            {"fn": "examplesHeading", "args": [2, 1043]},
            {"fn": "examplesPointer", "args": [2]},
            {"fn": "examplesPointer", "args": [1]},
            {"fn": "examplesPointer", "args": [0]},
        ],
    )
    assert got == [
        "Two of the 43 extra “partly answers”",
        "One of the 43 extra “partly answers”",
        "Two of the 1,043 extra “partly answers”",
        " (real examples below)",
        " (a real example below)",
        "",
    ]


def _chunking_demo() -> dict[str, Any]:
    """4 đoạn dài 2, 3, 4, 8 ký tự (đoạn 1 có cờ: 3 điểm mã nhưng 5 đơn vị UTF-16), đoạn 1 và 3
    có câu ngữ cảnh. Cách "post" dùng cả 4; "whole" chỉ đoạn 3; "semantic" không có đoạn nào."""
    demo = make_demo(["ab", "🇨🇵a", "abcd", "abcdefgh"], contexts=[None, "c1", None, "c3"])
    demo["ways"]["whole"] = [{"id": 0, "unit": "u1", "start": 0, "end": 8, "passage": 3}]
    demo["cosine"]["whole"] = []
    demo["ways"]["semantic"] = []
    demo["cosine"]["semantic"] = []
    return demo


def test_chunk_stats_counts_code_points_per_way(tmp_path: Path) -> None:
    demo = _chunking_demo()
    got = call(
        tmp_path,
        [{"fn": "chunkStats", "demo": demo, "way": way} for way in ("post", "whole", "semantic")],
    )
    # statistics.quantiles([2, 3, 4, 8], n=4, method="inclusive") = [2.75, 3.5, 5.0];
    # độ dài cờ = 3, không 5
    assert got[0] == {
        "count": 4,
        "withContext": 2,
        "lengths": {"q1": 2.75, "median": 3.5, "q3": 5, "min": 2, "max": 8},
    }
    # chỉ đoạn của cách đang hỏi: "whole" có 1 đoạn (đoạn 3, có câu ngữ cảnh)
    assert got[1] == {
        "count": 1,
        "withContext": 1,
        "lengths": {"q1": 8, "median": 8, "q3": 8, "min": 8, "max": 8},
    }
    # cách chia rỗng: không in median của tập rỗng (trang hiện "—")
    assert got[2] == {"count": 0, "withContext": 0, "lengths": None}


def test_unit_passages_note_follows_the_passages_shown(tmp_path: Path) -> None:
    # code-reviewer PR 2b vòng 1: bài chỉ có 1 đoạn = cả bài (vd bài #13) không có câu ngữ cảnh
    # nào — câu "each passage with its context sentence" sai ở ca 0 đoạn có câu
    got = call(
        tmp_path,
        [
            {"fn": "unitPassagesNote", "args": ["recursive_500", False, 3, 3]},
            {"fn": "unitPassagesNote", "args": ["recursive_500", True, 3, 3]},
            {"fn": "unitPassagesNote", "args": ["recursive_500", True, 0, 1]},
            {"fn": "unitPassagesNote", "args": ["semantic", True, 2, 3]},
            # số ít: động từ + đại từ theo số đoạn có câu (NIT PR 2b "1 of the N passages are")
            {"fn": "unitPassagesNote", "args": ["fixed_300", True, 1, 3]},
            {"fn": "unitPassagesNote", "args": ["fixed_300", True, 1, 1]},
            # "No chunking" không cắt gì → không viết "Cut with No chunking"
            {"fn": "unitPassagesNote", "args": ["whole", False, 0, 1]},
        ],
    )
    assert got == [
        "Cut with Recursive 500.",
        "Cut with Recursive 500; all 3 passages have a context sentence, shown above them.",
        "Cut with Recursive 500. This content unit stays one passage, the whole unit, "
        "so it has no context sentence.",
        "Cut with Semantic; 2 of 3 passages have a context sentence, shown above them.",
        "Cut with Fixed 300; 1 of 3 passages has a context sentence, shown above it.",
        "Cut with Fixed 300; its one passage has a context sentence, shown above it.",
        "Kept whole with No chunking.",
    ]


def test_chunking_answer_does_not_say_no_chunking_cuts(tmp_path: Path) -> None:
    # 3 reviewer PR 2b: "No chunking cuts the 19 content units into …" tự mâu thuẫn
    got = call(
        tmp_path,
        [
            {"fn": "chunkingAnswer", "args": ["whole", 19, 19, 1277]},
            {"fn": "chunkingAnswer", "args": ["fixed_300", 19, 102, 290.6]},
            {"fn": "chunkingAnswer", "args": ["semantic", 19, 1102, 182.5]},
            {"fn": "chunkingAnswer", "args": ["post", 19, 0, None]},
        ],
    )
    assert got == [
        "No chunking keeps the 19 content units whole: 19 passages, "
        "with a median length of 1,277 characters.",
        "Fixed 300 cuts the 19 content units into 102 passages, "
        "with a median length of 291 characters.",
        "Semantic cuts the 19 content units into 1,102 passages, "
        "with a median length of 183 characters.",
        "One per post gives no passages.",
    ]


def test_ranked_note_follows_the_list_actually_ranked(tmp_path: Path) -> None:
    # Hybrid rơi về BM25 → `rankedBy` trả "bm25" → ghi chú của BM25,
    # không câu "dense similarity ranks every passage"
    got = call(
        tmp_path,
        [
            {"fn": "rankedNote", "args": ["bm25"]},
            {"fn": "rankedNote", "args": ["dense"]},
            {"fn": "rankedNote", "args": ["hybrid"]},
        ],
    )
    assert got[0] == "BM25 leaves out passages that share no word with the question."
    assert got[1] == "Dense similarity ranks every passage."
    assert got[2].startswith("Hybrid ranks every passage")
    assert "BM25 leaves out" not in got[2]


def _cosine_demo() -> dict[str, Any]:
    """4 đoạn; cosine của cách "post" theo cặp (0,1) (0,2) (0,3) (1,2) (1,3) (2,3), tam giác trên
    theo hàng; cặp (0,2) và (2,3) cùng 0.5 (hoà). Cách "whole" chỉ 1 đoạn: không có cặp nào."""
    demo = make_demo(["a", "b", "c", "d"])
    demo["cosine"]["post"] = [0.1, 0.5, 0.3, 0.9, 0.2, 0.5]
    demo["ways"]["whole"] = [{"id": 0, "unit": "u1", "start": 0, "end": 1, "passage": 0}]
    demo["cosine"]["whole"] = []
    return demo


def test_cosine_spread_reads_the_upper_triangle(tmp_path: Path) -> None:
    demo = _cosine_demo()
    got = call(
        tmp_path,
        [{"fn": "cosineSpread", "demo": demo, "way": way} for way in ("post", "whole")],
    )
    # 6 giá trị đã sắp: 0.1 0.2 0.3 0.5 0.5 0.9 → quantiles inclusive = [0.225, 0.4, 0.5]
    assert got[0]["pairs"] == 6
    assert got[0]["q1"] == pytest.approx(0.225)
    assert got[0]["median"] == pytest.approx(0.4)
    assert got[0]["q3"] == pytest.approx(0.5)
    # thấp nhất = cặp (0,1), cao nhất = cặp (1,2): vị trí đúng trong tam giác trên
    assert got[0]["low"] == {"value": 0.1, "a": 0, "b": 1}
    assert got[0]["high"] == {"value": 0.9, "a": 1, "b": 2}
    # 1 đoạn: không có cặp → null (trang không in median của tập rỗng)
    assert got[1] is None


def test_nearest_passages_sort_by_cosine_then_passage_order(tmp_path: Path) -> None:
    demo = _cosine_demo()
    got = call(
        tmp_path,
        [
            {"fn": "nearestPassages", "demo": demo, "way": "post", "chunk": 0, "count": 2},
            # đoạn 2: với 0 = 0.5, với 1 = 0.9, với 3 = 0.5 → hoà 0.5 giữa đoạn 0 và 3: đoạn 0 trước
            {"fn": "nearestPassages", "demo": demo, "way": "post", "chunk": 2, "count": 3},
            {"fn": "nearestPassages", "demo": demo, "way": "whole", "chunk": 0, "count": 5},
            {"fn": "cosineText", "args": [0.693652]},
        ],
    )
    assert got[0] == [{"chunk": 2, "cosine": 0.5}, {"chunk": 3, "cosine": 0.3}]
    assert got[1] == [
        {"chunk": 1, "cosine": 0.9},
        {"chunk": 0, "cosine": 0.5},
        {"chunk": 3, "cosine": 0.5},
    ]
    assert got[2] == []
    assert got[3] == "0.694"


def test_cosine_pairs_sort_highest_first_and_ties_by_row_order(tmp_path: Path) -> None:
    # bảng "Show as table" của heatmap: cặp (0,2) và (2,3) cùng 0.5 → (0,2) trước (hàng nhỏ hơn)
    demo = _cosine_demo()
    got = call(
        tmp_path,
        [
            {"fn": "cosinePairs", "demo": demo, "way": "post"},
            {"fn": "cosinePairs", "demo": demo, "way": "whole"},
        ],
    )
    assert got[0] == [
        {"value": 0.9, "a": 1, "b": 2},
        {"value": 0.5, "a": 0, "b": 2},
        {"value": 0.5, "a": 2, "b": 3},
        {"value": 0.3, "a": 0, "b": 3},
        {"value": 0.2, "a": 1, "b": 3},
        {"value": 0.1, "a": 0, "b": 1},
    ]
    assert got[1] == []


def test_ranked_by_names_bm25_only_when_hybrid_falls_back(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "rankedBy", "args": ["hybrid", "bm25-only"]},
            {"fn": "rankedBy", "args": ["hybrid", "ok"]},
            {"fn": "rankedBy", "args": ["dense", "in-progress"]},
            {"fn": "rankedBy", "args": ["dense", "ok"]},
            {"fn": "rankedBy", "args": ["bm25", "ok"]},
        ],
    )
    assert got == ["bm25", "hybrid", "dense", "dense", "bm25"]


def test_score_label_names_the_merged_rrf_score(tmp_path: Path) -> None:
    # 4 reviewer RAG PR 3a vòng 1 (lỗi chặn): BM25 / Dense + cách biến đổi qua bước gộp → điểm của
    # dòng là tổng RRF của các câu con, không phải điểm BM25 hay cosine
    got = call(
        tmp_path,
        [
            {"fn": "scoreName", "args": ["bm25", "none", False, None]},
            {"fn": "scoreName", "args": ["bm25", "none", False, 2]},
            {"fn": "scoreName", "args": ["dense", "none", False, 3]},
            {"fn": "scoreName", "args": ["dense", "none", False, 1]},
            {"fn": "scoreName", "args": ["hybrid", "none", False, 3]},
            # đã rerank: nhãn theo bước rerank, kể cả khi có gộp
            {"fn": "scoreName", "args": ["dense", "cross_encoder", False, 3]},
            # dòng "not reranked" giữ điểm của bước tìm (đã gộp)
            {"fn": "scoreName", "args": ["bm25", "haiku", True, 2]},
        ],
    )
    assert got == [
        "BM25 score",
        "BM25, merged over 2 queries (RRF)",
        "cosine, merged over 3 queries (RRF)",
        "cosine, merged over 1 query (RRF)",
        "RRF score",
        "cross-encoder logit",
        "BM25, merged over 2 queries (RRF)",
    ]


def test_ranked_note_names_the_queries_when_the_question_is_rewritten(tmp_path: Path) -> None:
    # RAG PR 3b: tham số thứ 2 là trục "nguồn câu hỏi" (`Searched`), không còn true / false
    got = call(
        tmp_path,
        [
            {"fn": "rankedNote", "args": ["bm25", "queries"]},
            {"fn": "rankedNote", "args": ["hybrid", "queries"]},
            {"fn": "rankedNote", "args": ["bm25", "question"]},
            {"fn": "rankedNote", "args": ["bm25", "typed"]},
        ],
    )
    assert got[0] == (
        "BM25 leaves out passages that share no word with any of the queries searched (block 06)."
    )
    assert got[1].endswith("share a word with any of the queries searched (block 06).")
    assert got[2] == "BM25 leaves out passages that share no word with the question."
    assert got[3] == "BM25 leaves out passages that share no word with your question."


def test_searched_axis_picks_typed_then_rewritten_then_question(tmp_path: Path) -> None:
    # Câu tự gõ luôn là "typed" (khối 06 tắt với câu tự gõ), câu cố định có biến đổi là "queries"
    got = call(
        tmp_path,
        [
            {"fn": "searchedOf", "args": [True, "none"]},
            {"fn": "searchedOf", "args": [True, "expand"]},
            {"fn": "searchedOf", "args": [False, "none"]},
            {"fn": "searchedOf", "args": [False, "hyde"]},
            {"fn": "emptyListSentence", "args": ["typed"]},
            {"fn": "emptyListSentence", "args": ["queries"]},
            {"fn": "outcomeText", "args": [{"kind": "not-found"}, 10, "queries"]},
        ],
    )
    assert got[:4] == ["typed", "typed", "question", "queries"]
    assert got[4] == "No passage shares a word with your question, so BM25 returns nothing."
    assert got[5] == (
        "No passage shares a word with any of the queries searched (block 06), "
        "so BM25 returns nothing."
    )
    assert got[6] == (
        "not found: BM25 gives it a score of 0, because it shares no word with any of the "
        "queries searched (block 06)"
    )


def test_typed_question_copy_has_no_verdict_and_counts_passages(tmp_path: Path) -> None:
    # ADR-0041 "Hạng của đáp án" mục 1: câu tự gõ không phán quyết; số đoạn đúng số ít / nhiều
    verdict = (
        "A typed question has no correct answer fixed in advance, so the page gives no verdict."
    )
    got = call(
        tmp_path,
        [
            {"fn": "typedPassagesAnswer", "args": ["", 0]},
            {"fn": "typedPassagesAnswer", "args": ["chủ nhà", 0]},
            {"fn": "typedPassagesAnswer", "args": ["chủ nhà", 1]},
            {"fn": "typedPassagesAnswer", "args": ["chủ nhà", 1234]},
            {"fn": "typedQuestionAnswer", "args": [""]},
            {"fn": "typedTransformAnswer", "args": ["chủ nhà"]},
            {"const": "TYPED_MAX"},
        ],
    )
    assert got[0] == "Type a question in block 05 to see what BM25 returns."
    assert got[1] == (
        f"No passage shares a word with your question, so BM25 returns nothing. {verdict}"
    )
    assert got[2] == f"BM25 ranks the 1 passage that shares a word with your question. {verdict}"
    assert got[3] == (
        f"BM25 ranks the 1,234 passages that share a word with your question. {verdict}"
    )
    assert got[4] == "Type a question in the box above, or pick one of the fixed questions."
    assert got[5] == "Your question is searched as it is: one query, your own text."
    assert got[6] == 200


def test_typed_off_reason_names_each_step_and_the_fixed_count(tmp_path: Path) -> None:
    # Hợp đồng UI-0037-free-query-bm25-only: lựa chọn bị tắt vẫn hiện, kèm một câu vì sao (chỉ tính
    # sẵn cho câu hỏi cố định); số câu cố định lấy từ file (truyền 7, không viết cứng 10)
    got = call(
        tmp_path,
        [
            {"fn": "typedOffReason", "args": [step, 7]}
            for step in ["retrieval", "transform", "rerank"]
        ],
    )
    assert got[0].startswith("A typed question runs BM25 only: dense similarity needs")
    assert got[1].startswith("A typed question is searched as it is: Claude Haiku wrote")
    assert got[2].startswith("A typed question is not reranked: the cross-encoder and Claude Haiku")
    assert all(text.endswith("for the 7 fixed questions only.") for text in got)


FORMAT_2 = {"context": True, "transformed": True}
FORMAT_3 = {"context": False, "transformed": False}
# Dấu hiệu một câu nêu ngoại lệ ADR-0039 D2 (đoạn trùng cả bài không có câu ngữ cảnh)
EXCEPTION_MARKERS = (
    "whole content unit",
    "that has one",
    "has a context sentence",
    "is not the whole",
)


def test_pending_parts_follow_the_file_being_read(tmp_path: Path) -> None:
    # RAG PR 3a: định dạng 2 (bản trên Blob tới lần publish kế tiếp) còn 2 mục chờ, định dạng 3
    # không mục nào — chữ "not computed yet" chỉ được hiện khi file đang đọc còn mục đó
    got = call(
        tmp_path,
        [
            {"fn": "pendingOf", "demo": make_demo(["a", "b"])},
            {"fn": "pendingOf", "demo": make_demo_v3(["a", "b"])},
        ],
    )
    assert got == [FORMAT_2, FORMAT_3]


def test_every_context_sentence_text_states_the_whole_unit_exception(tmp_path: Path) -> None:
    """Thy chọn 2026-11-27 (lỗi lặp lần 4 "hứa câu ngữ cảnh cho mọi đoạn"): kiểm theo cấu trúc
    thay cho regex nới theo từng cách viết — mọi câu của `contextCopy` / `embeddingMethodText` nói
    tới câu ngữ cảnh phải nêu ngoại lệ đoạn trùng cả bài (ADR-0039 D2), ở cả 2 định dạng file.
    Nhãn chữ gốc chỉ hiện trên đoạn CÓ câu nên được miễn."""
    copies = call(
        tmp_path,
        [{"fn": "contextCopy", "args": [p, 2, 65]} for p in (FORMAT_2, FORMAT_3)]
        + [{"fn": "embeddingMethodText", "args": ["m", p]} for p in (FORMAT_2, FORMAT_3)],
    )
    # MỌI câu của contextCopy (định dạng 2: 5 câu khác null, định dạng 3: 6), không lọc theo
    # từ khoá — cách viết mới ("context-sentence switch", "has one") cũng phải nêu ngoại lệ
    texts = [t for c in copies[:2] for k, t in c.items() if k != "originalLabel" and t]
    # embeddingMethodText định dạng 3 nhắc câu ngữ cảnh; định dạng 2 không nhắc
    assert "context sentence" not in copies[2]
    texts.append(copies[3])
    assert len(texts) == 12
    for text in texts:
        assert any(marker in text for marker in EXCEPTION_MARKERS), text


def test_context_sentence_copy_follows_the_file_and_every_retriever(tmp_path: Path) -> None:
    v2, v3 = call(
        tmp_path, [{"fn": "contextCopy", "args": [p, 1, 65]} for p in (FORMAT_2, FORMAT_3)]
    )
    assert v2["switchOn"].endswith(
        "For now only BM25 reads the two as one text: dense similarity for passages with their "
        "context sentence is not computed yet."
    )
    assert v3["switchOn"].endswith("BM25 and dense similarity both read the two as one text.")
    assert v2["denseMethod"] is None and "keeps its own vector" in v3["denseMethod"]
    # chú giải + nhãn không gắn câu ngữ cảnh với riêng một bộ tìm (lỗi chặn PR 3a commit 2)
    for c in (v2, v3):
        for text in (c["legend"], c["originalLabel"]):
            assert "bm25" not in text.casefold() and "dense" not in text.casefold()
    # số ít khi chỉ 1 đoạn trùng cả bài
    assert v3["chunkingPoint"] == (
        "on. BM25 and dense similarity both read each passage that has one together with it; "
        "1 of the 65 passages is a whole content unit and has none."
    )
    assert v2["chunkingPoint"].startswith("on. BM25 reads each passage that has one")


def test_embedding_method_lists_what_was_embedded_for_each_format(tmp_path: Path) -> None:
    v2, v3 = call(
        tmp_path,
        [{"fn": "embeddingMethodText", "args": ["model-x", p]} for p in (FORMAT_2, FORMAT_3)],
    )
    head = (
        "Every passage of every chunking method, and every question, was sent once to OpenAI "
        "model-x through its API before the demo was published."
    )
    tail = (
        " The vectors themselves are not in the demo file; only the cosines computed from them are."
    )
    assert v2 == head + tail
    assert v3 == (
        head + " The same was done for each passage that has a context sentence, read with it as "
        "one text, and for each text Claude Haiku wrote from a question (rewrites, expansions, "
        "other phrasings, sub-questions, broader questions, HyDE posts)." + tail
    )


def test_in_progress_text_names_the_part_still_missing(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "inProgressText", "args": ["dense", {"context": True, "transformed": False}]},
            {"fn": "inProgressText", "args": ["dense", {"context": False, "transformed": True}]},
            {"fn": "inProgressText", "args": ["hybrid", {"context": True, "transformed": True}]},
        ],
    )
    assert got[0] == (
        "In progress: dense similarity for passages with their context sentence is not computed "
        "yet, so this setup has no ranking. To see one, turn the context sentence off, or choose "
        "BM25."
    )
    assert got[1] == (
        "In progress: dense similarity for rewritten questions is not computed yet, so this setup "
        "has no ranking. To see one, choose No rewrite, or choose BM25."
    )
    assert got[2] == (
        "In progress — showing BM25 only: dense similarity for rewritten questions and for "
        "passages with their context sentence is not computed yet, so Hybrid ranks by BM25 alone."
    )


def test_sub_query_rows_follow_the_engine_order_with_english(tmp_path: Path) -> None:
    question = {
        "number": 3,
        "text": "gốc",
        "english": "original",
        "transforms": {
            "rewrite": "viết",
            "rewrite_en": "rw",
            "expand": "mở",
            "expand_en": "ex",
            "hyde": "giả",
            "hyde_en": "hy",
            "multi_query": ["m1", "m2", "m3"],
            "multi_query_en": ["M1", "M2", "M3"],
            "decompose": ["d1", "d2"],
            "decompose_en": ["D1", "D2"],
            "step_back": "rộng",
            "step_back_en": "sb",
        },
    }
    names = ["none", "rewrite", "expand", "hyde", "multi_query", "decompose", "step_back"]
    got = call(tmp_path, [{"fn": "subQueryRows", "args": [question, t]} for t in names])
    rows = [[(r["text"], r["english"], r["written"]) for r in out] for out in got]
    original = ("gốc", "original", "question")
    assert rows == [
        [original],
        [("viết", "rw", "haiku")],
        [original, ("mở", "ex", "haiku")],
        [("giả", "hy", "haiku")],
        [("m1", "M1", "haiku"), ("m2", "M2", "haiku"), ("m3", "M3", "haiku")],
        [("d1", "D1", "haiku"), ("d2", "D2", "haiku")],
        [original, ("rộng", "sb", "haiku")],
    ]


def test_transform_answer_counts_the_real_queries(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "transformAnswer", "args": [1, "none", 1, 0]},
            {"fn": "transformAnswer", "args": [1, "hyde", 1, 1]},
            {"fn": "transformAnswer", "args": [2, "expand", 2, 1]},
            {"fn": "transformAnswer", "args": [3, "decompose", 3, 3]},
            # decompose 1 câu con vẫn qua bước gộp (Luật chung 4)
            {"fn": "transformAnswer", "args": [4, "decompose", 1, 1]},
        ],
    )
    assert got == [
        "Q1 is searched as it is: one query, the original question.",
        "Q1 is replaced by one query that Claude Haiku wrote.",
        "Q2 is searched as 2 queries: the original question and one that Claude Haiku wrote; "
        "their lists are merged by rank.",
        "Q3 is searched as 3 queries, all written by Claude Haiku; their lists are merged by rank.",
        "Q4 is searched as 1 query, written by Claude Haiku; its one list still goes through the "
        "merge by rank.",
    ]


def test_pipeline_answer_skips_statuses_without_steps(tmp_path: Path) -> None:
    # RAG PR 3a: bước 7 lên trang → không còn bước "later"; câu cũ sẽ ra "0 is planned…"
    steps = [{"status": s} for s in ["on-page"] * 4 + ["fixed"] * 3 + ["left-out"] * 2]
    one_each = [{"status": s} for s in ["on-page", "fixed", "later", "left-out"]]
    got = call(
        tmp_path,
        [
            {"fn": "pipelineAnswer", "args": [steps]},
            {"fn": "pipelineAnswer", "args": [one_each]},
        ],
    )
    assert got == [
        "Of the 9 steps, 4 can be changed here, 3 are fixed and 2 are left out: the demo ranks "
        "passages and writes no answer.",
        "Of the 4 steps, 1 can be changed here, 1 is fixed, 1 is planned for a later version and 1 "
        "is left out: the demo ranks passages and writes no answer.",
    ]


def test_slider_number_shows_the_decimal_of_each_position(tmp_path: Path) -> None:
    # RAG PR 3b: số hiện cạnh thanh kéo k1 / b = vị trí / 100, không đuôi 0 thừa, không lỗi dấu phẩy
    # động (0,05; 1,45 viết tay)
    positions = [0, 5, 75, 100, 120, 145, 295, 300]
    got = call(tmp_path, [{"fn": "sliderNumber", "args": [p]} for p in positions])
    assert got == ["0", "0.05", "0.75", "1", "1.2", "1.45", "2.95", "3"]


def test_bm25_sliders_show_only_when_bm25_takes_part(tmp_path: Path) -> None:
    got = call(tmp_path, [{"fn": "usesBm25", "args": [r]} for r in ["bm25", "dense", "hybrid"]])
    assert got == [True, False, True]


def test_bm25_slider_copy_states_defaults_meaning_and_measured_effect(tmp_path: Path) -> None:
    # Hợp đồng UI-0038-bm25-controls: mỗi thanh có nghĩa bằng lời thường + mặc định + nguồn + một
    # câu tác động. Số tác động = số đo 2026-12-01 (viết tay, đo bằng script, không đọc từ hàm)
    labels, note, limits, method = call(
        tmp_path,
        [
            {"const": "BM25_SLIDER_LABELS"},
            {"const": "BM25_SLIDER_NOTE"},
            {"const": "BM25_SLIDER_LIMITS"},
            {"const": "BM25_PARAMS_METHOD"},
        ],
    )
    # Nhãn cùng chiều với thanh kéo (review vòng 1: "how fast … stop" đọc ngược chiều k1)
    assert labels == {
        "k1": "k1: how long repeats of a word keep adding score",
        "b": "b: how much passage length counts",
    }
    assert "k1 = 1.2 and b = 0.75" in note and "Lucene" in note
    assert "seldom moves the correct answer" in note
    # Mẫu số của hạng đáp án = 9 câu có đáp án × 1.281 vị trí (câu cũ ghi "10 questions")
    assert len(limits) == 2
    assert "1,281 slider positions (61 × 21" in limits[0] and "design choice" in limits[0]
    for fact in [
        "9 questions that have a correct answer",
        "4% to 13% of the 11,529",
        "at most 12 ranks",
    ]:
        assert fact in limits[1]
    assert "all 10 questions, the order of the first 5 passages changed in 41% to 82%" in limits[1]
    # k1 = 0: tử và mẫu cùng thành f → b hết tác dụng; b nâng đoạn ngắn, không chỉ phạt đoạn dài
    assert "b then has no effect" in method
    assert "longer than average lose score and shorter ones gain" in method


def test_bm25_formula_line_says_as_set_above_only_when_sliders_show(tmp_path: Path) -> None:
    # Review vòng 1 (lỗi chặn): chọn Dense thì thanh kéo ẩn, dòng công thức không được trỏ "above"
    got = call(
        tmp_path,
        [{"fn": "bm25ParamsLine", "args": [125, 100, r]} for r in ["bm25", "hybrid", "dense"]],
    )
    tail = (
        "Lucene’s defaults are 1.2 and 0.75; Lucene’s form, without the (k_1 + 1) factor, "
        "which does not change the order)"
    )
    assert got[0] == got[1] == f"k_1 = 1.25, b = 1 (as set with the sliders above; {tail}"
    assert got[2] == (
        f"k_1 = 1.25, b = 1 (kept from the sliders, which appear with BM25 or Hybrid; {tail}"
    )


def part(text: str, match: bool = False) -> dict[str, Any]:
    return {"text": text, "match": match}


def test_marked_parts_cut_the_raw_text_and_show_placeholders_like_show_emoji(
    tmp_path: Path,
) -> None:
    # RAG PR 3b commit 3: vị trí từ khớp tính trên chữ GỐC; trang hiện chữ qua `showEmoji`. Cắt rồi
    # mới đổi từng mảnh phải ra đúng chữ `showEmoji` cho cả chuỗi — kể cả dấu cách chèn sau "▓"
    # dính chữ khi chữ dính đó nằm ở mảnh kế tiếp. Vị trí theo đơn vị UTF-16 (cờ = 4 đơn vị)
    cases: list[tuple[str, list[dict[str, int]], list[dict[str, Any]]]] = [
        (
            "▓But đi làm",
            [{"start": 1, "end": 4}, {"start": 8, "end": 11}],
            [part("[emoji] "), part("But", True), part(" đi "), part("làm", True)],
        ),
        ("a▓ b", [{"start": 3, "end": 4}], [part("a[emoji] "), part("b", True)]),
        ("🇫🇷 Pháp", [{"start": 5, "end": 9}], [part("[French flag] "), part("Pháp", True)]),
        # từ khớp đứng đầu và cuối chuỗi: không sinh mảnh rỗng
        ("đi▓", [{"start": 0, "end": 2}], [part("đi", True), part("[emoji]")]),
        ("xin chào", [{"start": 4, "end": 8}], [part("xin "), part("chào", True)]),
        ("không khớp ▓x", [], [part("không khớp [emoji] x")]),
        ("", [], []),
    ]
    got = call(
        tmp_path,
        [{"fn": "markedParts", "args": [text, spans]} for text, spans, _ in cases]
        + [{"fn": "showEmoji", "args": [text]} for text, _, _ in cases],
    )
    for i, (text, _, expected) in enumerate(cases):
        assert got[i] == expected, text
        assert "".join(p["text"] for p in got[i]) == got[len(cases) + i], text


def test_match_legend_says_what_was_matched_and_why_dense_marks_nothing(tmp_path: Path) -> None:
    # Thy chọn 2026-12-01: Dense không tô + một câu lý do. Câu nói khớp với CÁI GÌ theo trục
    # `Searched`. Tham số 3 = có câu tìm ở chế độ bỏ dấu (Q1, câu mở trang, là câu không dấu);
    # tham số 4 = có dòng đang hiện không mang từ tô nào (chỉ khi Hybrid trộn thêm danh sách dense);
    # tham số 5 = công tắc câu ngữ cảnh có hiệu lực
    got = call(
        tmp_path,
        [
            {"fn": "matchLegend", "args": ["bm25", "question", False, False, False]},
            {"fn": "matchLegend", "args": ["bm25", "queries", False, False, False]},
            {"fn": "matchLegend", "args": ["bm25", "typed", False, False, False]},
            {"fn": "matchLegend", "args": ["bm25", "question", True, False, False]},
            {"fn": "matchLegend", "args": ["bm25", "queries", True, False, False]},
            {"fn": "matchLegend", "args": ["bm25", "typed", True, False, False]},
            {"fn": "matchLegend", "args": ["hybrid", "question", False, True, False]},
            {"fn": "matchLegend", "args": ["hybrid", "question", False, False, False]},
            # BM25 không bao giờ xếp đoạn điểm 0: cờ "dòng không từ tô" không sinh câu về dense
            {"fn": "matchLegend", "args": ["bm25", "question", False, True, False]},
            {"fn": "matchLegend", "args": ["dense", "question", True, True, True]},
            {"fn": "matchLegend", "args": ["dense", "queries", False, False, False]},
            {"fn": "rankedBy", "args": ["hybrid", "bm25-only"]},
            # công tắc câu ngữ cảnh có hiệu lực: từ trong câu ngữ cảnh cũng được tô, chú giải nêu nó
            {"fn": "matchLegend", "args": ["bm25", "question", False, False, True]},
            {"fn": "matchLegend", "args": ["bm25", "queries", True, False, True]},
            # Hybrid + câu ngữ cảnh + có dòng không từ tô (ghim thứ tự ghép khi có mệnh đề dấu)
            {"fn": "matchLegend", "args": ["hybrid", "question", True, True, True]},
            # Hybrid + câu ngữ cảnh, mọi dòng đều có từ tô: không có câu về dense
            {"fn": "matchLegend", "args": ["hybrid", "queries", False, False, True]},
            # Các ca có `folded` ≠ `context`, và `searched` đổi khi `context` giữ nguyên
            # (code-reviewer vòng 3: các ca trên để 2 tham số luôn cùng giá trị, nên chọn câu
            # dense theo `folded` thay vì `context` vẫn xanh). Ca đầu = trạng thái có thật trên
            # trang: Q6 (có dấu), một đoạn mỗi bài, công tắc bật, Hybrid + cross-encoder
            {"fn": "matchLegend", "args": ["hybrid", "question", False, True, True]},
            {"fn": "matchLegend", "args": ["hybrid", "question", True, True, False]},
            {"fn": "matchLegend", "args": ["hybrid", "queries", False, True, True]},
            {"fn": "matchLegend", "args": ["hybrid", "queries", False, True, False]},
        ],
    )
    only = (
        " Only original-language text is marked, because BM25 does not read the English "
        "translations."
    )
    lead = "a word of the passage that BM25 matched with a word of "
    assert got[0] == f"{lead}the question.{only}"
    assert got[1] == f"{lead}any of the queries searched (block 06).{only}"
    assert got[2] == f"{lead}your question.{only}"
    assert got[3] == (
        f"{lead}the question, compared with diacritics removed because the question has none.{only}"
    )
    assert got[4] == (
        f"{lead}any of the queries searched (block 06); a query without diacritics is compared "
        f"with diacritics removed.{only}"
    )
    assert got[5] == (
        f"{lead}your question, compared with diacritics removed because your question has none."
        f"{only}"
    )
    dense_only = " A passage with no marked word was found by dense similarity alone."
    assert got[6] == f"{lead}the question.{only}{dense_only}"
    assert got[7] == got[8] == got[0]
    dense = (
        "not marked with Dense: it compares whole texts by meaning, as vectors, so no single "
        "word explains a score."
    )
    assert got[9] == got[10] == dense
    # Hybrid rơi về BM25 (file định dạng 2): trang đưa "bm25" vào `matchLegend`, không phải "hybrid"
    assert got[11] == "bm25"
    with_context = (
        "a word of the passage, or of its context sentence, that BM25 matched with a word of "
    )
    assert got[12] == f"{with_context}the question.{only}"
    assert got[13] == (
        f"{with_context}any of the queries searched (block 06); a query without diacritics is "
        f"compared with diacritics removed.{only}"
    )
    # Chú giải đã tách "đoạn" và "câu ngữ cảnh" → câu về dense nói cả 2 chỗ: dòng chỉ có từ tô trong
    # câu ngữ cảnh là dòng BM25 có tìm thấy, không phải "chỉ do dense" (copy-reviewer vòng 2)
    assert got[14] == (
        f"{with_context}the question, compared with diacritics removed because the question has "
        f"none.{only} A passage with no marked word, in its own text or in its context sentence, "
        "was found by dense similarity alone."
    )
    assert got[15] == f"{with_context}any of the queries searched (block 06).{only}"
    both = " A passage with no marked word, in its own text or in its context sentence, was found"
    assert got[16] == f"{with_context}the question.{only}{both} by dense similarity alone."
    assert got[17] == (
        f"{lead}the question, compared with diacritics removed because the question has none."
        f"{only}{dense_only}"
    )
    assert got[18] == (
        f"{with_context}any of the queries searched (block 06).{only}{both} by dense similarity "
        "alone."
    )
    assert got[19] == f"{lead}any of the queries searched (block 06).{only}{dense_only}"


# ---- RAG PR 4a commit 1: lọc metadata + trộn weighted / DBSF ----


def _metadata_demo() -> dict[str, Any]:
    """5 bài: topic A 2 bài, topic B 2 bài (hoà số bài với A → xếp theo tên), Unclustered 1 bài
    (đứng cuối dù không ít nhất theo tên); 3 tháng, đặt lệch thứ tự để thử sắp theo thời gian."""
    demo = make_demo(["a", "b"])
    unit = demo["units"][0]

    def make(uid: str, month: str, topic_id: str | None, label: str) -> dict[str, Any]:
        return {**unit, "id": uid, "month": month, "topic": {"id": topic_id, "label_en": label}}

    demo["units"] = [
        make("u1", "2026-11", "t_b", "Banking"),
        make("u2", "2026-10", "t_a", "Admin"),
        make("u3", "2026-10", None, "Unclustered"),
        make("u4", "2026-09", "t_b", "Banking"),
        make("u5", "2026-10", "t_a", "Admin"),
    ]
    return demo


def test_metadata_options_sort_and_count_content_units(tmp_path: Path) -> None:
    demo = _metadata_demo()
    got = call(
        tmp_path,
        [
            {"fn": "topicOptions", "demo": demo},
            {"fn": "monthOptions", "demo": demo},
            {"fn": "monthsSentence", "demo": demo},
            {"fn": "topicKeyOf", "args": [None]},
            {"fn": "topicIdOf", "args": ["unclustered"]},
            {"fn": "topicIdOf", "args": ["t_a"]},
        ],
    )
    # cùng 2 bài → theo tên (Admin trước Banking); Unclustered luôn cuối
    assert got[0] == [
        {"key": "t_a", "label": "Admin (2)"},
        {"key": "t_b", "label": "Banking (2)"},
        {"key": "unclustered", "label": "Unclustered (1)"},
    ]
    assert got[1] == [
        {"key": "2026-09", "label": "Sep 2026 (1)"},
        {"key": "2026-10", "label": "Oct 2026 (3)"},
        {"key": "2026-11", "label": "Nov 2026 (1)"},
    ]
    assert got[2] == "The 5 content units were posted in only three months."
    assert got[3:] == ["unclustered", None, "t_a"]


def test_metadata_notes_count_what_the_filter_does(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "metadataKeptSentence", "args": [12, 65]},
            {"fn": "straddleSentence", "args": [17, 65, "recursive_500"]},
            {"fn": "straddleSentence", "args": [1, 63, "post"]},
            {"fn": "straddleSentence", "args": [0, 63, "post"]},
            {"fn": "metadataSource", "args": ["2026-11-27T11:30:40.273708+00:00"]},
            {"fn": "metadataSource", "args": [None]},
            {"fn": "metadataActive", "args": [{"topics": [], "months": [], "parts": []}]},
            {"fn": "metadataActive", "args": [{"topics": [None], "months": [], "parts": []}]},
        ],
    )
    assert got[0] == "The filter keeps 12 of the 65 passages and removes 53."
    assert got[1] == (
        "17 passages of the 65 in Recursive 500 span the opening post and a follow-up post, "
        "so they match both parts."
    )
    assert got[2] == (
        "1 passage of the 63 in One per post spans the opening post and a follow-up post, "
        "so it matches both parts."
    )
    assert got[3] == "No passage of One per post spans two parts of a thread."
    assert got[4] == (
        "The number in brackets counts content units. Topics are those of the topic run of "
        "Nov 27, 2026, recorded when the demo file was built."
    )
    assert got[5].endswith("Topics are those recorded when the demo file was built.")
    # chọn "Unclustered" (id null) vẫn là một lựa chọn: bộ lọc đang bật
    assert got[6:] == [False, True]


def test_empty_list_names_the_metadata_filter_not_bm25(tmp_path: Path) -> None:
    # Lọc metadata loại hết đoạn → bước làm rỗng là bộ lọc (Luật chung 6); câu cũ đổ cho BM25 là sai
    got = call(
        tmp_path,
        [
            {"fn": "emptyListSentence", "args": ["question", "metadata"]},
            {"fn": "emptyListSentence", "args": ["question", "bm25"]},
            {"fn": "emptyListSentence", "args": ["question"]},
            {"fn": "typedPassagesAnswer", "args": ["xin chào", 0, "metadata"]},
            {"fn": "typedPassagesAnswer", "args": ["xin chào", 0, "bm25"]},
        ],
    )
    assert got[0].startswith("No passages left after: metadata filter.")
    assert "BM25" not in got[0]
    bm25_empty = "No passage shares a word with the question, so BM25 returns nothing."
    assert got[1] == got[2] == bm25_empty
    assert got[3].startswith("No passages left after: metadata filter.")
    assert got[4].startswith("No passage shares a word with your question")


def test_answer_sentence_without_answer_and_empty_list(tmp_path: Path) -> None:
    # ADR-0041 "Hạng của đáp án" mục 1: câu không có đáp án + danh sách rỗng là kết quả đúng;
    # câu cũ "the top passage is only the closest match" sai khi không còn đoạn nào
    q10 = _question("none", number=10)
    got = call(
        tmp_path,
        [
            {"fn": "answerSentence", "args": [q10, None, 10, "question", True]},
            {"fn": "answerSentence", "args": [q10, None, 10, "question", False]},
        ],
    )
    assert got[0] == (
        "No content unit answers Q10, and no passage is left in the list: "
        "for this question, an empty list is the right result."
    )
    assert "closest match" in got[1]


def test_ranked_note_with_metadata_filter_drops_every_passage(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "rankedNote", "args": ["bm25", "question", True]},
            {"fn": "rankedNote", "args": ["dense", "question", True]},
            {"fn": "rankedNote", "args": ["hybrid", "question", True]},
            {"fn": "rankedNote", "args": ["dense", "question", False]},
        ],
    )
    assert got == [
        "BM25 ranks only passages the metadata filter keeps, and leaves out those that share "
        "no word with the question.",
        "Dense similarity ranks every passage the metadata filter keeps.",
        "Hybrid ranks every passage the metadata filter keeps: the dense list holds them all, "
        "and BM25 lifts those that share a word with the question.",
        "Dense similarity ranks every passage.",
    ]


def test_score_label_follows_the_fusion_method(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "scoreName", "args": ["hybrid", "none", False, None, "rrf"]},
            {"fn": "scoreName", "args": ["hybrid", "none", False, None, "weighted"]},
            {"fn": "scoreName", "args": ["hybrid", "none", False, None, "dbsf"]},
            # một bộ tìm: không có bước trộn, cách trộn không đổi nhãn
            {"fn": "scoreName", "args": ["bm25", "none", False, None, "dbsf"]},
            # đuôi "not reranked" sau Hybrid weighted giữ điểm trộn
            {"fn": "scoreName", "args": ["hybrid", "cross_encoder", True, None, "weighted"]},
            {"fn": "scoreName", "args": ["hybrid", "cross_encoder", False, None, "weighted"]},
        ],
    )
    assert got == [
        "RRF score",
        "weighted fusion score",
        "DBSF score",
        "BM25 score",
        "weighted fusion score",
        "cross-encoder logit",
    ]


def test_alpha_slider_matches_the_engine_default(tmp_path: Path) -> None:
    # Hợp đồng UI-0041-step-order: α 0–1 bước 0,05, mặc định 0,5 — trang và engine một mặc định
    got = call(
        tmp_path,
        [
            {"const": "ALPHA_SLIDER"},
            {"fn": "fusionNote", "args": ["weighted"]},
            {"fn": "fusionNote", "args": ["rrf"]},
        ],
    )
    assert got[0] == {"min": 0, "max": 100, "step": 5, "start": 50}
    assert "α = 0.5" in got[1]
    assert got[2].startswith("Default: RRF")


def test_filtered_sentences_do_not_claim_every_passage(tmp_path: Path) -> None:
    # Review vòng 1 (lỗi chặn): có lọc, BM25 chỉ xếp đoạn bộ lọc giữ — đoạn bị lọc vẫn có thể có
    # từ chung (đo: Q2 + topic_37, không lọc BM25 xếp 53 đoạn)
    got = call(
        tmp_path,
        [
            {"fn": "emptyListSentence", "args": ["question", "bm25", True]},
            {"fn": "typedPassagesAnswer", "args": ["xin chào", 3, None, True]},
            {"fn": "typedPassagesAnswer", "args": ["xin chào", 1, None, True]},
            {"fn": "typedPassagesAnswer", "args": ["xin chào", 0, "bm25", True]},
            {"fn": "typedPassagesAnswer", "args": ["xin chào", 3, None, False]},
        ],
    )
    assert got[0] == (
        "No passage the metadata filter keeps shares a word with the question, "
        "so BM25 returns nothing."
    )
    assert got[1].startswith(
        "BM25 ranks the 3 passages, among those the metadata filter keeps, "
        "that share a word with your question."
    )
    assert got[2].startswith(
        "BM25 ranks the 1 passage, among those the metadata filter keeps, "
        "that shares a word with your question."
    )
    assert got[3].startswith(
        "No passage the metadata filter keeps shares a word with your question"
    )
    assert got[4].startswith("BM25 ranks the 3 passages that share a word with your question.")


def test_hybrid_sentences_follow_the_alpha_ends(tmp_path: Path) -> None:
    # Review vòng 1 (lỗi chặn): weighted α = 1 → BM25 nhân 0; α = 0 → dense nhân 0. Vị trí 5 và 95
    # (gần đầu mút) vẫn dùng câu thường; DBSF / RRF không có α
    def note(fusion: str, alpha: int) -> dict[str, Any]:
        return {
            "fn": "rankedNote",
            "args": ["hybrid", "question", False, {"fusion": fusion, "alpha": alpha}],
        }

    def legend(alpha: int) -> dict[str, Any]:
        setting = {"fusion": "weighted", "alpha": alpha}
        return {"fn": "matchLegend", "args": ["hybrid", "question", False, True, False, setting]}

    got = call(
        tmp_path,
        [
            note("weighted", 100),
            note("weighted", 0),
            note("weighted", 95),
            note("weighted", 5),
            note("dbsf", 0),
            note("rrf", 100),
            legend(0),
            legend(5),
            legend(100),
        ],
    )
    lifts = (
        "Hybrid ranks every passage: the dense list holds them all, "
        "and BM25 lifts those that share a word with the question."
    )
    assert got[0] == (
        "Hybrid ranks every passage: with α = 1, only the dense scores count, "
        "so BM25 changes nothing."
    )
    assert got[1] == (
        "Hybrid ranks every passage: with α = 0, only the BM25 scores count, "
        "so passages that share no word with the question tie at the bottom."
    )
    assert got[2] == got[3] == got[4] == got[5] == lifts
    assert got[6].endswith(
        "A passage with no marked word shares no word with the question: "
        "with α = 0 it scores 0, tied with every such passage."
    )
    assert "dense similarity alone" not in got[6]
    assert got[7].endswith("A passage with no marked word was found by dense similarity alone.")
    assert got[8].endswith("A passage with no marked word was found by dense similarity alone.")


def test_alpha_zero_sentences_name_the_fused_score_when_reranked(tmp_path: Path) -> None:
    # Review vòng 2 (lỗi chặn, code + copy reviewer): α = 0 + rerank → đoạn điểm trộn 0 vẫn
    # được rerank, hiện điểm reranker và hạng riêng (đo: Q6, whole, cross-encoder: hạng 3, 5, 8,
    # 9, 10). Câu phải nói "trước rerank"
    def setting(rerank: str) -> dict[str, Any]:
        return {"fusion": "weighted", "alpha": 0, "rerank": rerank}

    got = call(
        tmp_path,
        [
            {"fn": "rankedNote", "args": ["hybrid", "question", False, setting(r)]}
            for r in ("none", "cross_encoder", "haiku")
        ]
        + [
            {"fn": "matchLegend", "args": ["hybrid", "question", False, True, False, setting(r)]}
            for r in ("none", "cross_encoder", "haiku")
        ],
    )
    assert got[0].endswith("tie at the bottom.")
    for note in got[1:3]:
        assert note.endswith("tie at the bottom, before reranking.")
    assert got[3].endswith("with α = 0 it scores 0, tied with every such passage.")
    for legend in got[4:6]:
        assert legend.endswith(
            "shares no word with the question: with α = 0 its fused score, before reranking, "
            "is 0, tied with every such passage."
        )
        assert "it scores 0" not in legend


# ---- RAG PR 4a commit 2: khối 08 Post-retrieval (Thy chọn 2026-12-09: tách theo bước) ----


def _rank(start: int, end: int | None = None) -> dict[str, Any]:
    return {"kind": "rank", "from": start, "to": start if end is None else end}


BOTH_NOTE = "With 2 answering content units, this is the rank of whichever of the 2 appears later."


def test_post_answer_names_every_rerank_outcome(tmp_path: Path) -> None:
    # Chuỗi mong đợi viết cứng (không đọc nhánh từ code đang thử); mỗi cặp nhánh liền nhau có 1 ca
    one = _question("single")
    both = _question("both")
    q10 = _question("none", number=10)

    def post(**overrides: Any) -> dict[str, Any]:
        args: dict[str, Any] = {
            "question": one,
            "typed": False,
            "rerank": "cross_encoder",
            "before": _rank(7),
            "after": _rank(2),
            "block": 20,
            "k": 10,
            "searched": "question",
            "listEmpty": False,
        }
        args.update(overrides)
        return {"fn": "postAnswer", "args": [args]}

    got = call(
        tmp_path,
        [
            post(typed=True, rerank="none", before=None, after=None, block=0),
            post(rerank="none", before=_rank(3), after=_rank(3), block=0),
            post(block=0, before={"kind": "not-found"}, after={"kind": "not-found"}),
            post(question=q10, before=None, after=None),
            post(
                before={"kind": "filtered", "step": "metadata"},
                after={"kind": "filtered", "step": "metadata"},
            ),
            post(before=_rank(30), after=_rank(30)),
            post(before=_rank(21), after=_rank(21)),
            post(rerank="haiku", before=_rank(3), after=_rank(3)),
            post(before=_rank(3, 4), after=_rank(4)),
            post(before=_rank(20), after=_rank(1)),
            post(),
            post(question=both, before=_rank(2), after=_rank(14)),
            # Câu 2 unit (review vòng 1 commit 2): rerank đổi được unit nào đến sau cùng
            # → câu nói về CHỈ SỐ
            post(question=both, before=_rank(3), after=_rank(2)),
            post(question=both, before=_rank(2), after=_rank(2)),
            post(question=both, before=_rank(3, 4), after=_rank(4)),
            post(question=both, before=_rank(25), after=_rank(25)),
        ],
    )
    assert got == [
        "A typed question is not reranked, so the final list is block 07’s list, "
        "cut to the top 10.",
        "No post-retrieval step is on, so the final list is block 07’s list, cut to the top 10. "
        "The correct answer is at rank 3, inside the top 10.",
        "No passage is left after retrieval. The correct answer is not found: BM25 gives it a "
        "score of 0, because it shares no word with the question.",
        "No content unit answers Q10, so there is no correct passage to rank. Cross-encoder "
        "reranking reorders the top 20 passages; the top passage is still only the closest match.",
        "The correct answer was removed by the metadata filter. Reranking only reorders the "
        "passages it receives, so it cannot bring the answer back.",
        "The correct answer is at rank 30 (outside top 10): it is below the 20 passages that "
        "are reranked, so reranking does not move it.",
        # mốc: hạng 21 với khối 20 → dưới khối; hạng 20 → trong khối (ca kế)
        "The correct answer is at rank 21 (outside top 10): it is below the 20 passages that "
        "are reranked, so reranking does not move it.",
        "Claude Haiku reranking leaves the correct answer at rank 3, inside the top 10.",
        "The correct answer goes from rank 3–4 to rank 4, inside the top 10; the two ranks "
        "overlap, so reranking may not have moved it.",
        "Cross-encoder reranking moves the correct answer up from rank 20 to rank 1, "
        "inside the top 10.",
        "Cross-encoder reranking moves the correct answer up from rank 7 to rank 2, "
        "inside the top 10.",
        "Cross-encoder reranking moves the correct answer rank down from rank 2 to rank 14 "
        "(outside top 10). " + BOTH_NOTE,
        "Cross-encoder reranking moves the correct answer rank up from rank 3 to rank 2, "
        "inside the top 10. " + BOTH_NOTE,
        "Cross-encoder reranking leaves the correct answer rank at rank 2, inside the top 10. "
        + BOTH_NOTE,
        "The correct answer rank goes from rank 3–4 to rank 4, inside the top 10; the two "
        "ranks overlap, so reranking may not have changed it. " + BOTH_NOTE,
        # dưới khối: unit sau cùng giữ hạng, unit kia vẫn đứng trên nó → vẫn nói về 1 unit
        "The later of the 2 answering content units is at rank 25 (outside top 10): it is "
        "below the 20 passages that are reranked, so reranking does not move it.",
    ]


def test_reranked_note_counts_the_block(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "rerankedNote", "args": [22, 63, 20]},
            {"fn": "rerankedNote", "args": [20, 63, 20]},
            {"fn": "rerankedNote", "args": [20, 20, 20]},
            {"fn": "rerankedNote", "args": [7, 7, 20]},
            {"fn": "rerankedNote", "args": [1, 1, 5]},
            {"fn": "rerankedNote", "args": [1203, 1203, 50]},
            {"fn": "rerankedNote", "args": [5, 65, 5]},
            {"fn": "rerankedNote", "args": [30, 30, 30]},
        ],
    )
    assert got == [
        "The top 20 (N, a design choice), plus 2 tied with the 20th.",
        "The top 20 of the 63 ranked passages (N, a design choice).",
        "All 20 ranked passages (N = 20, a design choice).",
        "All 7 ranked passages: the list is shorter than N = 20.",
        "The only ranked passage: the list is shorter than N = 5.",
        # N khác mặc định 20 = người xem kéo → không phải lựa chọn thiết kế (review vòng 1 commit 2)
        "The top 50 (N, set in this block), plus 1,153 tied with the 50th.",
        "The top 5 of the 65 ranked passages (N, set in this block).",
        "All 30 ranked passages (N = 30, set in this block).",
    ]


def test_moved_marks_and_slider_note(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "movedText", "args": [5]},
            {"fn": "movedText", "args": [1]},
            {"fn": "movedText", "args": [-1]},
            {"fn": "movedText", "args": [-3]},
            {"fn": "stepMarkText", "args": [{"step": "rerank", "from": 3, "to": 4}]},
            {"fn": "stepMarkText", "args": [{"step": "MMR", "from": 7, "to": 7}]},
            {"fn": "topNNote", "args": [True]},
            {"fn": "topNNote", "args": [False]},
            {"fn": "topKNote", "args": []},
            {"const": "TOP_N_SLIDER"},
            {"const": "TOP_K_SLIDER"},
        ],
    )
    assert got[0] == {"shown": "▲ 5", "spoken": "moved up 5 places"}
    assert got[1] == {"shown": "▲ 1", "spoken": "moved up 1 place"}
    assert got[2] == {"shown": "▼ 1", "spoken": "moved down 1 place"}
    assert got[3] == {"shown": "▼ 3", "spoken": "moved down 3 places"}
    assert got[4:6] == ["rerank: 3–4", "MMR: 7"]
    assert (
        got[6]
        == "N = 20 by default (a design choice). Passages tied with the Nth are reranked too."
    )
    assert got[7] == (
        "N applies only with reranking. N = 20 by default (a design choice). Passages tied "
        "with the Nth are reranked too."
    )
    assert got[8] == (
        "K = 10 by default (a design choice). Passages tied with the Kth are shown too. "
        "K also sets how many passages block 07 shows."
    )
    # ADR-0041 Luật chung 5: N 5–50 bước 5, K 1–20 bước 1
    assert got[9] == {"min": 5, "max": 50, "step": 5, "start": 20}
    assert got[10] == {"min": 1, "max": 20, "step": 1, "start": 10}


def test_retrieval_only_turns_off_every_later_step(tmp_path: Path) -> None:
    config = {
        "rerank": "cross_encoder",
        "haikuFilter": True,
        "nearDuplicate": True,
        "mmr": True,
        "topN": 35,
        "topK": 4,
        "alpha": 30,
        "retriever": "hybrid",
    }
    got = call(tmp_path, [{"fn": "retrievalOnly", "args": [config]}])
    assert got[0] == {
        **config,
        "rerank": "none",
        "haikuFilter": False,
        "nearDuplicate": False,
        "mmr": False,
    }


def test_post_retrieval_block_sits_after_retrieval(tmp_path: Path) -> None:
    got = call(tmp_path, [{"const": "RAG_SECTIONS"}, {"const": "PIPELINE_STEPS"}])
    sections = got[0]
    # RAG PR 4b commit 3: khối 09 A/B ngay sau Post-retrieval
    assert [s[0] for s in sections][6:] == ["passages", "post", "compare", "about", "terms"]
    # số khối liền nhau 01, 02, … — chèn khối không làm lệch số
    assert [s[1] for s in sections] == [f"{i:02d}" for i in range(1, len(sections) + 1)]
    step9 = next(step for step in got[1] if step["number"] == 9)
    assert step9["block"] == "post"
    assert step9["status"] == "on-page"


# ---- RAG PR 4a commit 3: lọc Haiku, lọc gần trùng, MMR trong khối 08 (Thy chọn 2026-12-10) ----


def _row(
    chunk: int, rank: int, start: int | None = None, end: int | None = None, **extra: Any
) -> dict[str, Any]:
    tied_from = rank if start is None else start
    tied_to = rank if end is None else end
    row = {
        "chunk": chunk,
        "score": 0.5,
        "rank": rank,
        "tiedFrom": tied_from,
        "tiedTo": tied_to,
        "notReranked": False,
        "tiedAtPick": None,
    }
    row.update(extra)
    return row


def test_step_marks_follow_each_reordering_step(tmp_path: Path) -> None:
    # Hàm thuần thay phần nối dây trong component (code-reviewer vòng 1 commit 2: đột biến
    # nối dây vẫn xanh).
    # Rerank: 10, 11, 12 (+ đuôi 13) → 12, 10, 11; lọc bỏ 11; MMR: 12, 10 → 10, 12
    rerank = {
        "input": [_row(10, 1), _row(11, 2), _row(12, 3), _row(13, 4)],
        "output": [_row(12, 1), _row(10, 2), _row(11, 3), _row(13, 4, notReranked=True)],
    }
    mmr = {"input": [_row(12, 1), _row(10, 2)], "output": [_row(10, 1), _row(12, 2)]}
    # MMR riêng, vào là nhóm hoà [1, 2] → ra hạng 1 / 2 chồng khoảng vào → không mũi tên (ADR-0041)
    tied = {
        "input": [_row(1, 1, 1, 2), _row(2, 2, 1, 2)],
        "output": [_row(2, 1, tiedAtPick=1), _row(1, 2)],
    }
    got = call(
        tmp_path,
        [
            {"fn": "stepMarks", "args": [{"rerank": rerank, "mmr": mmr}]},
            {"fn": "stepMarks", "args": [{"rerank": None, "mmr": tied}]},
            {"fn": "stepMarks", "args": [{"rerank": rerank, "mmr": None}]},
        ],
    )
    assert got[0] == [
        [
            12,
            [
                {"step": "rerank", "from": 3, "to": 3, "arrow": 2},
                {"step": "MMR", "from": 1, "to": 1, "arrow": -1},
            ],
        ],
        [
            10,
            [
                {"step": "rerank", "from": 1, "to": 1, "arrow": -1},
                {"step": "MMR", "from": 2, "to": 2, "arrow": 1},
            ],
        ],
        # 11 bị lọc trước MMR: chỉ dấu rerank; 13 "not reranked": không dấu nào
        [11, [{"step": "rerank", "from": 2, "to": 2, "arrow": -1}]],
    ]
    assert got[1] == [
        [2, [{"step": "MMR", "from": 1, "to": 2, "arrow": None}]],
        [1, [{"step": "MMR", "from": 1, "to": 2, "arrow": None}]],
    ]
    assert got[2] == [
        [12, [{"step": "rerank", "from": 3, "to": 3, "arrow": 2}]],
        [10, [{"step": "rerank", "from": 1, "to": 1, "arrow": -1}]],
        [11, [{"step": "rerank", "from": 2, "to": 2, "arrow": -1}]],
    ]


def test_filter_notes_count_and_tell_the_truth(tmp_path: Path) -> None:
    base = "Threshold 0.95 by default (a design choice: “almost a copy”, not calibrated)."
    got = call(
        tmp_path,
        [
            {"fn": "droppedNote", "args": [0, 65]},
            {"fn": "droppedNote", "args": [61, 65]},
            {"fn": "droppedNote", "args": [1203, 1250]},
            {"fn": "droppedNote", "args": [1, 1]},
            {"fn": "droppedNote", "args": [0, 1]},
            {"fn": "nearDuplicateNote", "args": [95, 0.7436]},
            {"fn": "nearDuplicateNote", "args": [74, 0.7436]},
            # 0,696 với ngưỡng 0,70: không bỏ gì, và in 3 chữ số (2 chữ số in "0.70",
            # đọc như bằng ngưỡng)
            {"fn": "nearDuplicateNote", "args": [70, 0.696]},
            {"fn": "nearDuplicateNote", "args": [95, None]},
            {"fn": "filtersDroppedNote", "args": [61, None]},
            {"fn": "filtersDroppedNote", "args": [None, 3]},
            {"fn": "filtersDroppedNote", "args": [1203, 0]},
            {"fn": "haikuFilterNote", "args": [4050, 4280]},
            {"fn": "haikuFilterNote", "args": [10, 40]},
            # biên: engine bỏ khi cos ≥ t (filters.ts) → bằng ngưỡng là "can drop";
            # đúng nửa số cặp ≠ "most"
            {"fn": "nearDuplicateNote", "args": [74, 0.74]},
            {"fn": "haikuFilterNote", "args": [20, 40]},
        ],
    )
    assert got[14].endswith("so a threshold of 0.74 can drop passages.")
    assert got[15].endswith("20 of the 40 question–passage pairs in this demo below 2.")
    assert got[:5] == [
        "Drops none of the 65 passages it receives.",
        "Drops 61 of the 65 passages it receives.",
        "Drops 1,203 of the 1,250 passages it receives.",
        "Drops the only passage it receives.",
        "Keeps the only passage it receives.",
    ]
    assert got[5] == (
        base + " The highest cosine between two passages in this chunking is 0.744, so a threshold "
        "of 0.95 drops nothing."
    )
    assert got[6] == (
        base + " The highest cosine between two passages in this chunking is 0.744, so a threshold "
        "of 0.74 can drop passages."
    )
    assert got[7] == (
        base + " The highest cosine between two passages in this chunking is 0.696, so a threshold "
        "of 0.7 drops nothing."
    )
    assert got[8] == base
    assert got[9:12] == [
        "61 by the Haiku relevance filter.",
        "3 by the near-duplicate filter.",
        "1,203 by the Haiku relevance filter, 0 by the near-duplicate filter.",
    ]
    lead = "Claude Haiku scored "
    assert got[12] == (
        lead + "4,050 of the 4,280 question–passage pairs in this demo below 2, so the filter "
        "usually drops most passages."
    )
    # dưới nửa số cặp: không nói "drops most"
    assert got[13] == lead + "10 of the 40 question–passage pairs in this demo below 2."


def test_haiku_low_pairs_counts_every_question_passage_pair(tmp_path: Path) -> None:
    # _scored_demo: Haiku chấm 3, 2, 3, 1 và 2, 0, 3, 2 → 2 cặp dưới 2 trên 8 cặp (cả cặp đáp án)
    [got] = call(tmp_path, [{"fn": "haikuLowPairs", "demo": _scored_demo()}])
    assert got == {"low": 2, "pairs": 8}


def test_post_step_names_and_lists(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "listText", "args": [[]]},
            {"fn": "listText", "args": [["a"]]},
            {"fn": "listText", "args": [["a", "b"]]},
            {"fn": "listText", "args": [["a", "b", "c"]]},
            {
                "fn": "postStepNames",
                "args": [
                    {"rerank": "haiku", "haikuFilter": True, "nearDuplicate": True, "mmr": True}
                ],
            },
            {"fn": "postStepNames", "args": [{"rerank": "cross_encoder"}]},
            {"fn": "postStepNames", "args": [{"rerank": "none"}]},
        ],
    )
    assert got[:4] == ["", "a", "a and b", "a, b, and c"]
    assert got[4] == [
        "Claude Haiku reranking",
        "the Haiku relevance filter",
        "the near-duplicate filter",
        "MMR",
    ]
    assert got[5] == ["cross-encoder reranking"]
    assert got[6] == []


def test_post_answer_names_filters_and_mmr(tmp_path: Path) -> None:
    # Có bước khác ngoài rerank → câu gán thay đổi cho CẢ các bước đang chạy (lọc đánh số lại cũng
    # đổi hạng); chỉ rerank → câu như commit 2 (ca cuối, hồi quy)
    one = _question("single")
    both = _question("both")
    q10 = _question("none", number=10)
    not_found = {"kind": "not-found"}

    def post(**overrides: Any) -> dict[str, Any]:
        args: dict[str, Any] = {
            "question": one,
            "typed": False,
            "rerank": "none",
            "before": _rank(7),
            "after": _rank(2),
            "block": 0,
            "received": 63,
            "k": 10,
            "searched": "question",
            "listEmpty": False,
        }
        args.update(overrides)
        return {"fn": "postAnswer", "args": [args]}

    got = call(
        tmp_path,
        [
            post(haikuFilter=True),
            post(rerank="cross_encoder", mmr=True, before=_rank(3), after=_rank(3), block=20),
            post(
                rerank="cross_encoder",
                nearDuplicate=True,
                mmr=True,
                before=_rank(3, 4),
                after=_rank(4),
                block=20,
            ),
            post(question=both, mmr=True, before=_rank(2), after=_rank(14)),
            post(
                nearDuplicate=True,
                before=_rank(5),
                after={"kind": "filtered", "step": "near-duplicate"},
            ),
            post(question=q10, haikuFilter=True, before=None, after=None, listEmpty=True),
            post(question=q10, mmr=True, before=None, after=None),
            post(haikuFilter=True, before=not_found, after=not_found),
            post(typed=True, mmr=True, before=None, after=None),
            post(haikuFilter=True, received=0, before=not_found, after=not_found),
            # rerank + lọc, đáp án dưới khối N: KHÔNG dùng câu "below the N passages"
            # (lọc đánh số lại)
            post(
                rerank="cross_encoder", haikuFilter=True, before=_rank(30), after=_rank(3), block=20
            ),
            post(rerank="cross_encoder", block=20),
        ],
    )
    assert got == [
        "After the Haiku relevance filter, the correct answer moves up from rank 7 to rank 2, "
        "inside the top 10.",
        "After cross-encoder reranking and MMR, the correct answer is still at rank 3, inside the "
        "top 10.",
        "After cross-encoder reranking, the near-duplicate filter, and MMR, the correct answer "
        "goes from rank 3–4 to rank 4, inside the top 10; the two ranks overlap, so these steps "
        "may not have moved it.",
        "After MMR, the correct answer rank moves down from rank 2 to rank 14 (outside top 10). "
        + BOTH_NOTE,
        "The correct answer was removed by the near-duplicate filter. After retrieval it was at "
        "rank 5.",
        "No content unit answers Q10, and no passage is left in the list: for this question, an "
        "empty list is the right result.",
        "No content unit answers Q10, so there is no correct passage to rank. After MMR, the top "
        "passage is still only the closest match.",
        "The correct answer is not found: BM25 gives it a score of 0, because it shares no word "
        "with the question. The steps in this block only reorder or drop the passages they "
        "receive, so they cannot bring the answer back.",
        "A typed question is not reranked; the final list is block 07’s list after MMR, cut to "
        "the top 10.",
        "No passage is left after retrieval. The correct answer is not found: BM25 gives it a "
        "score of 0, because it shares no word with the question.",
        "After cross-encoder reranking and the Haiku relevance filter, the correct answer moves "
        "up from rank 30 to rank 3, inside the top 10.",
        "Cross-encoder reranking moves the correct answer up from rank 7 to rank 2, inside the "
        "top 10.",
    ]


def test_mmr_rows_and_haiku_filter_texts(tmp_path: Path) -> None:
    got = call(
        tmp_path,
        [
            {"fn": "scoreName", "args": ["hybrid", "haiku", False, None, "rrf", True]},
            {"fn": "scoreName", "args": ["hybrid", "haiku", False, None, "rrf", False]},
            # dòng MMR sau rerank Haiku: giá trị MMR 6 chữ số, không làm tròn thành điểm nguyên
            {"fn": "scoreText", "args": [0.4321, "haiku", False, True]},
            {"fn": "scoreText", "args": [3, "haiku", False, False]},
            {"fn": "emptyListSentence", "args": ["question", "haiku-filter"]},
            {"fn": "typedOffReason", "args": ["haiku-filter", 10]},
            {"fn": "lambdaNote", "args": []},
            {"const": "NEAR_DUPLICATE_SLIDER"},
            {"const": "LAMBDA_SLIDER"},
        ],
    )
    assert got[:4] == ["MMR value at its pick", "Claude Haiku 5.5 score, 0–3", "0.432100", "3"]
    assert got[4] == (
        "No passages left after: Haiku relevance filter. Claude Haiku scored every passage in "
        "the list below 2 for this question."
    )
    assert got[5] == (
        "A typed question cannot use this filter: Claude Haiku scored passages in advance for "
        "the 10 fixed questions only."
    )
    assert got[6] == (
        "λ = 0.5 by default, the default of LangChain’s MMR search. At λ = 1, MMR keeps the "
        "order it receives; at λ = 0, after the first pick it chooses only for variety."
    )
    # ADR-0041 Luật chung 5: ngưỡng 0,50–1,00 bước 0,01 mặc định 0,95; λ 0–1 bước 0,05 mặc định 0,5
    assert got[7] == {"min": 50, "max": 100, "step": 1, "start": 95}
    assert got[8] == {"min": 0, "max": 100, "step": 5, "start": 50}


def test_pipeline_map_no_longer_promises_later_filters(tmp_path: Path) -> None:
    [steps] = call(tmp_path, [{"const": "PIPELINE_STEPS"}])
    step9 = next(step for step in steps if step["number"] == 9)
    assert "later version" not in step9["what"]
    assert "MMR" in step9["what"]
    # review vòng 1 commit 3: lọc bỏ cả điểm 1 ("same topic but no help") → không gọi là off-topic.
    # Lượt 2 (S05, 2026-12-15): bỏ ngoặc "(not even a partial answer)" — nghĩa điểm ở Terms
    # "Claude Haiku score"
    # Lượt 2 review vòng 1 (Thy 2026-12-15): "below 2" chưa có thang ở khối 01 → "rated unhelpful"
    # (điểm 0 hoặc 1)
    assert "rated unhelpful" in step9["what"]
    assert "off-topic" not in step9["what"]


def test_mmr_picked_skips_a_list_mmr_passed_through(tmp_path: Path) -> None:
    # mmr.ts trả nguyên danh sách 1 đoạn (tiedAtPick null, điểm của bước trước, VD logit −8.23)
    # → không gắn nhãn "MMR value at its pick"; lượt chọn thật đặt tiedAtPick (cả 0)
    single = {"input": [_row(7, 1)], "output": [_row(7, 1, score=-8.225464)]}
    picks = {
        "input": [_row(1, 1), _row(2, 2)],
        "output": [_row(2, 1, tiedAtPick=0), _row(1, 2, tiedAtPick=1)],
    }
    got = call(
        tmp_path,
        [
            {"fn": "mmrPicked", "args": [single]},
            {"fn": "mmrPicked", "args": [picks]},
            {"fn": "mmrPicked", "args": [None]},
        ],
    )
    assert got == [[], [2, 1], []]


def test_not_reranked_rule_says_filters_count_the_rank_again(tmp_path: Path) -> None:
    # review vòng 1 commit 3: post, Q2, cross-encoder + lọc Haiku → dòng đuôi "rank 7", hạng lúc
    # tìm là 33 → không nói "keeps its rank"
    got = call(
        tmp_path,
        [
            {"fn": "notRerankedRule", "args": [20, False]},
            {"fn": "notRerankedRule", "args": [20, True]},
        ],
    )
    assert got == [
        "outside the top 20; it keeps its rank and score from retrieval, and has no arrow.",
        "outside the top 20; it keeps its score and order from retrieval and has no arrow, but "
        "its rank is counted again after the filters drop passages, so it can differ from its "
        "rank in block 07.",
    ]


def test_pipeline_map_step_9_is_one_short_sentence(tmp_path: Path) -> None:
    # Thy chọn 2026-12-10 (commit 4): câu ~60 từ tách 2 câu; "nearly copy" → "nearly duplicate".
    # Lượt 2 (S05, 2026-12-15): bản đồ = một dòng mỗi bước (ADR-0043 W2) → một câu ~27 từ; điều kiện
    # "so với đoạn ĐÃ GIỮ" (copy-reviewer vòng 1 commit 4) nay ở Terms "Near-duplicate filter"
    # + Method 08
    [steps] = call(tmp_path, [{"const": "PIPELINE_STEPS"}])
    what = next(step for step in steps if step["number"] == 9)["what"]
    assert what.count(". ") == 0
    assert what.endswith(".")
    assert "near-duplicates" in what
    assert "nearly copy" not in what
    # thứ tự bước đúng `pipeline.ts`: rerank → lọc Haiku → lọc gần trùng → MMR → cắt top-K
    # (cắt luôn chạy)
    order = ["rerank", "rated unhelpful", "near-duplicates", "MMR", "cut to the top K"]
    assert [what.index(part) for part in order] == sorted(what.index(part) for part in order)
    assert "ranked above" not in what


def test_tied_near_duplicate_limit_names_the_kind_of_tie(tmp_path: Path) -> None:
    # code-reviewer vòng 1 commit 4 (chặn): "Tied passages" chung chung sai với hoà ở một lượt
    # chọn MMR (theo thứ tự bước trước, phụ thuộc câu hỏi) → chỉ nói đoạn chung khoảng hạng
    [text] = call(tmp_path, [{"const": "TIED_NEAR_DUPLICATE_LIMIT"}])
    assert text.startswith("Passages that share a rank range")
    assert not text.startswith("Tied passages")
    # code-reviewer vòng 2 (chặn, lỗi "giữ đoạn xếp trên" lần 2): lọc chỉ so với đoạn ĐÃ GIỮ, nên
    # đoạn xếp trước vẫn có thể bị bỏ (A ~ B, B ~ C, A ≁ C) — câu chỉ được nói chiều "có thể bị bỏ"
    assert "only with the passages kept above it" in text
    assert "only the one listed second can be dropped because of the other" in text
    assert "keeps the one listed first" not in text


def test_post_steps_follow_the_pipeline_order(tmp_path: Path) -> None:
    # 5 tiêu đề h3 của khối 08 (Thy chọn 2026-12-10, commit 4) theo đúng thứ tự engine
    # (UI-0041-step-order): rerank → lọc Haiku → lọc gần trùng → MMR → cắt top-K
    [steps] = call(tmp_path, [{"const": "POST_STEPS"}])
    assert [step["key"] for step in steps] == [
        "rerank",
        "haiku-filter",
        "near-duplicate",
        "mmr",
        "top-k",
    ]
    # tiêu đề ngắn (vai h3), câu "làm gì" nằm riêng ở dòng ghi chú
    assert all("(" not in step["title"] or step["key"] == "mmr" for step in steps)
    assert all(step["what"].endswith(".") for step in steps)
    assert "below 2" in steps[1]["what"]


def test_passage_preview_cuts_long_translations_at_a_word_boundary(tmp_path: Path) -> None:
    # Bản dịch rút gọn (Lượt 2 commit 3): ≤ N + dư từ → nguyên văn, không nút;
    # dài hơn → N từ đầu + "…".
    # Giá trị mong đợi viết tay; N / dư truyền nhỏ để chuỗi thử ngắn
    ten = "one two three four five six seven eight nine ten"
    viet = "Chủ nhà không chịu bật sưởi, thì phải làm sao? Tôi đã hỏi rồi mà vẫn chưa được trả lời"
    got = call(
        tmp_path,
        [
            {"fn": "passagePreview", "args": [ten, 10, 0]},  # đúng N từ → giữ nguyên
            {"fn": "passagePreview", "args": [ten, 8, 2]},  # N + dư → giữ nguyên
            {"fn": "passagePreview", "args": [ten, 7, 2]},  # quá N + dư → cắt
            {"fn": "passagePreview", "args": [viet, 6, 0]},  # dấu phẩy cuối phần cắt bị bỏ
            {"fn": "passagePreview", "args": [viet, 10, 0]},  # dấu "?" cuối phần cắt bị bỏ
            {
                "fn": "passagePreview",
                "args": ["Học   tiếng\nPháp ở Paris", 2, 0],
            },  # khoảng trắng lạ
            # không cắt giữa nhãn "[French flag]" của showEmoji
            {
                "fn": "passagePreview",
                "args": ["Years in France [French flag] and more words", 4, 0],
            },
            {"fn": "passagePreview", "args": ["", 3, 0]},
            {"fn": "PASSAGE_PREVIEW_WORDS", "const": "PASSAGE_PREVIEW_WORDS"},
        ],
    )
    assert got[0] == {"text": ten, "cut": False}
    assert got[1] == {"text": ten, "cut": False}
    assert got[2] == {"text": "one two three four five six seven…", "cut": True}
    assert got[3] == {"text": "Chủ nhà không chịu bật sưởi…", "cut": True}
    assert got[4] == {"text": "Chủ nhà không chịu bật sưởi, thì phải làm sao…", "cut": True}
    assert got[5] == {"text": "Học   tiếng…", "cut": True}
    assert got[6] == {"text": "Years in France [French flag]…", "cut": True}
    assert got[7] == {"text": "", "cut": False}
    assert got[8] == 25
