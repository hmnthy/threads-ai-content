"""Publish bản sao DB lên Vercel Blob riêng tư sau mỗi job (ADR-0025, Hệ quả bước 3).

API trên Vercel đọc bản sao này (`src/db/published.py`). Gọi ở cuối 2 cron job
(`scheduled_job`, `nlp_cluster_job`) qua `publish_after_job()` — hàm KHÔNG BAO GIỜ raise:
publish lỗi không được làm hỏng job chính; lần chạy sau thử lại.

1. Bản sao nhất quán bằng backup API của SQLite (không copy file đang có thể bị ghi), đặt
   `journal_mode = DELETE` — API từ chối bản sao mang cờ WAL (`ROLLBACK_JOURNAL_FLAGS`).
2. Nén gzip (`GZIP_LEVEL`) rồi tải lên Blob riêng tư, ghi đè cùng pathname (`DB_BLOB_PATH` —
   giữ tên `threads.db`, không đổi biến môi trường của API), bằng `BLOB_READ_WRITE_TOKEN` (SDK
   `vercel-blob`, store id tách từ chính token). Chỉ đọc DB nguồn, không ghi gì vào DB → không
   tranh khoá ghi với job. Vì sao nén: mỗi lần API khởi động nguội tải trọn bản sao, và Blob Data
   Transfer của gói Hobby trần 10 GB / 30 ngày — vượt trần thì Vercel khoá kho, trang công khai
   trống (sự cố 2026-11-20 → 25). Đo 2026-12-24: 15,44 MB → 4,54 MB. API mới đọc cả 2 định dạng
   (`src/db/published.py`) → deploy API TRƯỚC; ngược lại / rollback API → instance nguội trả 503.
3. Thành công → ghi `data/logs/publish_state.json` (file trạng thái: lần publish thành công gần
   nhất + mốc snapshot trong bản sao) — `scripts/job_health.py` cảnh báo khi file này cũ. Chỉ ghi
   khi thành công: job bị giết giữa chừng thì mốc cũ đi, không có dòng "OK" giả. Lỗi →
   `publish_after_job` ghi `data/logs/publish_error.json` (lần lỗi gần nhất + loại lỗi) để
   `job_health` phân biệt kho bị Vercel khoá với một lần lỗi mạng thoáng qua.

Chỉ thư mục chính publish: cấu hình đọc từ `.env` CỦA CHÍNH checkout (`dotenv_values`), không từ
`os.environ` — `load_dotenv()` không đường dẫn ở `src/api/auth.py` đi ngược lên thư mục cha nên
một worktree (`.claude/worktrees/…`, ADR-0019) nhận cả `.env` của thư mục chính; và worktree
(`.git` là file) luôn bỏ qua: DB của worktree có thể cũ, không được đè bản công khai.

Hạn chế chấp nhận: 2 job kết thúc gần nhau (chạy chồng sau khi máy thức dậy, ADR-0017) có thể tải
lên không theo thứ tự → bản cũ hơn đè bản mới tới lần publish kế tiếp (≤ 4h). DB nguồn bị khoá
lâu → publish lỗi sau `LOCK_WAIT_S` (khoá đọc giành trước `backup`, xem `make_copy`), lần sau thử
lại.
"""

from __future__ import annotations

import gzip
import json
import os
import sqlite3
import tempfile
import traceback
from collections.abc import Callable
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path

from src.db.published import BLOB_PATH_ENV, ROLLBACK_JOURNAL_FLAGS, SQLITE_HEADER
from src.db.schema import DEFAULT_DB_PATH, connect, connect_readonly, latest_snapshot_time

REPO_ROOT = Path(__file__).resolve().parents[2]
STATE_PATH = REPO_ROOT / "data" / "logs" / "publish_state.json"
ERROR_PATH = REPO_ROOT / "data" / "logs" / "publish_error.json"
ENV_FILE = REPO_ROOT / ".env"
TOKEN_ENV = "BLOB_READ_WRITE_TOKEN"
# Bản sao tải lên là gzip của file SQLite (không đặt Content-Encoding: API tự giải nén theo byte
# đầu, không nhờ HTTP client)
CONTENT_TYPE = "application/gzip"
# Quy tắc vận hành, không phải tham số thống kê: mức 9 nhỏ nhất (đo 2026-12-24 trên bản sao
# 15,44 MB: mức 9 → 4,54 MB / 0,84 s nén; mức 6 → 4,61 MB / 0,50 s). Nén chạy 1 lần mỗi publish
# trên laptop, còn byte tải về bị tính ở MỌI lần API khởi động nguội → chọn mức nhỏ nhất.
GZIP_LEVEL = 9
# Mã lỗi của SDK `vercel-blob` (`BlobStoreSuspendedError.code`) khi Vercel khoá kho
STORE_SUSPENDED_CODE = "store_suspended"

Uploader = Callable[[str, bytes], None]


@dataclass(frozen=True)
class PublishState:
    published_at: str  # UTC ISO, lúc tải lên xong
    latest_snapshot_at: str | None  # `fetched_at` mới nhất TRONG bản sao (mốc số liệu công khai)
    blob_path: str
    size_bytes: int  # byte đã tải lên (bản nén) — đúng đơn vị Blob tính Data Transfer
    raw_size_bytes: int  # cỡ file SQLite trước khi nén


@dataclass(frozen=True)
class PublishError:
    failed_at: str  # UTC ISO
    error_type: str  # tên lớp exception, VD `BlobStoreSuspendedError`
    code: str | None  # mã lỗi của SDK Blob nếu có, VD `store_suspended`
    store_suspended: bool


def make_copy(src: Path, dest: Path) -> None:
    """Bản sao nhất quán của `src` vào `dest` (file mới), ở rollback journal."""
    source = connect_readonly(src)
    try:
        # Giành khoá đọc CÓ GIỚI HẠN trước: `Connection.backup` của CPython thử lại không giới hạn
        # khi DB bận (timeout của connection không chặn được vòng lặp đó). Bị chặn (VD writer kẹt
        # ở PENDING sau 1 commit lỗi) → `database is locked` sau `LOCK_WAIT_S` thay vì treo job.
        source.execute("BEGIN")
        source.execute("SELECT count(*) FROM sqlite_master").fetchone()
        target = connect(dest)
        try:
            # 1 bước (pages = -1 mặc định) trong read transaction trên: ảnh nhất quán ~8 MB, không
            # thấy dữ liệu ghi dở của job khác
            source.backup(target)
            mode = target.execute("PRAGMA journal_mode = DELETE").fetchone()[0]
        finally:
            target.close()
    finally:
        source.close()
    if str(mode).lower() != "delete":
        raise RuntimeError(f"copy is in journal_mode={mode}, expected delete")
    with dest.open("rb") as f:
        header = f.read(20)
    if header[:16] != SQLITE_HEADER or header[18:20] != ROLLBACK_JOURNAL_FLAGS:
        raise RuntimeError("copy header is not an SQLite rollback-journal database")


def _snapshot_mark(copy: Path) -> str | None:
    conn = connect_readonly(copy)
    try:
        return latest_snapshot_time(conn)
    except sqlite3.OperationalError as exc:
        if "no such table" in str(exc):
            return None
        raise
    finally:
        conn.close()


def write_state(state: PublishState | PublishError, path: Path) -> None:
    """Ghi nguyên tử (file tạm tên riêng + os.replace): `job_health` không bao giờ đọc file ghi
    dở, 2 job kết thúc gần nhau không ghi chồng cùng 1 file tạm."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=path.parent, prefix=path.stem, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(asdict(state), f, indent=2)
        os.replace(tmp_name, path)
    finally:
        Path(tmp_name).unlink(missing_ok=True)


def publish(
    db_path: Path,
    blob_path: str,
    *,
    upload: Uploader,
    state_path: Path,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> PublishState:
    """Sao chép → tải lên → ghi file trạng thái. Lỗi ở bất kỳ bước nào → raise, file trạng thái
    giữ nguyên (mốc cũ)."""
    # ignore_cleanup_errors: antivirus/indexer có thể giữ file .db mới tạo trong %TEMP% — lỗi
    # dọn thư mục tạm không được làm hỏng 1 lần publish
    with tempfile.TemporaryDirectory(
        prefix="unthreaded-publish-", ignore_cleanup_errors=True
    ) as tmp:
        copy = Path(tmp) / "threads.db"
        make_copy(db_path, copy)
        mark = _snapshot_mark(copy)
        raw = copy.read_bytes()
    # mtime=0: cùng DB → cùng byte nén (đầu gzip không mang giờ nén)
    body = gzip.compress(raw, compresslevel=GZIP_LEVEL, mtime=0)
    upload(blob_path, body)
    state = PublishState(
        published_at=now().isoformat(timespec="seconds"),
        latest_snapshot_at=mark,
        blob_path=blob_path,
        size_bytes=len(body),
        raw_size_bytes=len(raw),
    )
    write_state(state, state_path)
    return state


def vercel_upload(pathname: str, body: bytes, token: str, content_type: str = CONTENT_TYPE) -> None:
    """Tải lên Blob riêng tư bằng SDK chính thức (`vercel-blob`, nhóm thư viện `pipeline` — không
    nằm trong gói API). Credential ghim tường minh vào token đọc-ghi: mặc định SDK ưu tiên OIDC khi
    môi trường có `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN` (VD sau `vercel env pull`) — token đó hết
    hạn ~12h và có thể trỏ store khác. `store_from_read_write_token` là helper nội bộ của SDK →
    phiên bản ghim `==` trong pyproject + test hợp đồng (tests/pipeline/test_publish.py).
    `content_type`: mặc định là bản sao SQLite nén gzip; file demo RAG truyền `application/json`."""
    from vercel.api import session
    from vercel.blob._internal.credentials import store_from_read_write_token
    from vercel.blob.sync import (
        BlobCredentials,
        CredentialKind,
        SyncBlobServiceOptions,
        put_blob,
    )

    credentials = BlobCredentials(
        token, store_from_read_write_token(token), CredentialKind.READ_WRITE
    )
    options = SyncBlobServiceOptions(credentials_factory=lambda: credentials)
    with session(service_options=[options]):
        put_blob(
            pathname,
            body,
            access="private",
            content_type=content_type,
            add_random_suffix=False,
            allow_overwrite=True,
        )


def describe_error(exc: BaseException, now: datetime) -> PublishError:
    """Lỗi của 1 lần publish ở dạng `job_health` đọc được. Nhận diện kho bị khoá qua mã lỗi của
    SDK (`code`) hoặc tên lớp — không import `vercel` ở đây (lỗi có thể xảy ra trước khi SDK được
    nạp, VD thiếu token)."""
    code = getattr(exc, "code", None)
    code = code if isinstance(code, str) else None
    error_type = type(exc).__name__
    return PublishError(
        failed_at=now.isoformat(timespec="seconds"),
        error_type=error_type,
        code=code,
        store_suspended=code == STORE_SUSPENDED_CODE or error_type == "BlobStoreSuspendedError",
    )


def _record_error(exc: BaseException) -> None:
    """Ghi lần lỗi gần nhất; chính nó lỗi thì chỉ in — publish_after_job không bao giờ raise."""
    try:
        write_state(describe_error(exc, datetime.now(UTC)), ERROR_PATH)
    except Exception as write_exc:
        print(f"publish: could not record the error ({write_exc!r})", flush=True)


def publish_after_job(db_path: Path = DEFAULT_DB_PATH) -> PublishState | None:
    """Bước cuối của mỗi cron job. Không bao giờ raise — in kết quả vào log của job.
    `REPO_ROOT`, `ENV_FILE`, `vercel_upload`, `STATE_PATH`, `ERROR_PATH` tra lúc gọi (không bind
    làm giá trị mặc định) để `tests/conftest.py` chặn được việc tải dữ liệu thật lên Blob và ghi
    vào `data/logs/` thật ở MỌI test chạm vào job."""
    try:
        if (REPO_ROOT / ".git").is_file():
            print(
                "publish: skipped (linked worktree — only the main checkout publishes)", flush=True
            )
            return None
        from dotenv import dotenv_values

        config = dotenv_values(ENV_FILE)  # chỉ .env của checkout này, không đọc os.environ
        blob_path = (config.get(BLOB_PATH_ENV) or "").strip()
        if not blob_path:
            print(f"publish: skipped ({BLOB_PATH_ENV} not set in {ENV_FILE.name})", flush=True)
            return None
        token = (config.get(TOKEN_ENV) or "").strip()
        if not token:
            raise RuntimeError(f"{TOKEN_ENV} is not set in {ENV_FILE.name}")
        upload = vercel_upload

        def _upload(pathname: str, body: bytes) -> None:
            upload(pathname, body, token)

        state = publish(db_path, blob_path, upload=_upload, state_path=STATE_PATH)
    except Exception as exc:
        print("publish: FAILED — the public site keeps the previous copy", flush=True)
        # chain=False: gọi trong `finally` khi job đã lỗi → không lồng traceback của job
        # (`run_logged` in nó ngay sau, kèm dòng kết thúc) vào khối lỗi publish
        traceback.print_exception(exc, chain=False)
        _record_error(exc)
        return None
    print(
        f"publish: OK ({state.size_bytes} bytes gzip of {state.raw_size_bytes}, "
        f"data to {state.latest_snapshot_at})",
        flush=True,
    )
    return state
