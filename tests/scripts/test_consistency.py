"""Test cho cảnh sát nhất quán (`scripts/consistency/check.py`).

Mỗi test dựng 1 repo git giả trong `tmp_path` — không đụng repo thật. Riêng
`test_real_invariants_catch_known_lapses` nạp sổ luật THẬT để bảo đảm 7 kiểu lỗi
thời đã phát hiện ngày 2026-09-30 luôn bị bắt (không ai vô tình nới lỏng luật).
"""

from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

import pytest

from scripts.consistency import check

REPO_ROOT = Path(__file__).resolve().parents[2]

BASE_TOML = """
[settings]
exclude = ["docs/archive/**", "docs/decisions/invariants.toml"]
dead_path_exclude = []
planned_paths = ["src/kb", "src/kb/**"]
known_untracked = ["data/**"]
"""


def _git(root: Path, *args: str, date: str | None = None) -> None:
    env = {**os.environ}
    if date:
        env["GIT_AUTHOR_DATE"] = date
        env["GIT_COMMITTER_DATE"] = date
    subprocess.run(
        ["git", "-C", str(root), "-c", "user.email=t@t", "-c", "user.name=t", *args],
        check=True,
        capture_output=True,
        env=env,
    )


def make_repo(tmp_path: Path, files: dict[str, str], rules: str = "") -> Path:
    root = tmp_path / "repo"
    root.mkdir()
    _git(root, "init", "-q")
    for rel, content in {**files, check.INVARIANTS_PATH: BASE_TOML + rules}.items():
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
    _git(root, "add", "-A")
    _git(root, "commit", "-q", "-m", "init", date="2026-01-01T00:00:00")
    return root


def run_forbid(root: Path) -> list[check.Violation]:
    cfg = check.load_config(root)
    return check.check_forbid(root, check.tracked_files(root), cfg)


PHASE_RULE = """
[[forbid]]
id = "R-phase"
adr = "0001"
pattern = '(?i)\\bphase[ ]?[12]\\b'
why = "đã bỏ"
allow = ["docs/decisions/**"]
"""


# --- forbid ---------------------------------------------------------------------------


def test_forbid_reports_file_line_and_rule(tmp_path: Path) -> None:
    root = make_repo(tmp_path, {"README.md": "ok\nStatus: Phase 1\n"}, PHASE_RULE)
    [v] = run_forbid(root)
    assert (v.path, v.line, v.rule, v.adr) == ("README.md", 2, "R-phase", "0001")


def test_forbid_respects_allow_glob_and_global_exclude(tmp_path: Path) -> None:
    root = make_repo(
        tmp_path,
        {"docs/decisions/0001-x.md": "Phase 1 bị bỏ", "docs/archive/old.md": "Phase 2"},
        PHASE_RULE,
    )
    assert run_forbid(root) == []


def test_inline_allow_same_line_and_previous_line(tmp_path: Path) -> None:
    content = (
        "Phase 1 was dropped <!-- consistency: allow R-phase -->\n"
        "<!-- consistency: allow R-phase -->\n"
        "Phase 2 too\n"
        "Phase 1 again, not allowed\n"
    )
    root = make_repo(tmp_path, {"README.md": content}, PHASE_RULE)
    assert [v.line for v in run_forbid(root)] == [4]


def test_inline_allow_must_name_the_rule(tmp_path: Path) -> None:
    content = "Phase 1 <!-- consistency: allow some-other-rule -->\n"
    root = make_repo(tmp_path, {"README.md": content}, PHASE_RULE)
    assert len(run_forbid(root)) == 1


def test_multiline_rule_catches_sentence_split_across_lines(tmp_path: Path) -> None:
    rule = """
[[forbid]]
id = "R-multi"
multiline = true
pattern = '(?is)decisions[^.]{0,70}?documented[^.]{0,40}?architecture\\.md'
why = "đã chuyển"
"""
    content = "Intro.\nKey decisions, documented in full in\n[`docs/architecture.md`].\n"
    root = make_repo(tmp_path, {"README.md": content}, rule)
    [v] = run_forbid(root)
    assert v.line == 2


# --- dead_path ------------------------------------------------------------------------


def run_dead(root: Path) -> list[str]:
    cfg = check.load_config(root)
    tracked = check.tracked_files(root)
    return [v.message for v in check.check_dead_paths(root, tracked, tracked, cfg)]


def test_dead_path_flags_missing_backtick_path(tmp_path: Path) -> None:
    root = make_repo(tmp_path, {"docs/a.md": "see `docs/missing.md`\n", "src/x.py": ""})
    assert run_dead(root) == ["đường dẫn không tồn tại: docs/missing.md"]


def test_dead_path_accepts_existing_planned_untracked_and_module_refs(tmp_path: Path) -> None:
    content = (
        "`src/x.py:12` `src/x.py::fn()` `src/kb/search.py` `data/threads.db`\n"
        "`src/x.helper_fn` `docs/a.md#section`\n"
    )
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": ""})
    assert run_dead(root) == []


def test_dead_path_ignores_globs_placeholders_and_urls(tmp_path: Path) -> None:
    content = "`src/*.py` `docs/rq/RQ-<n>.md` `${DIR}/x.md` [l](https://x.com/a/b)\n"
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": ""})
    assert run_dead(root) == []


def test_markdown_link_resolves_relative_to_file(tmp_path: Path) -> None:
    files = {
        "docs/claude/a.md": "[ok](b.md) [up](../top.md) [bad](nope.md)\n",
        "docs/claude/b.md": "",
        "docs/top.md": "",
    }
    root = make_repo(tmp_path, files)
    assert run_dead(root) == ["đường dẫn không tồn tại: docs/claude/nope.md"]


# --- ref_anchor (ADR-0033) ------------------------------------------------------------

CODE = "import os\n\n\ndef load(path):\n    return path\n\n\nLIMIT = 5\n"


def run_refs(root: Path) -> list[check.Violation]:
    cfg = check.load_config(root)
    tracked = check.tracked_files(root)
    return check.check_ref_anchors(root, tracked, tracked, cfg)


def test_ref_anchor_flags_missing_anchor(tmp_path: Path) -> None:
    root = make_repo(tmp_path, {"docs/a.md": "see `src/x.py:4`\n", "src/x.py": CODE})
    [v] = run_refs(root)
    assert (v.path, v.line, v.rule, v.adr) == ("docs/a.md", 1, "ref-anchor", "0033")
    assert "thiếu tên neo" in v.message


def test_ref_anchor_accepts_range_bare_continuation_and_short_name(tmp_path: Path) -> None:
    content = (
        "`src/x.py:4#load` and `:8#LIMIT`\n"
        "next line continues the file: `:4-5#path`\n"
        "short name `x.py:8#LIMIT`\n"
    )
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": CODE})
    assert run_refs(root) == []


def test_ref_anchor_flags_drift_and_past_end_of_file(tmp_path: Path) -> None:
    content = "`src/x.py:5#load`\n`src/x.py:30#LIMIT`\n"
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": CODE})
    drift, past = run_refs(root)
    assert drift.line == 1 and "không còn chứa `load`" in drift.message
    assert "giờ ở dòng 4" in drift.fix  # chỗ mới xác định duy nhất → gợi ý --fix-refs
    assert past.line == 2 and "quá cuối file" in past.message


def test_ref_anchor_name_needs_whole_token(tmp_path: Path) -> None:
    code = 'RULE = "ADR0032-cta-no-logo"\ncta = 1\n'
    root = make_repo(tmp_path, {"docs/a.md": "`src/r.py:1#cta`\n", "src/r.py": code})
    [v] = run_refs(root)
    assert "không còn chứa `cta`" in v.message


def test_ref_anchor_inline_allow(tmp_path: Path) -> None:
    content = "old code `src/x.py:2` <!-- consistency: allow ref-anchor — lịch sử -->\n"
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": CODE})
    assert run_refs(root) == []


def test_ref_anchor_skips_spans_that_are_not_code_refs(tmp_path: Path) -> None:
    # Địa chỉ mạng, giờ, `:N` trần không tên neo/ngữ cảnh; đường dẫn đủ không có → dead_path báo
    content = "`127.0.0.1:8000` `12:30` `:15` `:05` `:05-07` `docs/missing.py:3`\n"
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": CODE})
    assert run_refs(root) == []


def test_ref_anchor_bare_leading_zero_is_a_ref_only_after_a_file(tmp_path: Path) -> None:
    # Không ngữ cảnh: `:05` là phút, như `:15`; sau 1 tên file: `:05` là tham chiếu viết sai
    content = "- the job runs at `:05` past the hour\n- `src/x.py` at `:04#load`\n"
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": CODE})
    assert [(v.line, v.message) for v in run_refs(root)] == [
        (2, "không đọc được tham chiếu `:04#load`")
    ]


def test_ref_anchor_public_docs_never_resolve_to_private_harness(tmp_path: Path) -> None:
    # Tên ngắn `x.py` trùng 1 file harness: tài liệu công khai vẫn phân giải về file công khai ở
    # MỌI chế độ (trước: --all báo "khớp 2 file", --commit thì qua); tài liệu harness thấy cả hai
    files = {
        ".gitignore": ".claude/\n",
        "docs/a.md": "`x.py:4#load`\n",
        "src/x.py": CODE,
        ".claude/hooks/x.py": CODE,
        ".claude/rules/r.md": "`.claude/hooks/x.py:4#load` and `x.py:4#load`\n",
    }
    root = make_repo(tmp_path, files)
    got = [(v.path, v.message) for v in check.run(root, "all", with_pytest=False)]
    assert got == [(".claude/rules/r.md", "`x.py` khớp 2 file")]
    assert check.run(root, "commit", with_pytest=False) == []


def test_ref_anchor_public_doc_pointing_into_harness_is_reported(tmp_path: Path) -> None:
    # dead_path --all cho `.claude/…` qua (file có trên máy / known_untracked ở CI) → ref_anchor
    # phải báo, không bỏ qua im lặng, ở MỌI chế độ (--commit: dead_path chặt báo thêm); tài liệu
    # harness thì trỏ vào harness được
    files = {
        ".gitignore": ".claude/\n",
        "docs/a.md": "`.claude/hooks/g.py:4#load`\n",
        ".claude/hooks/g.py": CODE,
        ".claude/rules/r.md": "`.claude/hooks/g.py:4#load`\n`.claude/hooks/gone.py:4#load`\n",
    }
    root = make_repo(tmp_path, files)
    all_mode = sorted((v.path, v.rule) for v in check.run(root, "all", with_pytest=False))
    # file harness đã xoá, nhắc trong tài liệu harness: dead_path báo, không phải lỗi "công khai"
    assert all_mode == [(".claude/rules/r.md", "dead-path"), ("docs/a.md", check.REF_RULE)]
    commit = {(v.path, v.rule) for v in check.run(root, "commit", with_pytest=False)}
    assert commit == {("docs/a.md", check.REF_RULE), ("docs/a.md", "dead-path")}


def test_report_explains_comment_only_allow_for_ref_anchor() -> None:
    v = check.Violation("ref_anchor", check.REF_RULE, "docs/a.md", 1, "thiếu tên neo", "", "0033")
    assert "CHỈ có chú thích" in check.format_report([v])
    other = check.Violation("forbid", "R-phase", "README.md", 1, "x", "", "0001")
    assert "CHỈ có chú thích" not in check.format_report([other])


def test_ref_anchor_reports_what_it_cannot_read_instead_of_skipping(tmp_path: Path) -> None:
    content = (
        "- `util.py:2#load` matches two files\n"
        "- `src/x.py:L3` `src/x.py:3#a.b` `src/x.py:4 #load`\n"
        "- `:4#load` has no file before it in this item\n"
        "- `nothere.py:2#load` names no file\n"
        "- `src/x.py:04#load` has a leading zero\n"
        "- `src/x.py:1٢#load` has a non-ASCII digit\n"
    )
    files = {"docs/a.md": content, "src/x.py": CODE, "src/a/util.py": CODE, "src/b/util.py": CODE}
    root = make_repo(tmp_path, files)
    messages = [(v.line, v.message) for v in run_refs(root)]
    assert messages == [
        (1, "`util.py` khớp 2 file"),
        (2, "không đọc được tham chiếu `src/x.py:L3`"),
        (2, "không đọc được tham chiếu `src/x.py:3#a.b`"),
        (2, "không đọc được tham chiếu `src/x.py:4 #load`"),
        (3, "`:4#load` không biết thuộc file nào"),
        (4, "không có file `nothere.py`"),
        (5, "không đọc được tham chiếu `src/x.py:04#load`"),
        (6, "không đọc được tham chiếu `src/x.py:1٢#load`"),
    ]


def test_ref_anchor_non_file_mention_keeps_context(tmp_path: Path) -> None:
    # `np.mean` trông như tên file nhưng không có file → không xoá ngữ cảnh `src/x.py`
    content = "`src/x.py` uses `np.mean` at `:4#load`\n"
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": CODE})
    assert run_refs(root) == []


def test_ref_anchor_reads_spans_across_lines_and_scopes_context_per_block(tmp_path: Path) -> None:
    content = (
        "- text with `a code span\n"
        "  that wraps` then `src/x.py:2#load` on the wrapped line\n"
        "\n"
        "| row 1 | `src/x.py:4#load` |\n"
        "| row 2 | `:8#LIMIT` |\n"
        "\n"
        "a mention of `y.py` then `:1#beta`\n"
        "```\n"
        "`src/x.py:2` inside a fenced block is not prose\n"
        "```\n"
    )
    files = {"docs/a.md": content, "src/x.py": CODE, "src/y.py": "beta = 1\n"}
    root = make_repo(tmp_path, files)
    found = [(v.line, v.message) for v in run_refs(root)]
    # dòng 2: span vắt dòng không làm lệch cặp backtick → tham chiếu được đọc (lệch: dòng 2 trống);
    # dòng 5: mỗi dòng bảng là 1 khối, `:8` không mượn file dòng trên; dòng 7: tên ngắn đặt ngữ cảnh
    assert found == [
        (2, "src/x.py:2 không còn chứa `load`"),
        (5, "`:8#LIMIT` không biết thuộc file nào"),
    ]


def test_ref_anchor_double_backtick_spans_and_hash_continuation_lines(tmp_path: Path) -> None:
    content = (
        "a span ``with `inner` ticks`` then `src/x.py:2#load`\n"
        "a span `opened here\n"
        "#30 continues the paragraph` then `src/x.py:2#load`\n"
    )
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": CODE})
    # cả 2 tham chiếu được đọc (và lệch: dòng 2 trống) — không bị cặp backtick lệch che mất
    assert [v.line for v in run_refs(root)] == [1, 3]


def test_ref_anchor_allow_on_previous_line_only_when_comment_only(tmp_path: Path) -> None:
    content = (
        "old `src/x.py:2` <!-- consistency: allow ref-anchor — lịch sử -->\n"
        "current `src/x.py:2#load`\n"
        "<!-- consistency: allow ref-anchor — lịch sử -->\n"
        "old `src/x.py:2`\n"
    )
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": CODE})
    # allow cuối dòng 1 không miễn dòng 2; dòng 3 chỉ có chú thích → miễn dòng 4
    assert [v.line for v in run_refs(root)] == [2]


def test_ref_anchor_ignores_non_markdown_and_excluded_docs(tmp_path: Path) -> None:
    files = {
        "docs/archive/old.md": "`src/x.py:4`\n",
        "src/notes.py": "# `src/x.py:4`\n",
        "src/x.py": CODE,
    }
    root = make_repo(tmp_path, files)
    assert run_refs(root) == []


def test_locate_anchor_prefers_the_definition_line() -> None:
    code = ["value = load(1)", "def load(path):", "    return load"]
    assert check.locate_anchor(code, "load") == 2
    assert check.locate_anchor(["a = x", "b = x"], "x") is None  # 2 chỗ, không định nghĩa
    assert check.locate_anchor(["print(x)"], "x") == 1  # 1 chỗ duy nhất


def test_fix_refs_moves_unique_anchor_and_keeps_ambiguous_one(tmp_path: Path) -> None:
    code = "\n\nX = 1\ndef load(path):\n    return path\nprint(X)\n"
    content = "`src/x.py:1-2#load` · `:2#X` · `:1#path`\r\nkeep CRLF\r\n"
    root = make_repo(tmp_path, {"docs/a.md": "", "src/x.py": code})
    # bytes: write_text trên Windows tự đổi "\n" → "\r\n" (thành "\r\r\n")
    (root / "docs/a.md").write_bytes(content.encode("utf-8"))
    cfg = check.load_config(root)
    tracked = check.tracked_files(root)
    moved = check.fix_ref_anchors(root, tracked, tracked, cfg)
    after = (root / "docs/a.md").read_bytes().decode("utf-8")
    # `load`: định nghĩa duy nhất ở dòng 4, khoảng giữ độ rộng 2 dòng; `X`: định nghĩa ở dòng 3;
    # `path` ở 2 dòng (4, 5), không dòng nào định nghĩa nó → giữ nguyên để người chọn
    assert moved == 2
    assert after == "`src/x.py:4-5#load` · `:3#X` · `:1#path`\r\nkeep CRLF\r\n"
    [left] = run_refs(root)
    assert "`path`" in left.message


def test_fix_refs_follows_the_code_diff_and_keeps_a_usage_line(tmp_path: Path) -> None:
    # Ở HEAD tham chiếu trỏ đúng dòng DÙNG `rows` (dòng 3), không phải dòng định nghĩa (dòng 2);
    # code chèn 2 dòng phía trên → dời theo diff giữ dòng dùng (5), không nhảy sang định nghĩa (4)
    code = "import os\nrows = load()\ntotal = sum(rows)\n"
    root = make_repo(tmp_path, {"docs/a.md": "`src/x.py:3#rows`\n", "src/x.py": code})
    (root / "src/x.py").write_text("# new\n# lines\n" + code, encoding="utf-8")
    cfg = check.load_config(root)
    tracked = check.tracked_files(root)
    assert check.fix_ref_anchors(root, tracked, tracked, cfg) == 1
    assert (root / "docs/a.md").read_text(encoding="utf-8") == "`src/x.py:5#rows`\n"
    assert run_refs(root) == []


def test_fix_refs_leaves_allowed_lines_and_new_files_without_head(tmp_path: Path) -> None:
    content = (
        "new file `src/new.py:1#gamma`\n"
        "history `src/x.py:1#load` <!-- consistency: allow ref-anchor — lịch sử -->\n"
    )
    root = make_repo(tmp_path, {"docs/a.md": content, "src/x.py": CODE})
    # file mới chưa có ở HEAD → không có diff để dời, quay về chỗ duy nhất của Tên
    (root / "src/new.py").write_text("\n\ngamma = 3\n", encoding="utf-8")
    cfg = check.load_config(root)
    known = check.tracked_files(root) + ["src/new.py"]
    assert check.fix_ref_anchors(root, known, known, cfg) == 1
    after = (root / "docs/a.md").read_text(encoding="utf-8").splitlines()
    assert after[0] == "new file `src/new.py:3#gamma`"
    assert after[1].startswith("history `src/x.py:1#load`")  # dòng có allow: không dời


def test_fix_refs_rewrites_inside_a_spaced_double_backtick_span(tmp_path: Path) -> None:
    code = "\n\ndef load(path):\n    return path\n"
    root = make_repo(tmp_path, {"docs/a.md": "see `` src/x.py:1#load `` here\n", "src/x.py": code})
    cfg = check.load_config(root)
    tracked = check.tracked_files(root)
    assert check.fix_ref_anchors(root, tracked, tracked, cfg) == 1
    after = (root / "docs/a.md").read_text(encoding="utf-8")
    assert after == "see `` src/x.py:3#load `` here\n"  # dấu cách 2 bên giữ nguyên


def test_fix_refs_cli_keeps_json_output_clean(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    code = "\n\ndef load(path):\n    return path\n"
    root = make_repo(tmp_path, {"docs/a.md": "`src/x.py:1#load`\n", "src/x.py": code})
    monkeypatch.chdir(root)
    assert check.main(["--fix-refs", "--json", "--no-pytest"]) == 0
    out, err = capsys.readouterr()
    assert json.loads(out) == []  # thông báo "đã dời" ra stderr, không làm hỏng JSON
    assert "đã dời số dòng của 1 tham chiếu" in err
    assert (root / "docs/a.md").read_text(encoding="utf-8") == "`src/x.py:3#load`\n"


def test_fix_refs_flag_requires_all_mode() -> None:
    with pytest.raises(SystemExit) as exc:
        check.main(["--fix-refs", "--staged"])
    assert exc.value.code == 2


# --- readme_sync ----------------------------------------------------------------------


def test_readme_shape_mismatch_is_reported(tmp_path: Path) -> None:
    same = "# T\n## A\n| a |\n|---|\n"
    root = make_repo(
        tmp_path,
        {"README.md": same, "README.vi.md": same, "README.fr.md": "# T\n| a |\n|---|\n"},
    )
    [v] = check.check_readme_sync(root, staged=None)
    assert v.path == "README.fr.md" and "headings" in v.message


def test_readme_must_change_together_when_staged(tmp_path: Path) -> None:
    same = "# T\n"
    root = make_repo(tmp_path, {"README.md": same, "README.vi.md": same, "README.fr.md": same})
    rules = [v.rule for v in check.check_readme_sync(root, staged=["README.md"])]
    assert rules == ["readme-together"]
    staged_all = ["README.md", "README.vi.md", "README.fr.md"]
    assert check.check_readme_sync(root, staged=staged_all) == []


def test_commit_mode_scans_whole_repo_but_keeps_readme_together(tmp_path: Path) -> None:
    # Lỗ hổng 2026-10-01: pre-commit chỉ quét file stage → vi phạm ở file KHÁC lọt qua.
    same = "# T\n"
    files = {"README.md": same, "README.vi.md": same, "README.fr.md": same}
    root = make_repo(tmp_path, {**files, "docs/old.md": "ok\n"}, PHASE_RULE)
    (root / "docs/old.md").write_text("Phase 1 plan\n", encoding="utf-8")  # sửa, không stage
    (root / "README.md").write_text("# T\n\nx\n", encoding="utf-8")
    _git(root, "add", "README.md")

    def rules(mode: str) -> list[str]:
        return sorted(v.rule for v in check.run(root, mode, with_pytest=False))

    assert rules("staged") == ["readme-together"]  # bỏ lọt docs/old.md
    assert rules("commit") == ["R-phase", "readme-together"]
    assert rules("all") == ["R-phase"]  # --all không biết file nào đang stage


# --- stale_asset ----------------------------------------------------------------------

ASSET_RULE = """
[[stale_asset]]
id = "R-shot"
adr = "0001"
path = "docs/shot.png"
"""


def test_asset_older_than_adr_is_stale_until_regenerated(tmp_path: Path) -> None:
    root = make_repo(tmp_path, {"docs/shot.png": "old"}, ASSET_RULE)
    adr = root / "docs/decisions/0001-x.md"
    adr.parent.mkdir(parents=True, exist_ok=True)
    adr.write_text("# ADR\n", encoding="utf-8")
    _git(root, "add", "-A")
    _git(root, "commit", "-q", "-m", "adr", date="2026-02-01T00:00:00")
    cfg = check.load_config(root)
    assert [v.rule for v in check.check_stale_assets(root, cfg)] == ["R-shot"]

    (root / "docs/shot.png").write_text("new", encoding="utf-8")
    assert check.check_stale_assets(root, cfg) == []  # đang làm lại trong working tree
    _git(root, "add", "-A")
    _git(root, "commit", "-q", "-m", "regen", date="2026-03-01T00:00:00")
    assert check.check_stale_assets(root, cfg) == []


def test_asset_regenerated_with_same_timestamp_or_same_commit_is_fresh(tmp_path: Path) -> None:
    # Squash/rebase merge trên GitHub: cùng committer date, hoặc ADR + ảnh trong 1 commit.
    # So theo timestamp (`<=`) từng báo sai vĩnh viễn; so theo tổ tiên commit thì đúng.
    root = make_repo(tmp_path, {"docs/shot.png": "old"}, ASSET_RULE)
    cfg = check.load_config(root)
    adr = root / "docs/decisions/0001-x.md"
    adr.parent.mkdir(parents=True, exist_ok=True)
    adr.write_text("# ADR\n", encoding="utf-8")
    _git(root, "add", "-A")
    _git(root, "commit", "-q", "-m", "adr", date="2026-02-01T00:00:00")
    (root / "docs/shot.png").write_text("new", encoding="utf-8")
    _git(root, "add", "-A")
    _git(root, "commit", "-q", "-m", "regen", date="2026-02-01T00:00:00")  # cùng giây
    assert check.check_stale_assets(root, cfg) == []

    (tmp_path / "sq").mkdir()
    squashed = make_repo(tmp_path / "sq", {"docs/shot.png": "x"}, ASSET_RULE)
    sq_adr = squashed / "docs/decisions/0001-x.md"
    sq_adr.parent.mkdir(parents=True, exist_ok=True)
    sq_adr.write_text("# ADR\n", encoding="utf-8")
    (squashed / "docs/shot.png").write_text("new", encoding="utf-8")
    _git(squashed, "add", "-A")
    _git(squashed, "commit", "-q", "-m", "adr + regen", date="2026-02-01T00:00:00")
    assert check.check_stale_assets(squashed, check.load_config(squashed)) == []


def test_commit_mode_accepts_tracked_dirs_and_module_refs(tmp_path: Path) -> None:
    files = {
        "docs/a.md": "See `src/pkg/mod.func` and `src/pkg` and `src/pkg/`\n",
        "src/pkg/mod.py": "def func() -> None: ...\n",
    }
    root = make_repo(tmp_path, files)
    assert check.run(root, "commit", with_pytest=False) == []


def test_commit_mode_dead_path_requires_tracked_file(tmp_path: Path) -> None:
    # Doc đã track nhắc file chưa `git add`: trên đĩa có, ở clone sạch / CI thì không
    root = make_repo(tmp_path, {"docs/a.md": "See `src/new_mod.py`\n"})
    (root / "src").mkdir()
    (root / "src/new_mod.py").write_text("x = 1\n", encoding="utf-8")  # chưa track
    assert [v.rule for v in check.run(root, "all", with_pytest=False)] == []
    assert [v.rule for v in check.run(root, "commit", with_pytest=False)] == ["dead-path"]
    _git(root, "add", "src/new_mod.py")
    assert check.run(root, "commit", with_pytest=False) == []


def test_all_mode_scans_private_harness_on_disk_only(tmp_path: Path) -> None:
    # ADR-0027: `.claude/` gitignored (kho git riêng) — --all vẫn quét harness trên đĩa để
    # /decision-sweep phủ skill/agent; bỏ worktree, kho git riêng, file cục bộ; --commit không thấy
    files = {
        ".gitignore": ".claude/\n",
        ".claude/skills/x/SKILL.md": "Status: Phase 1\n",
        ".claude/worktrees/w/README.md": "Status: Phase 1\n",
        ".claude/.git/description": "Status: Phase 1\n",
        ".claude/skills/x/.git/config": "Status: Phase 1\n",
        ".claude/settings.local.json": '{"note": "Phase 1"}\n',
        ".claude/agent-memory-local/notes.md": "Status: Phase 1\n",
        ".claude/agent-memory/researcher/notes.md": "Status: Phase 1\n",
    }
    root = make_repo(tmp_path, files, PHASE_RULE)
    assert check.tracked_files(root) == [".gitignore", check.INVARIANTS_PATH]
    assert [(v.path, v.rule) for v in check.run(root, "all", with_pytest=False)] == [
        (".claude/skills/x/SKILL.md", "R-phase")
    ]
    assert check.run(root, "commit", with_pytest=False) == []


def test_all_mode_does_not_scan_a_still_tracked_harness_twice(tmp_path: Path) -> None:
    # Checkout cũ chưa gitignore `.claude/` (còn track) → file vừa ở ls-files vừa trên đĩa
    root = make_repo(tmp_path, {".claude/skills/x/SKILL.md": "Status: Phase 1\n"}, PHASE_RULE)
    _git(root, "add", "-f", ".claude")  # -f: gitignore toàn cục của máy có thể ẩn `.claude/`
    assert ".claude/skills/x/SKILL.md" in check.tracked_files(root)
    got = [(v.path, v.rule) for v in check.run(root, "all", with_pytest=False)]
    # --all cũng chặn harness bị track (CI chỉ chạy --all) — 1 lần mỗi luật, không lặp
    assert sorted(got) == [
        (".claude/skills/x/SKILL.md", "ADR0027-harness-not-tracked"),
        (".claude/skills/x/SKILL.md", "R-phase"),
    ]


def test_harness_files_empty_without_claude_dir(tmp_path: Path) -> None:
    # CI / clone mới / worktree chưa copy harness: không có `.claude/` → không lỗi, không file
    assert check.harness_files(make_repo(tmp_path, {"README.md": "ok\n"})) == []


def test_harness_paths_checked_on_disk_when_harness_present(tmp_path: Path) -> None:
    # `.claude/**` trong known_untracked chỉ cho qua khi máy không có harness; có harness thì
    # đường dẫn gõ sai phải bị bắt ở cả --all lẫn --commit (ADR-0027)
    files = {
        ".gitignore": ".claude/\n",
        "docs/a.md": "Hook `.claude/hooks/sesion_status.py`, `.claude/worktrees/x`\n",
        ".claude/hooks/session_status.py": "x = 1\n",
        ".claude/settings.json": "{}\n",
    }
    root = make_repo(tmp_path, files)
    toml = BASE_TOML.replace('["data/**"]', '["data/**", ".claude", ".claude/**"]')
    (root / check.INVARIANTS_PATH).write_text(toml, encoding="utf-8")
    for mode in ("all", "commit"):
        got = [v.message for v in check.run(root, mode, with_pytest=False)]
        assert len(got) == 1 and ".claude/hooks/sesion_status.py" in got[0], mode
    (root / "docs/a.md").write_text("Hook `.claude/hooks/session_status.py`\n", encoding="utf-8")
    assert check.run(root, "all", with_pytest=False) == []
    # Máy không có harness (CI/clone): known_untracked cho qua, kể cả đường dẫn sai
    (root / "docs/a.md").write_text("Hook `.claude/hooks/sesion_status.py`\n", encoding="utf-8")
    (root / ".claude/hooks/session_status.py").unlink()
    (root / ".claude/hooks").rmdir()
    (root / ".claude/settings.json").unlink()
    # `.claude/` chỉ còn phần cục bộ (worktree chưa copy harness) → vẫn coi là không có harness
    (root / ".claude/settings.local.json").write_text("{}\n", encoding="utf-8")
    assert check.run(root, "commit", with_pytest=False) == []
    (root / ".claude/settings.local.json").unlink()
    (root / ".claude").rmdir()
    assert check.run(root, "commit", with_pytest=False) == []


def test_every_mode_blocks_force_added_harness(tmp_path: Path) -> None:
    # `git add -f` vượt `.gitignore` → harness riêng tư lọt vào repo public (ADR-0027);
    # --all = CI, lưới thứ hai khi commit lọt pre-commit
    files = {".gitignore": ".claude/\n", ".claude/hooks/x.py": "x = 1\n"}
    root = make_repo(tmp_path, files)
    assert check.run(root, "commit", with_pytest=False) == []
    _git(root, "add", "-f", ".claude/hooks/x.py")
    for mode in ("commit", "staged", "all"):
        got = [(v.rule, v.path) for v in check.run(root, mode, with_pytest=False)]
        assert got == [("ADR0027-harness-not-tracked", ".claude/hooks/x.py")], mode


# --- doc_limits + chỉ mục ADR ---------------------------------------------------------


def test_doc_limits_and_adr_index(tmp_path: Path) -> None:
    rules = '\n[[max_lines]]\npath = "CLAUDE.md"\nmax = 2\n'
    files = {
        "CLAUDE.md": "a\nb\nc\n",
        "docs/decisions/README.md": "| [0001](0001-a.md) |\n",
        "docs/decisions/0000-template.md": "",
        "docs/decisions/0001-a.md": "- **Trạng thái**: Accepted\n- **Ngày**: 2026-09-30\n",
        "docs/decisions/0002-b.md": "- **Trạng thái**: Accepted\n",
    }
    root = make_repo(tmp_path, files, rules)
    got = sorted(
        (v.rule, v.path)
        for v in check.check_doc_limits(root, check.load_config(root), check.tracked_files(root))
    )
    assert got == [
        ("adr-fields", "docs/decisions/0002-b.md"),
        ("adr-index", "docs/decisions/0002-b.md"),
        ("max-lines:CLAUDE.md", "CLAUDE.md"),
    ]


# --- count_fact -----------------------------------------------------------------------


def test_count_fact_flags_stale_numbers_only(tmp_path: Path) -> None:
    rules = """
[[count_fact]]
id = "R-count"
pattern = '(?P<n>\\d+)(%20|\\s)+tests?'
paths = ["README*.md"]
"""
    content = "![b](tests-183%20passing)\nWe have 183 tests.\nOld: 99 tests.\n"
    root = make_repo(tmp_path, {"README.md": content}, rules)
    cfg = check.load_config(root)
    got = check.check_count_facts(root, ["README.md"], cfg, actual=183)
    assert [v.line for v in got] == [3]


def test_commit_mode_does_not_count_untracked_test_files(tmp_path: Path) -> None:
    # File test dở dang chưa `git add` không thuộc commit → không được làm sai số đếm
    rules = """
[[count_fact]]
id = "R-count"
pattern = '(?P<n>\\d+) tests?'
paths = ["README*.md"]
"""
    test_src = "def test_x() -> None:\n    assert True\n"
    root = make_repo(tmp_path, {"README.md": "1 test\n", "tests/test_a.py": test_src}, rules)
    (root / "tests/test_wip.py").write_text(test_src, encoding="utf-8")  # chưa track
    assert check.collected_test_count(root) == 2
    assert [v.rule for v in check.run(root, "all")] == ["R-count"]  # --all: báo để cập nhật
    assert check.run(root, "commit") == []


# --- sổ luật thật ---------------------------------------------------------------------


def test_real_invariants_catch_known_lapses(tmp_path: Path) -> None:
    """7 kiểu lỗi thời tìm thấy ngày 2026-09-30 phải luôn bị luật thật bắt."""
    lapses = {
        "ADR0001-phase12": "![Status](https://img.shields.io/badge/status-Phase%201-orange)",
        "KB-no-separate-vectorstore": "cần vector store riêng (Chroma/FAISS)",
        "ADR0003-sprint-steps": "việc của RAG — Bước 10, hoãn",
        "ADR0003-old-docs": "xem decisions log trong architecture.md",
        "FACT-design-sync-direction": "Chạy `/design-sync` để pull component",
        "DATA-replies-are-author": "the 1,285 audience/self-replies",
        "ADR0001-coming-soon": "phân loại live/coming soon",
    }
    root = tmp_path / "repo"
    (root / "docs/decisions").mkdir(parents=True)
    real_toml = (REPO_ROOT / check.INVARIANTS_PATH).read_text(encoding="utf-8")
    (root / check.INVARIANTS_PATH).write_text(real_toml, encoding="utf-8")
    notes = root / "docs/claude/notes.md"
    notes.parent.mkdir(parents=True)
    notes.write_text("\n".join(lapses.values()) + "\n", encoding="utf-8")
    multi = "Decisions, documented in full in\n[`docs/claude/architecture.md`].\n"
    (root / "readme_like.md").write_text(multi, encoding="utf-8")

    cfg = check.load_config(root)
    found = {
        v.rule for v in check.check_forbid(root, ["docs/claude/notes.md", "readme_like.md"], cfg)
    }
    assert set(lapses) | {"ADR0003-decisions-location"} <= found


def test_real_invariants_do_not_flag_threads_api_enum(tmp_path: Path) -> None:
    root = tmp_path / "repo"
    (root / "docs/decisions").mkdir(parents=True)
    real_toml = (REPO_ROOT / check.INVARIANTS_PATH).read_text(encoding="utf-8")
    (root / check.INVARIANTS_PATH).write_text(real_toml, encoding="utf-8")
    (root / "m.py").write_text('CAROUSEL_ALBUM = "CAROUSEL_ALBUM"\n', encoding="utf-8")
    assert check.check_forbid(root, ["m.py"], check.load_config(root)) == []


@pytest.mark.parametrize(
    ("rule", "text", "flagged"),
    [
        # ADR-0016: model cũ, kể cả cuối câu; không bắt đời mới hơn
        ("ADR0016-opus-labeling", "Clusters are labeled by claude-opus-5.", True),
        ("ADR0016-opus-labeling", "`claude-opus-5`", True),
        ("ADR0016-opus-labeling", "fallback: claude-opus-5-5", False),
        ("ADR0016-opus-labeling", "claude-opus-5.5 or claude-opus-50", False),
        ("ADR0016-prompt-caching", "Claude API (cluster labeling + prompt caching)", True),
        ("ADR0016-prompt-caching", "uses Prompt-Caching", True),
        ("ADR0016-prompt-caching", "mise en cache du prompt", True),
        ("ADR0016-prompt-caching", "Threads API client with response caching", False),
        # ADR-0017: job NLP không còn chạy đêm
        ("ADR0017-nlp-3am", "`ThreadsAI_NLPClusterJob_Daily` (3h sáng)", True),
        ("ADR0017-nlp-3am", "(hằng ngày 3h: src/pipeline/nlp_cluster_job)", True),
        ("ADR0017-nlp-3am", "the NLP job runs at 3:00 AM", True),
        ("ADR0017-nlp-3am", "recluster lúc 03h00", True),
        ("ADR0017-nlp-3am", "nightly cluster refresh", True),
        ("ADR0017-nlp-3am", "chi phí gom cụm hằng đêm", True),
        ("ADR0017-nlp-3am", "chi phí đặt tên hằng đêm thấp hơn", True),
        ("ADR0017-nlp-3am", "NLP job at 3h30", True),
        ("ADR0017-nlp-3am", "NLP job daily at 12:30", False),
        ("ADR0017-nlp-3am", "3 amplification metrics per cluster", False),
        ("ADR0017-nlp-3am", "cluster 3 among 9", False),
        ("ADR0017-nlp-3am", "delta amplification over 3h -> 2.0/h", False),
        ("ADR0017-nlp-3am", "snapshot every 4h", False),
        ("ADR0017-old-script", "run scripts/set_job_actions.ps1", True),
        ("ADR0017-old-script", "run scripts/configure_jobs.ps1", False),
    ],
)
def test_real_rules_for_model_and_schedule_decisions(
    tmp_path: Path, rule: str, text: str, flagged: bool
) -> None:
    root = tmp_path / "repo"
    (root / "docs/decisions").mkdir(parents=True)
    real_toml = (REPO_ROOT / check.INVARIANTS_PATH).read_text(encoding="utf-8")
    (root / check.INVARIANTS_PATH).write_text(real_toml, encoding="utf-8")
    notes = root / "docs/claude/notes.md"  # nằm trong `paths` của luật prompt-caching
    notes.parent.mkdir(parents=True)
    notes.write_text(text + "\n", encoding="utf-8")
    found = {
        v.rule for v in check.check_forbid(root, ["docs/claude/notes.md"], check.load_config(root))
    }
    assert (rule in found) is flagged


def test_real_sprint_step_rule_ignores_procedure_numbering_in_skills(tmp_path: Path) -> None:
    root = tmp_path / "repo"
    (root / "docs/decisions").mkdir(parents=True)
    real_toml = (REPO_ROOT / check.INVARIANTS_PATH).read_text(encoding="utf-8")
    (root / check.INVARIANTS_PATH).write_text(real_toml, encoding="utf-8")
    skill = root / ".claude/skills/x/SKILL.md"
    skill.parent.mkdir(parents=True)
    skill.write_text("## Bước 1 — Quyết định\n", encoding="utf-8")
    code = root / "src/m.py"
    code.parent.mkdir(parents=True)
    code.write_text("# việc của RAG — Bước 10, hoãn\n", encoding="utf-8")
    cfg = check.load_config(root)
    files = [".claude/skills/x/SKILL.md", "src/m.py"]
    got = [(v.path, v.rule) for v in check.check_forbid(root, files, cfg)]
    assert ("src/m.py", "ADR0003-sprint-steps") in got
    assert all(path != ".claude/skills/x/SKILL.md" for path, _ in got)


# Luật học được từ lượt /decision-sweep đầu tiên (consistency-auditor): mỗi luật 1 ví dụ
# PHẢI khớp và 1 ví dụ KHÔNG được khớp, lấy từ chính phát hiện thật trong repo.
LEARNED_RULES = [
    # ADR-0023: UI không đọc `.mean` để hiển thị (khai báo field `mean: number` vẫn hợp lệ)
    (
        "ADR0023-mean-on-ui",
        "src/dashboard/src/components/KpiStrip.tsx",
        "  return `mean ${stats.mean.toFixed(2)}% · n=${stats.n}${",
        "  return `IQR ${stats.iqr_low.toFixed(2)}–${stats.iqr_high.toFixed(2)}% · n=${stats.n}${",
    ),
    (
        "ADR0023-mean-on-ui",
        "src/dashboard/src/lib/api.ts",
        "      : `mean ${formatPercent(engagement.mean)} · IQR`",
        "  mean: number;",
    ),
    (
        "ADR0023-mean-on-ui",
        "README.md",
        "Median and mean reported together (never a lone mean), IQR and sample-size flags",
        "Median with IQR and a sample-size flag on every bucket (the mean is pulled up",
    ),
    (
        "ADR0023-mean-on-ui",
        "src/dashboard/src/components/HeroBand.tsx",
        "  const { median, mean } = stats;",
        "  const { median, n } = stats;",
    ),
    # ADR-0023 (review): engine cũ viết tắt "MWU" / gạch en / "… U test"
    (
        "ADR0023-old-test-engine",
        "docs/design/topics-proposal.md",
        "| Cliff's δ, p | B | `compare_groups()` có MWU + δ + bootstrap CI |",
        "| Cliff's δ, p | B | `compare_groups()` có Brunner-Munzel + δ + CI của δ |",
    ),
    (
        "ADR0023-old-test-engine",
        "README.md",
        "group comparisons use a Mann–Whitney U test",
        "Mann-Whitney is kept only as a sensitivity check",
    ),
    # ADR-0023 (lượt auditor 1): diễn đạt lại "mean là số phụ" — không bắt câu nói mean không hiện
    (
        "ADR0023-mean-secondary",
        "README.md",
        "- **Median-as-headline, mean-as-secondary — never a pooled ratio.** A single windowed",
        "  but not shown: a few breakout posts pull it up.",
    ),
    (
        "ADR0023-mean-secondary",
        "src/dashboard/src/components/HeroBand.tsx",
        '// docs/claude/data-model.md). Mean/n đi kèm ngay dưới, "2 con số nên đi cùng',
        "// docs/claude/data-model.md). IQR/n đi kèm ngay dưới (không hiện mean — ADR-0023)",
    ),
    # ADR-0023: CI chính là CI của δ từ Brunner-Munzel — không bắt bootstrap mô tả chênh median
    (
        "ADR0023-bootstrap-ci-primary",
        ".claude/rules/nlp-research.md",
        "n → median/IQR → effect size (Cliff's δ) → CI (bootstrap) →",
        "- `median_diff_ci_*`: bootstrap percentile của chênh median — chỉ mô tả.",
    ),
    # ADR-0023 Việc 3: so sánh topic đã live — câu cũ nói "next" / chỉ có báo cáo offline
    (
        "ADR0023-topic-tests-next",
        "src/dashboard/src/components/LandingTechStack.tsx",
        '      body: "… excluded and counted. Per-topic comparisons are next.",',
        '      body: "… Per-topic tests are computed by the daily job after each clustering run.",',
    ),
    (
        "ADR0023-topic-tests-next",
        "docs/design/topics-proposal.md",
        "| Cliff's δ, p, p Holm | B | `holm_adjust` có; API theo topic chưa có (Việc 3) |",
        "| Cliff's δ, p, p Holm | B | `holm_adjust` có; API `GET /topics/comparisons` |",
    ),
    (
        "ADR0023-topic-tests-next",
        "docs/claude/architecture.md",
        "| Thống kê | median/IQR — engine live, so sánh theo topic trên dashboard: next | Live |",
        "| Thống kê | median/IQR — so sánh topic tính trong job NLP, landing live | Live |",
    ),
    (
        "ADR0023-job-steps-three",
        ".claude/skills/recluster/SKILL.md",
        "- … → import + đặt tên (Windows), dừng ở bước lỗi đầu tiên.",
        "- … → import + đặt tên (Windows) → so sánh topic (bước cuối; lỗi chỉ đánh dấu `stale`).",
    ),
    (
        "ADR0023-more-engagement-question",
        "docs/design/topics-proposal.md",
        "3. **Panel 1 — Which topics get more engagement than the channel?**",
        "3. **Panel 1 — Which topics get a higher engagement rate than the rest of the channel?**",
    ),
    # ADR-0024: luật bền (ADR-0036) chưa áp → không câu khẳng định (cả chuỗi sinh động)
    (
        "ADR0024-topic-claim",
        "src/dashboard/src/components/LandingProof.tsx",
        "        ? ` Its posts tend to get a ${hoveredVerdict} rate than the rest of the channel`",
        "        ? ` A lead, not a finding: δ ${signed(row.effect_size)} vs the rest`",
    ),
    # ADR-0025: số liệu công khai do API trên Vercel phục vụ — không qua tunnel về laptop
    (
        "ADR0025-tunnel-backend",
        "src/main.py",
        "# lên Vercel + backend qua ngrok tunnel, không hardcode domain tạm vào code.",
        "# CORS_ALLOW_ORIGINS: domain dashboard trên Vercel (ADR-0025), không hardcode vào code.",
    ),
    (
        "ADR0025-tunnel-backend",
        "README.md",
        "Numbers are served via a tunnel.",
        "Numbers are served by the read-only API on Vercel.",
    ),
    (
        "ADR0025-tunnel-backend",
        "docs/claude/dev-rules.md",
        "Demo: chạy `cloudflared` rồi mở link tạm.",
        "Demo: mở link bản preview trên Vercel.",
    ),
    (
        "ADR0025-tunnel-backend",
        "docs/status.md",
        "- Backend: tunnel về laptop cho bản demo.",
        "- Backend là Vercel Python Function (ADR-0025).",
    ),
    (
        "ADR0025-tunnel-backend",
        "src/dashboard/README.md",
        "`NEXT_PUBLIC_API_BASE_URL=https://abc.trycloudflare.com`",
        "`NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`",
    ),
    # ADR-0025: API deploy công khai, chỉ đọc — không còn "internal"
    (
        "ADR0025-internal-api",
        "src/main.py",
        '    description="Internal analytics API for the Threads channel @thydilammuon.",',
        '    description="Read-only analytics API for the Threads channel @thydilammuon.",',
    ),
    # ADR-0023 (auditor cuối): câu nói quá về độ đúng mức của bản hoán vị
    (
        "ADR0023-perm-claim-overstated",
        "src/analysis/significance.py",
        "  dựng bằng cách xáo nhãn nhóm → không vượt mức báo động giả ở cả 2",
        "  dựng bằng cách xáo nhãn nhóm → ở ngưỡng Holm không vượt mức đạt được",
    ),
    # ADR-0023 (auditor cuối): p xấp xỉ chuẩn của mockup cũ không còn là cách tính số thật
    (
        "ADR0023-normal-approx-p",
        "docs/design/topics-proposal.md",
        "Mockup sẽ dùng lại số loại B (`landing.dc.html`, p xấp xỉ chuẩn, không hiệu chỉnh ties).",
        "Số thật tính bằng `compare_groups()` (Brunner-Munzel hoán vị, ADR-0023).",
    ),
    # ADR-0023 (auditor cuối): họ Holm tính cả topic quá nhỏ để có câu kết luận
    (
        "ADR0023-holm-family-wording",
        ".claude/rules/nlp-research.md",
        "So sánh nhiều nhóm → hiệu chỉnh Holm, 1 họ = mọi phép so có kết luận trên cùng 1 trang.",
        "So sánh nhiều nhóm → hiệu chỉnh Holm, 1 họ = mọi phép so có p xác định trên cùng 1 trang.",
    ),
    # ADR-0023: nhóm so sánh đã chốt — chỉ còn chờ endpoint
    (
        "ADR0023-holm-wait",
        "src/main.py",
        "    # (so sánh topic vs nhóm khác + Holm chờ Việc 1 chốt nhóm so sánh);",
        "    # (so sánh topic vs phần còn lại + Holm: endpoint ở Việc 3, ADR-0023);",
    ),
    # ADR-0023: Mann-Whitney là engine cũ — không bắt câu nói nó là phân tích độ nhạy
    (
        "ADR0023-old-test-engine",
        "src/dashboard/src/components/LandingTechStack.tsx",
        "median/IQR live · Mann-Whitney U + Cliff's δ + bootstrap CI + Holm in src/analysis",
        "median/IQR live · Brunner-Munzel test + Cliff's δ with CI + Holm in src/analysis",
    ),
    (
        "ADR0023-old-test-engine",
        "docs/claude/data-model.md",
        "    p_value: float | None          # Mann-Whitney U, two-sided; None nếu 1 nhóm rỗng",
        "- Mann-Whitney vẫn tính (`p_value_mann_whitney`) làm phân tích độ nhạy.",
    ),
    # ADR-0022: token từ khoá theo âm tiết là mô tả cũ (không bắt câu nói về văn bản embed)
    (
        "ADR0022-syllable-keywords",
        "src/nlp/topic_profile.py",
        "Token: tiếng Việt viết tách âm tiết bằng dấu cách, nên 1 token = 1 âm tiết; dùng thêm",
        "Token cho từ khoá (ADR-0022): tách TỪ bằng underthesea (`word_tokenize`) để từ ghép",
    ),
    (
        "ADR0022-syllable-keywords",
        "docs/claude/data-model.md",
        "- Từ khoá cụm: **c-TF-IDF** (`src/nlp/topic_profile.py`) trên âm tiết + bigram, chỉ term",
        "- Từ khoá cụm: **c-TF-IDF** (`src/nlp/topic_profile.py`) trên từ (underthesea) + bigram",
    ),
    # ADR-0026: bản logo lặp liên tục đã bỏ — bắt chỗ dùng, không bắt khai báo kiểu ở BrandLogo
    (
        "ADR0026-loop-logo",
        "src/dashboard/src/components/LandingHero.tsx",
        '        <BrandLogo variant="lockup-animated" height={64} />',
        '        <BrandLogo variant="lockup-replay" height={64} />',
    ),
    # ADR-0026: câu cũ "chỉ hero chuyển động / topbar tĩnh 28px"
    (
        "ADR0026-static-topbar-claim",
        "docs/claude/design-system.md",
        "- Hero landing: `lockup-animated` (lặp) 64px — chỗ duy nhất logo chuyển động",
        "- Hero landing: `lockup-replay` 64px — phát lại mỗi 15 giây (ADR-0026)",
    ),
    (
        "ADR0026-static-topbar-claim",
        "docs/design/brand-assets.md",
        "Topbar dashboard: lockup tĩnh 28px kèm tagline",
        "Topbar dashboard: `lockup-replay` 36px kèm tagline 15px",
    ),
    (
        "ADR0026-hero-only-motion",
        "docs/status.md",
        "favicon `app/icon.svg`; chuyển động chỉ ở hero landing.",
        "favicon `app/icon.svg`; footer landing lockup tĩnh 24px.",
    ),
    (
        "ADR0026-hero-only-motion",
        "docs/design/brand-assets.md",
        "- `BrandLogo.tsx` (`lockup` / `lockup-animated` / `mark`; bản động bọc `<picture>`)",
        "- `BrandLogo.tsx` (`lockup` / `lockup-replay` / `mark`)",
    ),
    # ADR-0021: chữ "@" giữ chỗ trước logo Unknot (không bắt import alias "@/components")
    (
        "ADR0021-placeholder-logo",
        "src/dashboard/src/components/Nav.tsx",
        '            <span className="text-sm font-semibold leading-none">@</span>',
        'import { BrandLogo } from "@/components/BrandLogo";',
    ),
    (
        "ADR0021-placeholder-logo",
        "src/dashboard/mockups/overview-amber.dc.html",
        '<i class="ph ph-at" style="font-size:15px"></i>',
        "<span>thydilammuon</span>",
    ),
    # ADR-0012: tên cũ của share_rate / nhãn cũ — chỉ tên định danh, không bắt `share_rate`
    (
        "ADR0012-old-share-name",
        "src/main.py",
        "    top_by_virality: list[TopPostEntry]",
        "    top_by_share_rate: list[TopPostEntry]",
    ),
    (
        "ADR0012-old-share-name",
        "docs/claude/data-model.md",
        "Nhãn phái sinh `is_viral()` trong `src/analysis/virality.py`",
        "Tầng reach `assign_reach_tiers()` trong `src/analysis/reach.py`",
    ),
    # ADR-0012: chữ cũ ở mọi dạng (EN/FR, hoa/thường), không bắt từ chứa "viral" ở giữa
    (
        "ADR0012-old-label-wording",
        "README.fr.md",
        "Une seule publication virale tire la moyenne",
        "Une seule publication hors norme tire la moyenne",
    ),
    (
        "ADR0012-old-label-wording",
        "src/dashboard/src/components/KpiStrip.tsx",
        '      label: "Virality",',
        '      label: "Share rate",',
    ),
    (
        "ADR0012-old-label-wording",
        "src/dashboard/src/lib/api.ts",
        "  topByVirality: TopPostEntry[];",
        "  antiviralNote: string;",
    ),
    (
        "ADR0012-old-label-wording",
        "src/analysis/reach.py",
        "def is_viral_post(views: int) -> bool:",
        "def share_rate(insights: PostInsights) -> float:",
    ),
    # ADR-0012 (auditor): views thô gọi là "reach" trong thẻ Popularity
    (
        "ADR0012-raw-views-as-reach",
        "src/dashboard/src/components/MetricArchitectureGrid.tsx",
        'note: "Raw reach — how many times the post was seen."',
        'note: "Raw views — how many times the post was seen." · "Top 20% reach"',
    ),
    (
        "ADR0012-raw-views-as-reach",
        "README.md",
        "| Popularity | views (reach (raw)) |",
        "| Popularity | views — raw count, not reach |",
    ),
    # ADR-0020: phát hiện thật trong landing mockup / handoff 2026-10-05
    (
        "ADR0018-cluster-id-display",
        "docs/design/landing-handoff.md",
        "Search = `document · full_text · cluster_7`",
        "Search = `document · full_text · topic_7` (mockup còn ghi `cluster_N`)",
    ),
    (
        "ADR0017-nlp-3am",
        "docs/design/x.md",
        '<span class="edge">daily 03:00 · WSL2</span>',
        '<span class="edge">daily 12:30 · WSL2</span>',
    ),
    (
        "ADR0004-dbcv-unnamed",
        "docs/claude/x.md",
        "| 9 cụm · nhiễu 36,1% · DBCV 0,317 |",
        "validity_index (DBCV) 0.317 · noise 36.1%",
    ),
    (
        "ADR0003-arch-md-see",
        "tests/x.py",
        'reason="blocked by Application Control Policy — see architecture.md",',
        "# Xem docs/claude/architecture.md mục Tech stack",
    ),
    (
        "ADR0001-autopost",
        "docs/claude/x.md",
        "POST /me/threads  # Publish post mới (nếu tích hợp auto-post)",
        "Không đăng gì lên Threads.",
    ),
    (
        "ADR0001-publish-scope",
        "docs/claude/x.md",
        "- Scope đang dùng: `threads_basic`, `threads_content_publish`",
        "- Scope đang dùng: `threads_basic`. Đã cấp nhưng không dùng: `threads_content_publish`",
    ),
    (
        "ADR0001-rag-gen-scope",
        "docs/claude/x.md",
        "- RAG: bản nhẹ (retrieval + generation cơ bản)",
        "- Knowledge base: chỉ truy xuất + đánh giá",
    ),
    (
        "ADR0001-svm-in-pipeline",
        "docs/claude/x.md",
        "(việc đó là HDBSCAN + SVM-RBF/LogReg)",
        "bậc thang baseline → SVM-RBF",
    ),
    ("ADR0001-content-idea", "docs/claude/x.md", "cấu trúc Content Idea Card", "Content unit row"),
    (
        "DATA-stale-reply-count",
        "src/x.py",
        "phục vụ 1.285 replies đã ingest",
        "# Verify live 2026-08-31 (140 posts + 1,285 replies)",
    ),
    (
        "DATA-audience-reply-field",
        "docs/claude/x.md",
        "Phân biệt self-continuation vs audience reply",
        "phân vai reply ở Phase D0",
    ),
    (
        "ADR0003-arch-decision-pointer",
        "src/x.py",
        "xem docs/claude/architecture.md decision log 2026-09-02",
        "## 13. Decision log",
    ),
    (
        "ADR0003-status-in-claude",
        "docs/claude/x.md",
        "[`CLAUDE.md`](../../CLAUDE.md) cho mission/status.",
        "Tài liệu gọn (CLAUDE.md, status, roadmap, ADR)",
    ),
    (
        "ADR0003-sprint-word",
        "docs/claude/x.md",
        "### V2 (không scope vào sprint hiện tại)",
        "plan/sprint cũ, giữ nguyên văn",
    ),
    (
        "ADR0003-harness-counts",
        "docs/status.md",
        "hooks, 3 subagent, 7 skill",
        "subagents code-reviewer, qa-tester",
    ),
    (
        "DS-landing-built",
        "docs/claude/x.md",
        "Tầng B landing page chưa dựng.",
        "(Tầng B, scoped — xem design-system)",
    ),
    (
        "FACT-design-sync-wording",
        "docs/claude/dev-rules.md",
        "4. Claude Code verify: code sync có khớp token",
        "4. Claude Code verify: code đã port có khớp token",
    ),
    (
        "ADR0008-pytest-slow",
        "CLAUDE.md",
        "uv run pytest -q   # cả suite ~1 phút (pre-commit chạy bộ nhanh ~20s)",
        "uv run pytest -q   # cả suite ~6 phút trên laptop Windows; CI Linux ~0,5 phút",
    ),
    (
        "ADR0008-pytest-slow",
        "README.md",
        "uv run pytest -q                   # full test suite (~1 minute)",
        "uv run pytest -q                   # fast suite: under 1 min on CI (Linux)",
    ),
    (
        "ADR0008-pytest-slow",
        "docs/claude/dev-rules.md",
        "# 5. Chạy pytest (~1min)",
        "# 5. Chạy pytest: CI Linux dưới 1 phút, laptop Windows ~6 phút",
    ),
    (
        "ADR0008-mypy-scope",
        ".claude/rules/python.md",
        "mypy **strict** trên `src/` + `tests/` —",
        "mypy **strict** trên `src/` + `tests/` + `scripts/` —",
    ),
    (
        "ADR0008-precommit-scope",
        ".claude/hooks/x.py",
        "--no-verify skips ruff/mypy/commit-msg hooks",
        "skips the ruff, mypy, consistency hooks",
    ),
    (
        "ADR0009-old-name",
        "src/dashboard/src/app/layout.tsx",
        '  title: "Threads AI Content",',
        "cd threads-ai-content && uv sync",
    ),
    (
        "ADR0009-slug-as-title",
        "CLAUDE.md",
        "# threads-ai-content",
        "# Unthreaded (repo `threads-ai-content`)",
    ),
    (
        "ADR0009-slug-as-title",
        "docs/roadmap.md",
        "# Roadmap — threads-ai-content",
        "cd threads-ai-content",
    ),
    (
        "ADR0009-old-name-variants",
        "README.md",
        "The Threads AI dashboard, see Threads-AI-content.",
        "Task Scheduler `ThreadsAI_SnapshotJob_4h` in threads-ai-content/",
    ),
    (
        "ADR0010-postgres",
        "README.md",
        "| Database | SQLite (dev) → PostgreSQL (planned before any multi-user use) | Live (dev) |",
        "| Database | SQLite — one file, one writer, knowledge base included | Live |",
    ),
    (
        "ADR0004-inflated-continuations",
        "docs/status.md",
        "trung bình 6.84 continuation mỗi bài",
        "trung bình 1.91 continuation mỗi bài (đo 2026-10-01)",
    ),
    (
        "ADR0004-loose-role-counts",
        "docs/claude/x.md",
        "1.368 reply (362 self-continuation, 664 trả lời follower)",
        "353 self_continuation / 674 author_answer / 342 outbound",
    ),
    (
        "ADR0004-comment-replies",
        "src/x.py",
        "# Posts and comment replies recommending groceries",
        "# Posts recommending groceries",
    ),
    (
        "ADR0004-fixed-method",
        ".claude/rules/x.md",
        "không đụng `method='fixed'`",
        "chỉ còn method cluster",
    ),
    (
        "ADR0004-fixed-schema-option",
        "docs/claude/x.md",
        '`topics` (id, method: "fixed"|"cluster")',
        "## 6 fixed category (câu hỏi nghiên cứu RQ-08)",
    ),
    (
        "ADR0004-conversation-unverified",
        ".claude/rules/x.md",
        "bình luận follower chưa ingest (Phase D0 sẽ verify `/{id}/conversation`)",
        "`/{id}/conversation` đã verify live 2026-10-01; chưa lưu — cần ADR-0007",
    ),
    (
        "ADR0004-ari-not-measurable",
        ".claude/skills/x/SKILL.md",
        "- ARI giữa lần trước và lần này: **chưa có** cho tới khi embeddings được persist",
        "- ARI so với lần trước: cột `ari_vs_previous` của `cluster_runs`",
    ),
    (
        "ADR0004-role-count-english",
        "src/x.py",
        "# 286 self_continuation / 741 author_answer / 342 outbound",
        "# 353 self_continuation / 674 author_answer / 342 outbound",
    ),
    (
        "ADR0004-dbcv-unnamed",
        "docs/status.md",
        "- 9 cluster (DBCV 0,317, nhiễu 36%)",
        "- 9 cluster (`validity_index` 0,317, nhiễu 36%)",
    ),
    (
        "ADR0004-dbcv-unnamed",
        "docs/claude/x.md",
        "validity_index 0,317 và DBCV 0,205",
        "| B | DBCV (`relative_validity_`) | 0.205 |",
    ),
    (
        "ADR0004-dbcv-unnamed",
        "src/x.py",
        "# | B | DBCV | 0.205 |",
        "    dbcv=0.3,  # validity_index",
    ),
    (
        "ADR0004-nn10-current",
        "docs/claude/architecture.md",
        "| Topic discovery | HDBSCAN (`leaf`, `min_cluster_size=4`, `n_neighbors=10`) | Live |",
        "| Topic discovery | HDBSCAN (`leaf`, `min_cluster_size=4`, `n_neighbors=8`) | Live |",
    ),
    (
        "ADR0013-bat-launcher",
        ".claude/skills/recluster/SKILL.md",
        "- Chạy: `cmd //c run_nlp_cluster_job.bat` — export → cluster → import",
        "- Chạy: `uv run python -m src.pipeline.nlp_cluster_job`",
    ),
    (
        "ADR0013-lastline-health",
        ".claude/skills/recluster/SKILL.md",
        "2. Xem dòng cuối `data/logs/scheduled_job.log`; nếu job vừa bắt đầu thì chờ.",
        '2. `uv run python -m scripts.job_health` — ghi "task running now" thì chờ.',
    ),
    (
        "ADR0015-optional-review",
        ".claude/skills/checkpoint/SKILL.md",
        "Thay đổi có logic → đề xuất gọi `@agent-code-reviewer` trước.",
        "Diff có file logic → `@agent-code-reviewer` bắt buộc (ADR-0015).",
    ),
    # ADR-0027: repo public giữ mọi quyền — không còn "repo private" / badge license-private
    (
        "ADR0027-private-repo-wording",
        "CLAUDE.md",
        "Portfolio NLP/MLE — repo private, sẽ curate sang repo public riêng.",
        "Portfolio NLP/MLE — repo public, giữ mọi quyền (`LICENSE`, ADR-0027).",
    ),
    (
        "ADR0027-private-repo-wording",
        "README.md",
        "![License](https://img.shields.io/badge/license-private-lightgrey)",
        "![License](https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey)",
    ),
    (
        "ADR0027-private-repo-wording",
        "README.fr.md",
        "Projet personnel, privé. Tous droits réservés — ce n'est pas un logiciel open source",
        "Projet personnel, publié pour consultation uniquement. Tous droits réservés",
    ),
    (
        "ADR0027-private-repo-wording",
        ".gitignore",
        "# Data xuất cho Claude Design — chứa full_text bài thật, repo sẽ curate sang public",
        "# Data xuất cho Claude Design — chứa full_text bài thật; repo public (ADR-0027)",
    ),
    (
        "ADR0027-private-repo-wording",
        "docs/status.md",
        "- Repo private, chỉ tác giả xem.",
        "- Sao lưu harness: đẩy kho riêng `.claude/` lên repo private trên GitHub.",
    ),
    (
        "ADR0027-open-source-claim",
        "README.md",
        "built and open-sourced-in-spirit as an NLP/ML engineering portfolio piece.",
        "This is not open-source software, and external contributions are not accepted.",
    ),
    # ADR-0028: chi tiết riêng tư không thuộc tài liệu public — ví dụ TỔNG HỢP tối thiểu, không chép
    # nguyên văn chi tiết thật (file test bị loại khỏi quét → chép nguyên văn = lộ mà không ai bắt)
    (
        "ADR0028-private-detail-in-public",
        "docs/claude/git-workflow.md",
        "`<CHÍNH>` = `C:\\Users\\hmnth\\repo`.",
        "`<CHÍNH>` = thư mục clone gốc (`$env:USERPROFILE`, chủ repo github.com/hmnthy).",
    ),
    (
        "ADR0028-private-detail-in-public",
        "docs/claude/dev-rules.md",
        "Trong WSL: `/home/hmnth/code/repo`.",
        "Trong WSL: `~/code/repo`.",
    ),
    (
        "ADR0028-private-detail-in-public",
        "docs/claude/data-model.md",
        "CMI≈21.7, xem `docs/research/x.html`)",
        "CMI≈21.7 — kết luận đã chốt; ghi chép gốc ở `docs/research/` (riêng tư))",
    ),
    (
        "ADR0028-private-detail-in-public",
        "docs/decisions/0016-x.md",
        "Credit trả trước còn $9.99 (Console).",
        "Chi phí không còn nhỏ so với ngân sách API của dự án.",
    ),
    (
        "ADR0028-private-detail-in-public",
        "docs/decisions/0019-x.md",
        "Tác giả là người mới  dùng git.",
        "Câu hỏi được đặt lại ngày 2026-10-05.",
    ),
    (
        "ADR0028-private-detail-in-public",
        "CLAUDE.md",
        "- **mọi thuật ngữ kỹ thuật phải có ngoặc giải thích** ở lần đầu",
        "  Quy tắc làm việc riêng của tác giả: `CLAUDE.local.md` (gitignored — ADR-0028).",
    ),
    (
        "ADR0028-private-detail-in-public",
        "docs/claude/git-workflow.md",
        "kho bare `<CHÍNH>\\..\\threads-harness.git`",
        "harness `.claude/` có kho riêng (ADR-0027)",
    ),
    # ADR-0029: landing không còn thang chữ riêng
    (
        "ADR0029-landing-own-scale",
        "docs/design/landing-handoff.md",
        "Thứ tự bắt buộc: **câu hỏi** (13px w600 amber) → biểu đồ",
        "Thứ tự bắt buộc (luật C1): eyebrow → **tiêu đề panel** (`h3`, vai block title 26px w700)",
    ),
    (
        "ADR0029-landing-own-scale",
        "docs/design/landing-handoff.md",
        "→ **câu trả lời 1 dòng** (24px w700 −0.02em) → biểu đồ",
        "→ **câu trả lời 1 dòng** (vai answer 18px w600, khung nhấn) → biểu đồ",
    ),
    (
        "ADR0029-landing-own-scale",
        "docs/claude/design-system.md",
        "Mỗi panel bằng chứng theo thứ tự: câu hỏi (13px w600 amber) → câu trả lời",
        "Mỗi panel bằng chứng theo thứ tự đọc chung C1 (§3b): eyebrow → tiêu đề panel",
    ),
    (
        "ADR0029-landing-own-scale",
        "docs/design/landing-handoff.md",
        "- Eyebrow: IBM Plex Mono 13px w500 `--amber-600`, dạng `01 · Problem`.",
        "- Eyebrow: IBM Plex Mono 12.5px w600 `--amber-600`, dạng `01 · Problem`.",
    ),
    (
        "ADR0029-landing-own-scale",
        "docs/claude/design-system.md",
        "Tiêu đề section landing: 46px w800 −0.035em; eyebrow mono 13px amber dạng `01 · Problem`.",
        "Tiêu đề section landing: display-2 `h2`; eyebrow mono 12.5px amber dạng `01 · Problem`.",
    ),
    (
        "ADR0029-landing-own-scale",
        "docs/claude/design-system.md",
        "- **Content unit row** — số thứ tự 2 chữ số, tiêu đề 14px hiển thị đầy đủ",
        "- **Content unit row** — số thứ tự 2 chữ số, tiêu đề 15px (body) hiển thị đầy đủ",
    ),
    (
        "ADR0029-landing-own-scale",
        "docs/claude/design-system.md",
        "- **Bảng** — header 11px w600, không uppercase",
        "- **Bảng** — header 12px w600 (vai label · th, §3), không uppercase",
    ),
    (
        "ADR0029-landing-own-scale",
        "docs/design/landing-handoff.md",
        "Khối `--dark-bg` radius 20, padding 80/32, mark 52px, H2 52px.",
        "Khối `--dark-bg` radius 20, padding 80/32, mark 52px, H2 display-2.",
    ),
    (
        "ADR0030-key-numbers-box",
        "docs/claude/design-system.md",
        "(ANSWER thêm viền trái amber 4px). Hộp số kéo dài bằng cột bên cạnh.",
        "(ANSWER thêm viền trái amber 4px). Hộp số cao theo nội dung (luật K3).",
    ),
    (
        "ADR0030-key-numbers-box",
        "docs/claude/design-system.md",
        "thân bài, gạch đầu dòng, nhãn hàng của bảng số; số chính 15px w700 (nhấn bằng độ đậm)",
        "thân bài, gạch đầu dòng, nhãn hàng của bảng số · nhãn dưới số trong hộp Key numbers",
    ),
    (
        "ADR0030-key-numbers-box",
        ".claude/agents/ux-reviewer.md",
        '- Hộp "This topic in numbers" của Topics: nhãn trái, số phải.',
        '- Hộp "Key numbers" của topic đang chọn: dòng phạm vi `SELECTED TOPIC · <tên>` phía trên.',
    ),
    (
        "ADR0030-key-numbers-box",
        ".claude/rules/dashboard.md",
        "- Hộp số luôn cao bằng cột bên cạnh để cột phải không trống.",
        "- Hộp số cao theo nội dung, dính khi ở cột phụ.",
    ),
    (
        "ADR0030-key-numbers-box",
        "src/dashboard/src/components/TopicsView.tsx",
        "          <h4 className={`m-0 ${H4}`}>This topic in numbers</h4>",
        "        <KeyNumbers items={facts} scope={scope} level={4} />",
    ),
    (
        "ADR0031-old-app-copy",
        "src/dashboard/src/components/AnalyticsBreakdown.tsx",
        '      label: "Root posts analyzed",',
        '      label: "content units with recorded views",',
    ),
    (
        "ADR0031-old-app-copy",
        "src/dashboard/src/components/KpiStrip.tsx",
        '          ? "root posts in window · 6 without views"',
        '          ? "published in this window · 6 without views"',
    ),
    (
        "ADR0031-old-app-copy",
        "src/dashboard/src/components/MetricArchitectureGrid.tsx",
        '    note: "Share of views that led to any reaction.",',
        '    note: "Reactions per 100 views of the opening post.",',
    ),
    (
        "ADR0031-old-app-copy",
        "src/dashboard/src/app/(app)/analytics/page.tsx",
        "            Which posts stand out on each index, and how engagement varies",
        '        question="Which content units have the highest rates per 100 views"',
    ),
    (
        "ADR0031-kpi-strip-removed",
        "README.md",
        "  <sub><b>2. Overview</b> — median-first KPI strip, the daily-views chart",
        "  <sub><b>2. Overview</b> — a hero band with the window's median, Key numbers",
    ),
    (
        "ADR0032-old-landing-copy",
        "src/dashboard/src/components/LandingProof.tsx",
        "const PANEL_QUESTION = "
        '"Which topics get a higher engagement rate than the rest of the channel?";',
        "const APP_QUESTION = "
        '"Does any topic\'s engagement rate differ from the rest of the channel?";',
    ),
    (
        "ADR0032-single-accent-id",
        "docs/design/landing-handoff.md",
        "| Màu: một amber cho topic chọn | 3.3, 3.4 | UI-L20260930-topic-single-accent |",
        "| Màu: mỗi topic một màu | 3.3, 3.4 | UI-L20261029-topic-categorical |",
    ),
    (
        "ADR0032-whitelist-x1-x6",
        "docs/claude/design-system.md",
        "Landing chỉ được khác ở danh sách trắng X1–X6;",
        "Landing chỉ được khác ở danh sách trắng X1–X8;",
    ),
    (
        "ADR0032-cta-no-logo",
        "docs/claude/design-system.md",
        "- Khối CTA landing: `mark` 52px. Footer landing: `lockup` 24px.",
        "- Khối CTA landing: không logo (ADR-0032 mục 5b). Footer landing: `lockup` 24px.",
    ),
    (
        "ADR0031-topic-english-column",
        "src/dashboard/src/components/TopicsView.tsx",
        '                <th scope="col" className={`px-3 py-2 ${TYPE.th}`}>Topic (English)</th>',
        '                <th scope="col" className={`px-3 py-2 ${TYPE.th}`}>Content unit</th>',
    ),
    (
        "ADR0035-old-chart-tech",
        "README.md",
        "| Dashboard | Next.js 16, hand-built SVG charts + Plotly (topic map) | Live |",
        "| Dashboard | Next.js 16, hand-built HTML/CSS charts (SVG for the daily-views chart) |",
    ),
    (
        "ADR0035-old-chart-tech",
        "docs/claude/architecture.md",
        "| Dashboard | Next.js 16 + chart SVG tự dựng + Plotly (bản đồ topic) |",
        "| Dashboard | Next.js 16 + chart HTML/CSS tự dựng (SVG cho biểu đồ views theo ngày) |",
    ),
    (
        "ADR0035-old-analytics-shape",
        "src/dashboard/src/app/(app)/analytics/page.tsx",
        '        eyebrow="Measure · Rankings and posting time"',
        '        eyebrow="Measure · Rankings, one content unit, posting time"',
    ),
    (
        "ADR0035-old-analytics-shape",
        "docs/design/ui-contract.md",
        "Analytics: 01 xếp hạng → 02 giờ đăng (`:10-13#ANALYTICS_SECTIONS`)",
        "Analytics: 01 xếp hạng → 02 một content unit so với kênh → 03 giờ đăng",
    ),
    (
        "ADR0035-old-chart-tech",
        "docs/claude/design-system.md",
        "Dashboard charts are hand-made SVG, built without a chart library.",
        "Dashboard charts are hand-made in HTML/CSS; SVG only for the daily-views chart.",
    ),
    # Câu đúng dùng cùng từ khoá không bị bắt (code-reviewer 2026-11-02: mẫu quá rộng chặn câu thật)
    (
        "ADR0035-old-chart-tech",
        "docs/claude/design-system.md",
        "Charts are hand-built SVG; the topic map uses Plotly.",
        "The daily-views chart is a hand-built SVG line.",
    ),
    (
        "ADR0035-old-analytics-shape",
        "docs/claude/architecture.md",
        "- Analytics: xếp hạng và giờ đăng (2 khối).",
        "- Analytics: Rankings, one content unit, posting time (3 khối).",
    ),
    (
        "ADR0035-old-analytics-shape",
        "docs/claude/architecture.md",
        "- Analytics: ranking → posting time.",
        "Block 02 sits between rankings and posting time.",
    ),
    (
        "ADR0035-old-refresh-limit",
        "src/dashboard/src/components/OverviewDashboard.tsx",
        '"Views and interactions are re-read from Threads every 4 hours, so numbers can lag.",',
        '"Views are re-read every 4 hours, only while the collecting laptop is awake.",',
    ),
    (
        "ADR0035-old-refresh-limit",
        "src/dashboard/src/components/OverviewDashboard.tsx",
        '"Counts are re-read every 4 hours.",',
        '"While the collecting laptop is awake, views are re-read every 4 hours.",',
    ),
    (
        "ADR0035-old-refresh-limit",
        "src/dashboard/src/components/LandingTechStack.tsx",
        '"The job re-reads views every 4 hours.",',
        '"Views are re-read every 4 hours while the machine is awake.",',
    ),
    (
        "ADR0035-old-refresh-limit",
        "src/dashboard/src/components/LandingHero.tsx",
        '"Rates use the **latest counts** (re-read every 4 hours), so newer content units…",',
        '"Rates use the **latest counts**, re-read every 4 hours while the laptop is awake.",',
    ),
    (
        "ADR0036-rule-chosen-later",
        "docs/claude/data-model.md",
        "  cho tới khi RQ-01 (đa seed) đo được độ nhạy và ADR mới chọn luật bền.",
        "  cho tới khi RQ-01 đo xong và ADR sau RQ áp luật bền đã chốt trước.",
    ),
    (
        "ADR0036-rule-chosen-later",
        "docs/status.md",
        "- p Holm < 0.05 và qua luật bền (ADR-0024 — luật chọn sau RQ-01).",
        "- p Holm < 0.05 và qua luật bền (luật chốt trước ở ADR-0036, áp sau RQ-01).",
    ),
    (
        "ADR0036-rule-chosen-later",
        "src/dashboard/src/components/TopicComparisonTable.tsx",
        "  // ADR-0024: chưa có luật bền → chỉ gợi ý, không câu khẳng định",
        "  // ADR-0024: chưa áp luật bền qua các cách chia cụm (luật chốt ở ADR-0036)",
    ),
    (
        "ADR0036-rule-chosen-later",
        "README.md",
        "Claims need a stability rule (ADR-0024 — chưa có luật nên hiện chưa có câu khẳng định).",
        "Bản nháp cũ chưa có luật nên để trống ô ngưỡng; nay luật chốt ở ADR-0036.",
    ),
    (
        "ADR0036-rule-chosen-later",
        "docs/roadmap.md",
        "- RQ-01: ngưỡng chọn khi RQ-01 có số đo.",
        "- ADR-0024 từng hẹn chọn ngưỡng sau; nay ADR-0036 chốt trước.",
    ),
    (
        "ADR0036-rule-chosen-later",
        "docs/status.md",
        "- Sau RQ-01, ADR chọn luật bền cho câu khẳng định.",
        "- Sau RQ-01, ADR sau RQ chỉ ghi lại luật bền đã chốt.",
    ),
    # Câu đúng dùng cùng từ khoá không bị bắt: ADR-0036 / Thy đã chọn luật bền trước khi chạy
    (
        "ADR0036-rule-chosen-later",
        "docs/rq/RQ-01-seed-stability.md",
        "0. **Luật bền** — RQ-01 chọn luật bền khi có số đo.",
        "0. **Luật bền** — ADR-0036 chọn luật bền trước khi chạy; Thy chọn luật bền 2026-11-04.",
    ),
    (
        "ADR0036-stability-rule-not-set",
        "src/dashboard/src/components/TopicsView.tsx",
        '        answer="No stability rule is set yet, so a topic here is at most a lead."',
        '    answer="Stability across random seeds is not measured yet, so it is a lead."',
    ),
    (
        "ADR0036-stability-rule-not-set",
        "src/dashboard/src/components/LandingProof.tsx",
        '"A result is a finding only once it passes a stability rule; that rule is not set yet.",',
        '"A result becomes a finding only after it passes a stability rule; that rule is fixed.",',
    ),
    (
        "ADR0036-stability-rule-not-set",
        "src/dashboard/src/components/TopicsView.tsx",
        '"The rule will come from **re-clustering the same content units with several seeds**.",',
        '"The rule a lead must pass is **fixed in advance**; the reruns have not been done yet.",',
    ),
    (
        "ADR0036-stability-rule-not-set",
        "src/dashboard/src/components/TopicsView.tsx",
        "                That measurement will set the rule a result must pass.",
        "                A result becomes a finding only if it passes a rule fixed in advance.",
    ),
    # ADR-0040: mã bài đã xoá dạng chuỗi trong code; comment nhắc bằng backtick là câu đúng
    (
        "ADR0040-deleted-unit-in-code",
        "src/rag_demo/corpus.py",
        '    FrozenUnit("18117744790996401", 2707, "f513adf8"),',
        "# đóng băng 20 bài; `18117744790996401` bị xoá trên Threads sau mốc nên bỏ (ADR-0040)",
    ),
    (
        "ADR0040-deleted-unit-in-code",
        "tests/rag_demo/test_questions.py",
        '    assert QUESTIONS[3].gold_unit_ids == ("17923191900443021", "18117744790996401")',
        '    assert QUESTIONS[3].gold_unit_ids == ("17923191900443021",)',
    ),
    # Câu cũ mô tả tập hiện tại là 20 bài; số đo "trên 20 bài" của lần đo cũ vẫn đúng
    (
        "ADR0040-twenty-frozen-units",
        "docs/claude/architecture.md",
        "│   ├── rag_demo/   # demo RAG (ADR-0037): corpus (20 bài đóng băng), chunking",
        "│   ├── rag_demo/   # demo RAG (ADR-0037): corpus (19 bài đóng băng, ADR-0040), chunking",
    ),
    (
        "ADR0040-twenty-frozen-units",
        "docs/design/ui-contract.md",
        '| … | ghi rõ "minh hoạ cơ chế, không phải đánh giá" kèm n (20 bài, 10 câu hỏi) |',
        '| … | ghi rõ "minh hoạ cơ chế, không phải đánh giá" kèm n (19 bài, 10 câu hỏi) |',
    ),
    (
        "ADR0040-twenty-frozen-units",
        "src/rag_demo/chunking.py",
        '"""20 content unit đóng băng của demo RAG (ADR-0037 D2): danh sách mã."""',
        "# Đo 2026-11-06 trên 20 bài đóng băng lúc đó: 8 lần khớp, cả 8 là số thứ tự",
    ),
    # ADR-0040: luật câu 4 cũ; câu kể lại lịch sử không bị bắt
    (
        "ADR0040-q4-any-of-two",
        "src/rag_demo/questions.py",
        "        rule=AnswerRule.ANY_OF_TWO,",
        "        rule=AnswerRule.SINGLE,  # câu 4 từng có 2 bài gần trùng, 1 bài đã xoá (ADR-0040)",
    ),
    (
        "ADR0040-q4-any-of-two",
        "tests/rag_demo/test_questions.py",
        "    4: (AnswerRule.ANY_OF_TWO, 2),",
        "# ADR-0040 bỏ AnswerRule.ANY_OF_TWO vì câu 4 còn một bài đáp án",
    ),
    (
        "ADR0040-q4-any-of-two",
        "src/rag_demo/questions.py",
        '    ANY_OF_TWO = "any_of_two"',
        '    """Luật ANY_OF_TWO cũ của câu 4 đã bỏ (ADR-0040)."""',
    ),
    (
        "ADR0040-q4-any-of-two",
        "docs/design/ui-contract.md",
        "| … | Đáp án đúng theo mã bài: câu 3 và 7 cần cả 2 bài, câu 4 một trong 2 bài, câu 10 |",
        "| … | Đáp án đúng theo mã bài: câu 3 và 7 cần cả 2 bài, câu 4 một bài (ADR-0040) |",
    ),
    # ADR-0039 D2 (lỗi reviewer bắt lần 2, PR 2b): đoạn trùng cả bài không có câu ngữ cảnh.
    # Ca miss là câu ĐÚNG cùng từ khoá đang có trên trang (`CONTEXT_SHOWN.on`)
    (
        "ADR0039-every-passage-context",
        "src/dashboard/src/lib/ragPage.ts",
        "  if (withSentence === total) return `${lead}, each passage with its context "
        "sentence above it.`;",
        '  on: "On: BM25 searches each passage together with its context sentence; '
        'a passage that is the whole content unit has none.",',
    ),
    (
        "ADR0039-every-passage-context",
        "src/dashboard/src/components/RagPipelineView.tsx",
        '              note="Cut with Recursive 500, each with its context sentence."',
        '              note="Cut with Recursive 500; all 3 passages have a context sentence."',
    ),
    # lần 3 (RAG PR 3a commit 2): "every" lọt mẫu cũ; ca miss là câu đúng đang có trên trang
    (
        "ADR0039-every-passage-context",
        "src/dashboard/src/lib/ragPage.ts",
        "  plain: `… published, and so was every passage with its context sentence and every "
        "rewrite.`,",
        '    pending.context ? null : "for each passage that has a context sentence, joined '
        'to that sentence",',
    ),
    # ADR-0037 D11 + D7 (lỗi bắt lần 2: RAG PR 3a commit 3, RAG PR 3b): "the question" viết cứng
    # sai khi khối 06 thay câu hỏi hoặc với câu tự gõ. Ca miss là câu ĐÚNG cùng từ khoá trên trang
    (
        "ADR0037-searched-text",
        "src/dashboard/src/components/RagPipelineView.tsx",
        "            <p>No passage shares a word with this question, so BM25 returns nothing.</p>",
        "  plain: `… A passage that shares no word with the query scores 0 and is not ranked.`,",
    ),
    (
        "ADR0037-searched-text",
        "README.md",
        "- the correct answer is not found when it shares no word with the question",
        "- BM25 ranks the passages that share a word with your question",
    ),
    # ADR-0042: chuỗi A/B thành 6 luật; ca miss là câu đúng cùng từ khoá
    (
        "ADR0042-five-ab-rules",
        "src/dashboard/src/lib/ragDemo/answer.ts",
        "// So A/B trên cùng một câu hỏi theo 5 điều của ADR-0041, xét theo thứ tự.",
        "// So A/B trên cùng một câu hỏi theo 6 điều của ADR-0041 + ADR-0042, xét theo thứ tự.",
    ),
    # ADR-0043: bỏ câu ghi chú chung của hộp Method; ca miss là tiêu đề con đúng cùng từ khoá
    (
        "ADR0043-method-meta-note",
        "src/dashboard/src/components/AppBlock.tsx",
        'note="How the numbers in this block are computed, and what they cannot tell."',
        "How it is computed",
    ),
    # ADR-0043: Method của /rag-pipeline thu gọn sẵn; ca miss là câu đúng cùng từ khoá
    (
        "ADR0043-rag-method-open",
        "src/dashboard/src/components/RagPipelineView.tsx",
        "// numbers → bằng chứng → Method and limits mở sẵn), chỉ component có sẵn của AppBlock.",
        "// bằng chứng → Method and limits; trang này thu gọn sẵn — ADR-0043).",
    ),
    # ADR-0043: seed cố định chỉ bảo đảm cùng dữ liệu ra cùng số; ca miss là câu đúng cùng từ khoá
    (
        "ADR0043-seed-always-same",
        "src/dashboard/src/components/TopicComparisonTable.tsx",
        '"p-values: the seed is fixed so the page always shows the same numbers.",',
        '"p-values: the seed is fixed, so the same data always give the same p-values.",',
    ),
    # ADR-0044: ngưỡng khoá trước khi mở test, cỡ bộ câu hỏi mới; ca miss là câu đúng cùng từ khoá
    (
        "ADR0044-old-eval-plan",
        "docs/roadmap.md",
        "3. recall@10 ≥ 0.80, nDCG@10 ≥ 0.60 (tạm, chốt sau baseline đầu)",
        "3. recall@10 ≥ 0.80 (tạm: đo baseline trên dev, chốt trước khi mở test)",
    ),
    (
        "ADR0044-old-eval-plan",
        "docs/roadmap.md",
        "- Eval: câu hỏi follower thật + 30–50 câu tự soạn",
        "- Eval: ~100 câu có đáp án, gồm câu follower thật và câu tự soạn",
    ),
]


@pytest.mark.parametrize(("rule_id", "path", "hit", "miss"), LEARNED_RULES)
def test_learned_rules_hit_and_miss(
    tmp_path: Path, rule_id: str, path: str, hit: str, miss: str
) -> None:
    root = tmp_path / "repo"
    (root / "docs/decisions").mkdir(parents=True)
    real_toml = (REPO_ROOT / check.INVARIANTS_PATH).read_text(encoding="utf-8")
    (root / check.INVARIANTS_PATH).write_text(real_toml, encoding="utf-8")
    target = root / path
    target.parent.mkdir(parents=True, exist_ok=True)
    cfg = check.load_config(root)

    target.write_text(hit + "\n", encoding="utf-8")
    assert rule_id in {v.rule for v in check.check_forbid(root, [path], cfg)}

    target.write_text(miss + "\n", encoding="utf-8")
    assert rule_id not in {v.rule for v in check.check_forbid(root, [path], cfg)}


# --- hợp đồng UI + mockup chỉ cảnh báo (ADR-0020) -------------------------------------

UI_TOML = """
[settings]
exclude = ["mockups/**", "docs/decisions/invariants.toml"]
mockup_paths = ["mockups/**", "docs/design/*.dc.html"]
ui_contract = "docs/design/ui-contract.md"
ui_impact_from = 2

[[forbid]]
id = "R-shown"
adr = "0001"
pattern = 'coming soon'
why = "nhãn trạng thái đã bỏ"
mockups = true

[[forbid]]
id = "R-code-only"
adr = "0001"
pattern = 'old_helper'
why = "chỉ áp cho code"
"""

ADR_OK = "- **Trạng thái**: Accepted\n- **Ngày**: 2026-10-06\n"
ADR_UI = ADR_OK + "\n## Hệ quả\n\n### Hệ quả UI\n- không có hệ quả UI\n"
INDEX = "| [0001](0001-a.md) | [0002](0002-b.md) |\n"


def make_ui_repo(tmp_path: Path, files: dict[str, str]) -> Path:
    root = tmp_path / "repo"
    root.mkdir()
    _git(root, "init", "-q")
    for rel, content in {**files, check.INVARIANTS_PATH: UI_TOML}.items():
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
    _git(root, "add", "-A")
    _git(root, "commit", "-q", "-m", "init")
    return root


def contract(upto: str, *rows: str) -> str:
    head = "| id | ADR | A | B | C | D | E |\n|---|---|---|---|---|---|---|\n"
    return f"Cập nhật tới: ADR-{upto} · 2026-10-06\n\n" + head + "\n".join(rows) + "\n"


ROW1 = "| UI-0001-status | 0001 | — | Chỉ live/next/research | all | `R-shown` | Pill 3 nhãn |"
ROW2 = "| UI-0002-none | 0002 | — | không có hệ quả UI | — | — | — |"


def test_mockup_hits_are_warnings_from_opted_in_rules_only(tmp_path: Path) -> None:
    files = {
        "mockups/landing.dc.html": "<p>coming soon</p>\n<script>old_helper()</script>\n",
        "docs/design/tiers.dc.html": "coming soon\n",
        "README.md": "coming soon\n",
    }
    root = make_ui_repo(tmp_path, files)
    cfg = check.load_config(root)
    got = sorted(
        (v.path, v.rule, v.severity)
        for v in check.check_forbid(root, check.tracked_files(root), cfg)
    )
    # Mockup: chỉ luật `mockups = true`, mức warn — dù mockups/** nằm trong exclude;
    # file thường vẫn là lỗi chặn commit
    assert got == [
        ("README.md", "R-shown", "error"),
        ("docs/design/tiers.dc.html", "R-shown", "warn"),
        ("mockups/landing.dc.html", "R-shown", "warn"),
    ]


def test_warnings_do_not_fail_the_run_but_are_counted(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    files = {
        "mockups/landing.dc.html": "coming soon\n",
        "docs/decisions/README.md": INDEX,
        "docs/decisions/0001-a.md": ADR_OK,
        "docs/decisions/0002-b.md": ADR_UI,
        "docs/design/ui-contract.md": contract("0002", ROW1, ROW2),
    }
    root = make_ui_repo(tmp_path, files)
    monkeypatch.chdir(root)
    assert check.main(["--all", "--count"]) == 0
    assert capsys.readouterr().out.split("\n")[:2] == ["0", "mockup-warnings: 1"]
    assert check.main(["--all", "--no-pytest"]) == 0
    assert "Cảnh báo mockup" in capsys.readouterr().out


def run_contract(root: Path) -> list[tuple[str, int]]:
    cfg = check.load_config(root)
    found = check.check_ui_contract(root, cfg, check.tracked_files(root))
    return sorted((v.rule, v.line) for v in found)


def test_ui_contract_clean_when_every_adr_is_covered(tmp_path: Path) -> None:
    files = {
        "docs/decisions/0001-a.md": ADR_OK,
        "docs/decisions/0002-b.md": ADR_UI,
        "docs/design/ui-contract.md": contract("0002", ROW1, ROW2),
    }
    assert run_contract(make_ui_repo(tmp_path, files)) == []


def test_ui_contract_flags_stale_mark_missing_adr_and_ui_impact(tmp_path: Path) -> None:
    files = {
        "docs/decisions/0001-a.md": ADR_OK,
        "docs/decisions/0002-b.md": ADR_OK,  # thiếu "### Hệ quả UI" (≥ ui_impact_from)
        "docs/design/ui-contract.md": contract("0001"),  # mốc cũ + không dòng nào
    }
    rules = {r for r, _ in run_contract(make_ui_repo(tmp_path, files))}
    assert rules == {"adr-ui-impact", "ui-contract-stale", "ui-contract-missing-adr"}


def test_ui_contract_flags_dup_id_unknown_adr_rule_and_test(tmp_path: Path) -> None:
    rows = (
        ROW1,
        ROW1,  # trùng id
        "| UI-0009-ghost | 0009 | — | x | all | manual | x |",  # ADR không tồn tại
        "| UI-0002-a | 0002 | — | x | all | `R-missing` | x |",  # luật không có
        "| UI-0002-b | 0002 | — | x | all | test: test_does_not_exist | x |",
        "| UI-L20260903-legacy | 0002 | — | x | all | manual | x |",  # id legacy hợp lệ
    )
    files = {
        "docs/decisions/0001-a.md": ADR_OK,
        "docs/decisions/0002-b.md": ADR_UI,
        "docs/design/ui-contract.md": contract("0002", *rows),
        "tests/test_x.py": "def test_real() -> None:\n    pass\n",
    }
    assert run_contract(make_ui_repo(tmp_path, files)) == [
        ("ui-contract-dup-id", 6),  # dòng 1 mốc, 3–4 tiêu đề bảng, 5 ROW1 → bản trùng ở 6
        ("ui-contract-unknown-adr", 7),
        ("ui-contract-unknown-rule", 8),
        ("ui-contract-unknown-test", 9),
    ]


def test_ui_contract_escaped_pipe_keeps_column_d_checked(tmp_path: Path) -> None:
    rows = (
        ROW2,
        # `\|` trong cột B không phải ranh giới cột → cột D vẫn được kiểm (mã luật sai bị bắt)
        '| UI-0001-pipe | 0001 | — | Kiểu `"live" \\| "next"` | all | `R-typo` | x |',
        "| UI-0001-short | 0001 | — | thiếu cột | all |",  # thiếu cột → báo, không bỏ qua im lặng
        "| UI-0001-two | 0001 | — | x | all | test: `test_real`, `test_gone` | x |",
    )
    files = {
        "docs/decisions/0001-a.md": ADR_OK,
        "docs/decisions/0002-b.md": ADR_UI,
        "docs/design/ui-contract.md": contract("0002", *rows),
        "tests/test_x.py": "def test_real() -> None:\n    pass\n",
    }
    assert run_contract(make_ui_repo(tmp_path, files)) == [
        ("ui-contract-malformed-row", 7),
        ("ui-contract-unknown-rule", 6),
        ("ui-contract-unknown-test", 8),  # mọi tên test trong cột D, không chỉ tên đầu
    ]


def test_ui_contract_missing_file_or_mark(tmp_path: Path) -> None:
    root = make_ui_repo(tmp_path, {"docs/decisions/0001-a.md": ADR_OK})
    assert run_contract(root) == [("ui-contract-missing", 0)]
    (root / "docs/design").mkdir(parents=True)
    (root / "docs/design/ui-contract.md").write_text("no mark\n", encoding="utf-8")
    assert run_contract(root) == [("ui-contract-mark", 0)]
