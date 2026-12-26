# Data Model — Unthreaded

> Đọc khi: làm việc trong `src/api/`, `src/analysis/`, hoặc cần biết field/metrics/response shape thật của Threads API, công thức chỉ số (share rate, tầng reach), NLP pipeline, hay thiết kế knowledge base.
> Xem thêm: [`architecture.md`](architecture.md) cho tech stack/cấu trúc thư mục, [`CLAUDE.md`](../../CLAUDE.md) cho mission, [`docs/status.md`](../status.md) cho trạng thái.

---

## Threads API Integration

**Docs**: https://developers.facebook.com/docs/threads/

### Endpoints cần thiết

```
GET /{user_id}/threads                   # Danh sách posts của kênh
GET /{user_id}/replies                   # Danh sách reply tác giả đã đăng
GET /{thread-id}/insights                # Metrics của 1 post
GET /{user_id}/threads_insights          # Metrics tổng kênh
POST /me/threads                         # Đăng bài — KHÔNG dùng: dự án không đăng bài (ADR-0001)
```

### Pagination

`GET /{user_id}/threads` và `GET /{user_id}/replies` đều trả kết quả theo **cursor pagination** chuẩn Graph API: response có thêm object `paging: { cursors: { before, after }, next: "<url trang tiếp theo>" }`. Không truyền `limit` → API tự dùng page size mặc định (phát hiện thực tế: 25/page).

`get_posts()` và `get_replies()` (`src/api/endpoints.py`) đều dùng chung helper `_paginate()` — đi theo `paging.next` cho tới khi response không còn `paging.next`, đảm bảo lấy đủ toàn bộ lịch sử kênh, không chỉ page đầu. Mỗi trang gọi lại edge với cursor `after` (lấy từ URL `paging.next`) và `limit` tường minh (`PAGE_SIZE` = 25, cỡ mặc định của Meta), không gọi thẳng URL `next` — để thử lại được đúng vị trí đó.

**Verify live (2026-10-17) — lỗi 5xx khi phân trang**: job snapshot lỗi 16/17 lần từ 13/10 với `ThreadsAPIError('An unknown error has occurred.')` = HTTP 500, `code 1`, `type OAuthException` (không phải token: cùng token có lần qua). Đo live:
- Lỗi xuất hiện ở trang chứa bài cũ nhất của `/threads` và nhiều trang của `/replies`; cùng cursor đó xin ít bài hơn thì qua → `_fetch_page` gặp 5xx thì chia đôi `limit` (25 → 12 → 6 → 3 → 1) và gọi lại cùng cursor. Lỗi 4xx ném ngay. Một lượt đo: 22 lần 500, vẫn lấy đủ 159/159 bài + 1.453/1.453 reply, không trùng.
- Nguyên nhân riêng 1 bài: bài `CAROUSEL_ALBUM` `17981465366835957` (2025-06-08) có ảnh con `18069979258807415` hỏng phía Meta (`GET /18069979258807415?fields=id` → 500). Mọi danh sách mở `children` của bài này có thể lỗi 500, kể cả trang 1 bài; bỏ `children` thì qua. `GET /{id}?fields=children` của bài trả 2/3 ảnh con (Meta lặng lẽ bỏ ảnh hỏng); 61 bài gốc `CAROUSEL_ALBUM` còn lại gọi riêng khớp 100% `children` đã lưu. → Trang 1 bài vẫn lỗi: lấy bài không kèm `children` (`PER_ITEM_FALLBACK_FIELDS`), rồi gọi riêng `children` và ghép lại. `children` không dùng trong phân tích nhưng được lưu trong `posts.raw_json`, nên không bỏ field này.
- Gọi riêng `children` của bài này cũng lỗi 500 ngẫu nhiên (3 lần qua, 1 lần lỗi trong ngày đo). Khi đó vẫn giữ bài nhưng không có `children` (lỗi 4xx thì vẫn ném) — để job chết vì 1 ảnh con hỏng là mất snapshot của mọi bài, như 13→17/10.
- Hạn chế đã chấp nhận: mọi bài đi qua nhánh fallback có thể thiếu `children` (hoặc thiếu ảnh con hỏng) trong `raw_json` ở lượt đó, vì `upsert_post` ghi đè. Bài `17981465366835957` là trường hợp lặp lại: lượt nào danh sách qua thì lưu 3 ảnh con, lấy riêng qua thì 2, lấy riêng lỗi thì 0 — dao động 3 / 2 / 0 giữa các lượt (log ghi lại mỗi lần). Không ảnh hưởng phân tích (`children` không được đọc ở đâu ngoài model).
- Timeout (hết thời gian chờ) khi lấy trang xử lý như 5xx (cùng nguyên nhân "trang quá nặng"). Guard tiến triển: cursor lặp lại hoặc URL `next` có tham số lạ (ngoài `access_token`, `fields`, `limit`, `after`) → dừng hẳn, không lặp vô hạn hay lặng lẽ gọi thiếu tham số. Bài trùng id chỉ bỏ qua + cảnh báo: trước đây trùng là vô hại (upsert ghi đè cùng dòng), và chưa verify live cursor của Meta theo item hay theo vị trí (theo vị trí thì bài mới đăng giữa lúc phân trang sẽ làm 1 bài lặp lại).
- Log job: 1 dòng tóm tắt mỗi edge khi phải thu nhỏ trang (ghi cả khi edge cuối cùng thất bại); 1 dòng mỗi bài phải lấy riêng (kèm số ảnh con lấy được). `ThreadsAPIError` ghi kèm HTTP status, code và `fbtrace_id`. Logger `httpx` ghim ở WARNING vì URL request chứa token.
- Hệ quả dữ liệu: chuỗi snapshot thủng 13→17/10 (thêm vào khoảng trống ban đêm đã chấp nhận ở ADR-0017); job NLP các ngày đó gom cụm lại trên cùng dữ liệu ngày 12/10.

`get_replies()` mới thêm (2026-08-29), dùng scope `threads_manage_replies` đã có sẵn, tái dùng `POST_FIELDS` + model `ThreadsPost` với `/threads`.

**Verify live (2026-08-29)**: đã fetch thật cả 2 endpoint với pagination fix — `/replies` trả đúng shape như giả định (25/25 item validate sạch qua `ThreadsPost`, không có field lạ ngoài `POST_FIELDS`, các field optional như `thumbnail_url`/`quoted_post`/`reposted_post` chỉ đơn giản là không có mặt ở item nào chứ không sai kiểu). Số liệu thật của kênh `thydilammuon`: **140 posts**, **1,285 replies** (con số "25 posts" ghi ở lần verify trước chỉ là page 1 do bug pagination lúc đó — đã lỗi thời).

### Fields có thể lấy từ mỗi post

`id`, `text`, `timestamp`, `media_type`, `permalink`, `shortcode`, `username`,
`media_url`, `thumbnail_url`, `is_quote_post`, `quoted_post`, `reposted_post`, `children`

`media_type` values: `TEXT_POST`, `IMAGE`, `VIDEO`, `CAROUSEL_ALBUM`, `AUDIO`, `REPOST_FACADE`

**Fields cho thread reconstruction — verify live 2026-08-30** (test trên cả `/threads` và `/replies`, không dùng `POST_FIELDS` mặc định vì chưa từng request các field này trước đây):

| Field | Kết quả verify | Ghi chú |
|---|---|---|
| `root_post`, `replied_to` | ✅ Thật — trả `{"id": "..."}`. Mẫu nhỏ (limit=3) ban đầu trống, tưởng lỗi; test lại `limit=20` trên `/replies` thấy 9-10/20 item có data | Dùng cho `thread_reconstruction.py` — nối chuỗi self-reply thành 1 `ContentUnit` |
| `is_reply`, `is_reply_owned_by_me` | ✅ Thật — boolean đúng nghĩa (`is_reply=False` trên `/threads`, `True` trên `/replies`) | Luôn `True` với data từ `/replies` (endpoint chỉ trả reply của tác giả) — vai của từng reply nằm ở `posts.reply_role` (self_continuation / author_answer / outbound — ADR-0004) |
| `has_replies` | ✅ Thật (test thêm ngoài dự kiến ban đầu) | Tín hiệu nhẹ "post có ai reply chưa" |
| `is_spoiler_media` | ✅ Thật, luôn `False` trong data hiện có | Tác giả chưa dùng spoiler |
| `text_attachment` | ✅ Thật, CÓ dùng — verify lại 2026-08-31 khi chạy pipeline ingest trên toàn bộ 140 posts + 1,285 replies (mẫu nhỏ 50+50 ngày 2026-08-30 không bắt được case này). Shape thật là **edge `{"plaintext": "..."}`**, không phải string phẳng như giả định ban đầu — `ThreadsPost` đã thêm `field_validator` tự flatten (giống `children`) | Dùng cho `ContentUnit.text_attachment` |
| `is_ghost_post`, `poll_attachment`, `gif_attachment`, `location_id` | ⚠️ Không lỗi nhưng **0/100 item có data** (test 50 post + 50 reply, 2026-08-30) | Nhiều khả năng tác giả chưa từng dùng các tính năng này — KHÔNG kết luận field sai, nhưng cũng chưa có bằng chứng field đúng. Lưu schema nullable, không dùng trong scoring tới khi có post thật dùng chúng |
| `enable_reply_approvals` | ⚠️ Tương tự — có thể chỉ là param lúc publish, không đọc lại được | Không dùng trong V1 |
| Metric **"shares"** | ❌ Không tồn tại — post-level insights chỉ có `views, likes, replies, reposts, quotes` (verify 2026-08-28) | Loại khỏi mọi công thức Engagement/Share rate tới khi tìm được field thật (nếu có) |
| `text` — emoji riêng của Threads | ⚠️ API trả emoji chỉ có trên Threads thành ký tự `▓` (U+2593 "DARK SHADE"); emoji Unicode thường (🇨🇵, 😋…) trả đúng. Thy đối chiếu ứng dụng Threads 2026-11-12 trên **1 bài, 1 vị trí** (post `18078938867456185`); DB lúc đó có 224 post chứa ký tự này | Tokeniser BM25 của demo RAG bỏ qua nó (không phải chữ / số); `/rag-pipeline` chỉ lúc hiển thị thay bằng nhãn `[emoji]` (Thy chọn 2026-11-12, `src/dashboard/src/lib/ragPage.ts:1173#showEmoji`). Trang khác vẫn hiện `▓` — chưa xử lý; embedding / gom cụm đọc nguyên ký tự |

### Metrics lấy từ API

**Post-level**: `views`, `likes`, `replies`, `reposts`, `quotes` — response shape: `period: "lifetime"`, `values: [{"value": N}]` (1 phần tử)
**Account-level**: `views`, `likes`, `replies`, `reposts`, `quotes`, `clicks`, `followers_count` (qua `get_account_insights`) + `follower_demographics` riêng (qua `get_follower_demographics`, bắt buộc `breakdown`)

> `reach` và `impressions` **không tồn tại** trong Threads API (khác Instagram)

**Response shape KHÔNG đồng nhất giữa các metric account-level (verify live 2026-08-28)**:
| Metric | Shape thật | Cách `_flatten_insights` xử lý |
|---|---|---|
| `views` | `period: "day"`, `values: [{"value": N}, ...]` — nhiều entry theo ngày | Cộng dồn (sum) toàn bộ `values` |
| `likes`, `replies`, `reposts`, `quotes`, `followers_count` | `total_value: {"value": N}` | Lấy `total_value["value"]` |
| `clicks` | `link_total_values: [{"value": N, "link_url": ...}, ...]` — theo từng link | Cộng dồn toàn bộ `value` |
| `follower_demographics` | **Bắt buộc** param `breakdown` (`country`/`city`/`age`/`gender`), nếu thiếu → lỗi `error_subcode 4279040`. Khi có, trả `total_value` dạng breakdown (không có key `"value"`) | Giữ nguyên dict breakdown |

`children` (field của post, dùng cho carousel album) cũng là dạng edge: `{"data": [{"id": ...}, ...]}`, không phải `list[str]` phẳng — `ThreadsPost` đã có validator tự flatten (`src/api/models.py`).

### Methodology log: nhãn ngày của chuỗi views theo ngày (ADR-0034, verify live 2026-11-01)

Chuỗi `account_daily_views` (`threads_insights?metric=views&period=day`) chỉ có TỔNG mỗi ngày, ranh giới ngày do Meta
đặt lúc nửa đêm giờ Pacific. Docs Meta (trang Threads Insights) chỉ có ví dụ `"end_time": "2024-07-12T08:00:00+0000"`,
không nói `end_time` là đầu hay cuối ngày, cũng không nói múi giờ → quyết bằng data.

- **Gọi thật** (730 điểm, 2024-11-01 → 2026-10-31): `end_time` = `07:00Z` ở 478 điểm (Pacific giờ mùa hè, UTC-7) và
  `08:00Z` ở 252 điểm (giờ mùa đông, UTC-8: 2024-11-04 → 2025-03-09 và 2025-11-03 → 2026-03-08).
- **Bằng chứng mạnh nhất**: bài gốc đầu tiên của kênh đăng 2025-04-14 lúc 13:49 giờ Pacific. Theo ngày Pacific của
  `end_time`, chuỗi là 0, 0, 0, 0 rồi 339 đúng ngày 04-14. Cách cũ (coi `end_time` là cuối ngày) đặt 339 views vào
  04-13, khi kênh chưa có bài nào.
- **Đo trên bài đăng riêng lẻ** (không bài gốc nào khác trong ±3 ngày): n = 14 trên 169 bài gốc. CI = khoảng tin cậy
  95% Wilson.

  | Cách gắn nhãn | Ngày tăng mạnh nhất = ngày đăng | Đỉnh views = ngày đăng |
  |---|---|---|
  | Ngày Pacific của `end_time` (`end_time` = đầu ngày) | 11/14 = 79% [52–92%] | 8/14 = 57% [33–79%] |
  | Lùi 1 ngày (`end_time` = cuối ngày) | 1/14 = 7% [1–31%] (11/14 lệch −1) | 2/14 = 14% [4–40%] |
  | Code cũ (lùi 1 ngày chỉ khi giờ "07") | — | 3/14 = 21% [8–48%] (8/14 lệch −1) |

  "Ngày tăng mạnh nhất" = views[d] − views[d−1] lớn nhất trong ngày đăng ±3. Chỉ số này ít bị nhiễu bởi đuôi views của
  bài trước hơn là đỉnh views (3/14 bài có đỉnh ở −3 ngày, do một bài đột biến — breakout post — trước đó). Phép đo này không phân biệt
  được các múi giờ của ngày đăng: tính theo UTC, Pacific hay Paris đều ra cùng kết quả trên 14 bài (trên 169 bài gốc chỉ 1
  bài có ngày đăng Pacific khác ngày Paris). Quy ước đã chốt cho ngày đăng là giờ Paris — xem mục dưới.
- **Lỗi của code cũ** (`end_time[11:13] == "07"` → lùi 1 ngày): ngày mùa hè sớm 1 ngày, ngày mùa đông đúng. <!-- consistency: allow ADR0034-old-day-label — mô tả code cũ -->
  Lúc đổi giờ: 2 ngày trống (2024-11-03, 2025-11-02) và 2 ngày trùng nhãn (2025-03-09, 2026-03-08), trong đó điểm sau
  ghi đè điểm trước nên mất views của 1 ngày.
- **Quy ước từ ADR-0034**:
  - Nhãn = ngày Pacific của chính `end_time`, tính bằng tzdata (`src/models/days.py:30#meta_day_of_end_time`), không
    gõ cứng giờ. Nếu `end_time` không rơi đúng nửa đêm Pacific thì ghi cảnh báo.
  - Ngày đăng bài = ngày giờ Paris (`src/models/days.py:56#author_day`), dùng cho bộ lọc bài của `/analytics/window`
    (`src/db/schema.py:538#author_day`) và `firstPostDate` của dashboard.
  - Dữ liệu đã lưu được dời nhãn một lần trong `_migrate` (`src/db/schema.py:385#_relabel_daily_views_to_meta_day`),
    có dấu trong bảng `data_migrations`. Lần lấy chuỗi kế tiếp tải lại đủ 729 ngày một lần
    (`src/pipeline/daily_views.py:51#DAILY_VIEWS_REFETCH_MIGRATION`).
  - Kiểm trên bản sao DB thật: 728/728 ngày trùng giá trị live, tổng views không đổi; chỉ thiếu đúng 2 ngày đã mất.

### Auth

- OAuth 2.0, token lưu trong `.env` (không commit)
- Scope đang dùng: `threads_basic`, `threads_manage_insights`, `threads_manage_replies`. Đã cấp nhưng không dùng: `threads_content_publish` (dự án không đăng bài — ADR-0001)
- Scope đã request sẵn ở Standard Access nhưng chưa dùng (`threads_read_replies`: `/conversation` đã verify live 2026-10-01 — trả bình luận follower có text + username; chưa lưu, cần ADR-0007; các scope còn lại chưa có kế hoạch dùng): `threads_trending_topics`, `threads_keyword_search`, `threads_read_replies`, `threads_profile_discovery`
- Long-lived token: 60 ngày; đổi được khi token ≥ 24h tuổi và còn hạn (`GET /refresh_access_token?grant_type=th_refresh_token`, trả `access_token` + `expires_in` — tài liệu Meta "Long-Lived Access Tokens"; tài liệu không nói token cũ còn hiệu lực sau khi đổi). **Job snapshot tự đổi mỗi 7 ngày** (`src/pipeline/token_refresh.py`, Thy chọn 2026-10-28: ghi đè dòng `THREADS_ACCESS_TOKEN` trong `.env` của thư mục chính, ghi `.env` trước rồi mới ghi mốc `data/cache/.token_meta.json` = `issued_at` + `expires_at`, không chứa token; ghi `.env` thử lại 3 lần; lần đổi lỗi thêm `first_failed_at` / `last_failed_at` / `last_error` vào cùng file, lần thành công xoá chúng; worktree không đổi). `job_health` có dòng "Threads token", WARN khi: còn ≤ 7 ngày (ưu tiên, kèm lỗi đổi nếu có); đổi lỗi liên tục > 48h — **kể cả khi chưa từng đổi thành công** (quy tắc vận hành: > 24h tuổi tối thiểu của Meta + 4h chu kỳ job + ân hạn); hoặc quá hạn đổi 1 ngày. **Tự dán token mới bằng tay** (Meta Dashboard, dòng dưới) → xoá luôn `data/cache/.token_meta.json`, nếu không `job_health` vẫn báo theo mốc/dấu lỗi của token cũ tới khi token mới đủ 24h và được đổi. Bài học 2026-10-27: token hết hạn khi chưa có cơ chế này, job snapshot lỗi ~26h (khoảng snapshot không hồi cứu được). Lần đổi thật đầu tiên chỉ chạy được khi token ≥ 24h tuổi — verify live ở lần job đó (log dòng `token refresh:`).
- Rate limit chính tài khoản: `4,800 × số impressions` / 24h (rất cao, khó chạm)
- Token hiện tại lấy trực tiếp qua công cụ **"Tạo mã truy cập"** trong Meta Dashboard (App → Trường hợp sử dụng → Truy cập API Threads → Cài đặt → Công cụ tạo mã người dùng) — công cụ này trả ngay long-lived token cho tester đã approve, không cần tự dựng OAuth redirect flow

### Trạng thái setup Meta Developer

1. [x] Tìm hiểu API docs
2. [x] Tạo Meta Developer App (`threads-thydilammuon`)
3. [x] Thêm Threads API use case
4. [x] Lấy App ID + App Secret (dùng cặp **Threads-specific**, không dùng App ID/Secret tổng)
5. [x] Add `thydilammuon` làm Threads Tester — đã accept lời mời (Threads app → Settings → Account → Website permissions → Invites)
6. [x] Generate long-lived Access Token trực tiếp qua "Tạo mã truy cập" (bỏ qua bước exchange short-lived thủ công)
7. [x] Lấy User ID qua `GET https://graph.threads.net/v1.0/me?fields=id,username&access_token=<TOKEN>`
8. [x] Điền đủ 4 giá trị vào `.env`

Setup Meta Developer đã **hoàn tất**.

---

## Metric Architecture (redesign 2026-08-30, thay hẳn chỉ số gộp cũ)

> **Nguyên tắc bao trùm**: tách bạch **intrinsic performance** (đo cái gì đã xảy ra) khỏi **explanatory variables** (giải thích tại sao) — không trộn chung 1 công thức kiểu `score = likes + replies + recency + length + topic...`. Mọi hằng số heuristic (grace period, half-life...) là **initial hypothesis cần calibrate lại bằng data thật**, không phải "chân lý" — ghi rõ trong docstring.

### Base indexes (`src/analysis/`, chỉ dùng field đã verified: `views, likes, replies, reposts, quotes` — không có "shares")

```python
def popularity_index(insights: PostInsights) -> int:
    """views — Threads không có reach/impressions, đây là proxy tốt nhất đã verify."""

def engagement_rate(insights: PostInsights) -> float:
    """(likes + replies + reposts + quotes) / views * 100.
    Thực tế là property `PostInsights.engagement_rate` (src/api/models.py), không phải hàm trong
    src/analysis/; `quotes` có ở tử số từ 2026-08-30."""

def share_rate(insights: PostInsights) -> float:
    """(reposts + quotes) / views * 100 — 'bao nhiêu người xem đăng lại / trích dẫn' (tên từ ADR-0012).
    CHỈ nhận insights — không nhận post/age/topic (đó là explanatory variables riêng)."""

def conversation_rate(insights: PostInsights) -> float:
    """replies / views * 100. V2: nâng cấp bằng unique repliers/reply depth qua ContentUnit."""
```

### Central tendency: median + IQR + n, mean chỉ để phân tích (`src/analysis/engagement.py`, Layer 2, 2026-09-03)

> **ADR-0023 (2026-10-09):** API vẫn trả `mean` cho phân tích/script nhưng **UI không hiện mean** — số chính là
> median, dòng phụ là IQR + n. Lý do: rate lệch phải, mean bị vài bài đột biến kéo lên (số đo trong ADR-0023).

```python
def median_engagement_rate(insights: list[PostInsights]) -> float:
    """Median of engagement_rate — dùng song song average_engagement_rate() (mean).
    Mean bị 1 bài đột biến kéo lệch; median phản ánh 'trải nghiệm điển hình' bền hơn."""

@dataclass(frozen=True)
class EngagementBucketStats:
    median: float
    mean: float
    n: int
    iqr_low: float   # Q1, statistics.quantiles(..., method="inclusive")
    iqr_high: float  # Q3
    insufficient_data: bool  # True nếu n < MIN_N_PER_BUCKET

def engagement_by_hour(posts, insights, *, timezone=None) -> dict[int, EngagementBucketStats]: ...
def engagement_by_weekday(posts, insights, *, timezone=None) -> dict[int, EngagementBucketStats]: ...
```

**Breaking change (2026-09-03)**: `engagement_by_hour`/`engagement_by_weekday` trước đây trả `dict[int, float]` (mean thô) — nay trả `dict[int, EngagementBucketStats]`. Lý do: case thực nghiệm median 412 vs mean 2.254 (gấp 5.5 lần, nguồn `Hwemo-Chung/threads-analytics`) cho thấy "giờ tốt nhất" theo mean có thể là "giờ tệ nhất" theo median — 1 con số mean đơn lẻ không đủ để kết luận, cần median (bền với outlier) + n + spread đi kèm để biết có đủ căn cứ diễn giải không. `MIN_N_PER_BUCKET = 5` (mượn `vunderkind/threads-analytics`) — bucket dưới ngưỡng này vẫn trả về số liệu thô (không loại bỏ) nhưng đánh dấu `insufficient_data=True`, tầng trình bày phải tôn trọng cờ này (không tuyên bố "giờ này tốt nhất" từ 1-2 bài). Đây là ứng dụng trực tiếp tầng 3 "Narrative Layering Principle" ở trên. Xem "Narrative Layering Principle" cho thứ tự trình bày đầy đủ.

### Suy diễn thống kê: `compare_groups()` (`src/analysis/significance.py`, Layer 4 — phương pháp từ ADR-0023)

```python
@dataclass(frozen=True)
class ComparisonResult:
    median_a: float
    median_b: float
    n_a: int
    n_b: int
    p_value: float | None              # 2 phía, kiểm định ghi ở test_method; None nếu 1 nhóm rỗng
    test_method: "brunner_munzel_permutation" | "mann_whitney" | None
    p_value_mann_whitney: float | None # phân tích độ nhạy
    effect_size: float | None          # Cliff's delta [-1, 1], dương = group_a có xu hướng lớn hơn
    effect_size_ci_low: float | None   # CI 95% của delta từ cùng phân phối hoán vị, CHƯA hiệu chỉnh
    effect_size_ci_high: float | None
    median_diff_ci_low: float | None   # bootstrap percentile, median(b) − median(a) — chỉ mô tả
    median_diff_ci_high: float | None
    insufficient_data: bool            # min(n_a, n_b) < MIN_N_PER_BUCKET

def compare_groups(group_a, group_b, *, n_resamples=1000, n_permutations=100_000, random_seed=None): ...
def brunner_munzel_permutation(group_a, group_b, *, n_permutations, random_seed) -> BrunnerMunzelResult | None: ...
def brunner_munzel_asymptotic(group_a, group_b) -> BrunnerMunzelResult | None: ...  # chỉ để so sánh
def holm_adjust(p_values: list[float]) -> list[float]: ...
```

**Engine dùng chung** cho mọi so sánh 2 nhóm: topic vs phần còn lại của kênh (ADR-0023), tầng reach vs phần còn lại
(ADR-0012), có/không author reply event (`topic_affinity.py`, Layer 7). Câu hỏi luôn là "bài nhóm A có xu hướng cao hơn
bài nhóm B không" — Cliff's delta = P(A > B) − P(A < B). Phương pháp chọn qua 3 bước, mỗi bước bị thay vì một bằng
chứng mô phỏng (`scripts/topic_method_report.py` mục 5, ở ngưỡng 0.05 **và** ngưỡng chặt nhất của Holm 0.05/27):

1. **Mann-Whitney** (bộ cũ, port từ `vunderkind/threads-analytics`) suy phương sai từ công thức, giả định 2 nhóm cùng
   phân phối → topic phân tán gấp đôi kênh: báo động giả ~13–14% thay vì 5%; topic đồng đều hơn: gần như mù. Topic gồm
   bài cùng nội dung nên độ phân tán thường khác kênh (IQR topic ÷ phần còn lại 0.18–1.52, mục 4).
2. **Brunner-Munzel xấp xỉ t** ước lượng phương sai từ dữ liệu (hết lỗi trên ở ngưỡng 0.05) nhưng phân phối t sai ở
   vùng đuôi khi mẫu nhỏ → ở 0.05/27 báo động giả gấp 2–10 lần với topic 4–13 bài.
3. **Brunner-Munzel hoán vị có chuẩn hoá** (Neubert & Brunner 2007) — **dùng**: phân phối tham chiếu của
   T = (p̂ − ½)/SE dựng bằng 100.000 lần xáo nhãn (mỗi lần tính lại cả p̂ lẫn SE), ở ngưỡng Holm không vượt mức đạt
   được ngoài sai số Monte Carlo trừ 1 ô (ở 0.05 có 2 ô vượt, 1 ô chưa rõ nguyên nhân — ADR-0023); CI của delta từ cùng phân phối (Pauly, Asendorf & Konietschke 2016). Còn lệch khi topic rất nhỏ (n = 5) VÀ
   phân tán hơn kênh; bảo thủ (mất power, không sinh kết luận sai) khi topic đồng đều hơn kênh — trường hợp phổ biến.

- 2 nhóm tách hẳn → SE = 0, p hoán vị vẫn xác định, không có CI. 1 nhóm < 2 phần tử hoặc NaN → p Mann-Whitney
  (`test_method = "mann_whitney"`). Mọi giá trị bằng nhau → p = 1.
- p phụ thuộc seed (sai số Monte Carlo ≈ ±0.0002 ở p = 0.002: p = 2 × đuôi nhỏ hơn q nên SE = 2·√(q(1−q)/B)) → mọi chỗ số liệu được trình bày truyền `random_seed`.
  ~2.5 giây mỗi phép so ở n ≈ 146 → tính sẵn trong job, không theo request.
- CI bootstrap percentile của delta đã bị loại: loại trừ 0 quá thường khi topic nhỏ (7.3–16.8% thay vì 5%, mục 5c).
- **Holm** (`holm_adjust`, Holm 1979) kiểm soát xác suất có ≥ 1 kết luận sai trong cả họ, đúng với mọi kiểu phụ thuộc
  giữa các phép so (các nhóm "phần còn lại" chồng lên nhau). **Họ = mọi phép so có p xác định cùng hiện trên 1 trang,
  kể cả topic n < 5** (Topics: số topic × 3 chỉ số, API trả `holm_family_size`; landing dùng đúng p Holm của cùng họ).
  Chỉ được khẳng định khi p Holm < 0.05 **và** kết luận qua luật bền qua các cách chia cụm (ADR-0024; luật chốt trước ở
  ADR-0036). RQ-01 đã áp luật một lần, trên cách chia ngày 2026-11-04: 0 kết luận qua; luật chưa áp cho cách chia hằng
  ngày (ADR sau RQ) — chưa có câu khẳng định nào; CI ghi "unadjusted".
- `insufficient_data` dùng LẠI `MIN_N_PER_BUCKET` của `engagement.py` (1 nguồn sự thật "mẫu quá nhỏ để diễn giải").
  Đây là tầng 5 "Narrative Layering Principle".

### So sánh topic với phần còn lại của kênh (ADR-0023)

- Nhóm so sánh: **topic vs mọi bài có embedding còn lại, gồm bài nhiễu HDBSCAN** — "phần còn lại của kênh" là cách
  người đọc hiểu; bỏ nhiễu sẽ bỏ ~41% kênh. So với 1 con số median kênh bị loại vì median đó chứa chính topic và có
  sai số riêng. Median kênh vẫn là đường mốc trên biểu đồ.
- Phép so hợp lệ vì **việc chia topic không nhìn kết quả**: gom cụm chỉ nhận `(id, full_text)`
  (`src/pipeline/clustering_export.py`), không thấy views/engagement — không có "phân tích vòng tròn".
- Sức mạnh thống kê thấp: với cỡ topic 8–13 bài, chỉ chênh lệch |delta| ≳ 0.62–0.75 mới được phát hiện 80% số lần ở
  bước chặt nhất của Holm 27 (mục 6) — "not distinguishable" ≠ "no difference".
- Đây là phân tích thăm dò trên quan sát, không nhân quả; thành viên cụm có thể đổi giữa các lần chạy nên p đổi theo.
- **Độ bền qua các cách chia cụm (ADR-0024, 2026-10-18):** 16 lần gom cụm (2–17) chỉ là 5 cách chia khác nhau (cùng
  dữ liệu → nhãn y hệt; thêm 1–5 bài → ARI 0.30–0.48 so với lần trước). "Cùng cách chia" = nhãn của mọi unit giống hệt,
  không phải ARI = 1 (ARI chỉ tính trên unit chung). Giữ cố định số liệu, 5 cách chia cho **0 / 2 / 0 / 1 / 1** kết luận
  đạt — giữ cố định cả tập bài (144 unit chung) vẫn vậy. Bài của topic_11 ở lần 16: 9–11 bài luôn chung 1 cụm ở các
  cách chia khác, nhưng chỉ thành kết luận khi ranh giới cụm ôm gọn chúng. Sinh lại bằng `uv run python -m
  scripts.topic_stability_report --reference-run 16 --reference-cluster 8`. Vì vậy kết quả so sánh hiển thị **dạng
  gợi ý** ("a lead, not a finding": δ + CI + p Holm, câu giới hạn; lịch sử "đạt ở k trong m cách chia" — mục dưới)
  cho tới khi RQ-01 (đa seed) đo xong và ADR sau RQ đưa vào sản phẩm luật bền đã chốt trước.
- **Luật bền chốt trước (ADR-0036, 2026-11-04; thiết kế: `docs/rq/RQ-01-seed-stability.md`):** một kết luận (topic,
  tỉ lệ) chỉ được khẳng định khi verdict ở lần gom cụm tham chiếu là `higher` / `lower` (p Holm < 0.05, không cờ
  `insufficient_data`) **và** giữ ở ≥ 75 / 100 lần gom cụm lại (seed UMAP + đảo thứ tự + bỏ 3% bài). "Giữ" ở một lần = topic có cụm
  khớp (Jaccard > 0.5, quy ước `fpc::clusterboot`) và cụm đó lại có verdict cùng hướng theo `testVerdict` (p Holm < 0.05,
  không cờ mẫu nhỏ) — cùng dấu δ thôi chưa đủ. ADR sau RQ chỉ ghi lại luật này, không chọn lại.
- **Lịch sử "đạt ở k trong m cách chia" (ADR-0024 quyết định 3; Thy chốt cách đếm 2026-10-20):**
  `src/analysis/partition_history.py`, `GET /topics/comparisons` tính khi đọc từ `cluster_runs.labels_json` +
  `topic_comparisons` đã lưu (không bảng mới, không sửa job; ~8 ms/request trên 19 lần gom cụm). (1) Mỗi cách chia đếm
  **1 lần, bằng lần so sánh mới nhất** của nó (số views đầy đủ nhất) — đếm "đạt ở bất kỳ ngày nào" sẽ thổi phồng vì
  nhìn nhiều lần trên cùng 1 bằng chứng. (2) **m chỉ gồm cách chia kiểm định được** (đủ `MIN_N_PER_BUCKET` bài đo được
  mỗi phía); cách chia thiếu bài không có kết luận nên không tính là "không đạt", đếm riêng `too_few_posts`. (3) k tách
  theo hướng (`higher`/`lower`); hướng hiển thị (`display_direction`): chưa đạt → không hướng, 1 hướng → hướng đó,
  cả 2 → dấu δ hiện tại; landing ghi ↑/↓. (4) Ghép qua id bền `topic_N` (ADR-0018). Chỉ đếm cách chia có kết quả so
  sánh đã lưu — UI nói "tested on N clusterings", không "clustered N ways". Giới hạn: topic gộp/tách nhận id mới → lịch sử bắt đầu lại (topic_8 lần 9, 12 bài, đạt, gần như chắc cùng tín hiệu với
  topic_11 — ADR-0024 bằng chứng 4 — nhưng đếm riêng); cùng 1 id vẫn có thể ứng với số bài rất khác nhau (topic_11: 4 →
  18 → 13 → 10 bài). Lịch sử chỉ có từ lần 9 (2026-10-09, lần đầu bước so sánh chạy). Số 2026-10-20: 19 lần gom cụm = 6
  cách chia, 5 cách chia có kết quả so sánh; topic_11 engagement **2 of 3** (+1 thiếu bài), mọi topic khác hiện có 0
  lần đạt engagement. Đây là bản ghi, **không phải luật bền**. Sinh lại bằng `uv run python -m
  scripts.topic_stability_report --history-only` (mục 6).
- **Chạy ở đâu (Việc 3, 2026-10-09):** bước cuối `compare` của job NLP (`src/pipeline/compare_topics.py` →
  `src/analysis/topic_comparison.py`) tính mọi topic × engagement / share_rate / conversation + dòng nhiễu và dòng
  kênh (chỉ mô tả) trên lần gom cụm mới nhất, ghi `topic_comparison_runs` + `topic_comparisons` (giữ lịch sử mỗi lần
  gom cụm). ~70 giây/27 phép so → không tính theo request; chỉ sau lần gom cụm (12:30), không sau mỗi snapshot 4h vì
  thành viên topic chỉ đổi lúc gom cụm (Thy chốt D1). API `GET /topics/comparisons` trả kèm `holm_family_size`,
  `computed_at`, `snapshot_as_of` (snapshot mới nhất đã dùng); kết quả thuộc lần gom cụm cũ → `stale`, API ẩn δ/p,
  giữ phần mô tả (D3); `scripts/job_health.py` cảnh báo. Mẫu số = unit trong lần gom cụm, khác "bài gốc đo được" của
  Overview (`docs/design/topics-data-audit.md` mục 1–2).
- **Tái lập:** cùng tập giá trị + cùng seed → cùng p và CI bất kể thứ tự bài (engine sắp xếp mỗi nhóm trước khi xáo,
  2026-10-09 — trước đó job và `scripts/topic_method_report.py` lệch tới 0.008 vì đưa bài vào theo thứ tự khác).
- **Số in trong ADR-0023 và ADR-0012 tính TRƯỚC thay đổi đó** (và trên snapshot sớm hơn trong ngày), nên chạy lại lệch
  trong sai số Monte Carlo. Kết luận họ 27 không đổi — trên lần gom cụm 9, snapshot 2026-10-09T15:18Z: 3/27 đạt
  (topic_8 engagement p Holm 0.0016 · topic_8 share_rate 0.0036 · topic_0 conversation 0.0255; topic_4 engagement
  0.151, không đạt). **Riêng ô minh hoạ "họ 9" của ADR-0023 (topic_4 = 0.049) nay là 0.0502** — đúng ô sát ngưỡng mà
  ADR dùng làm ví dụ 2 họ kết luận ngược nhau; lập luận chọn họ 27 (1 topic = 1 kết luận ở mọi nơi) không dựa vào số
  này, nhưng ví dụ cụ thể không còn đúng trên dữ liệu hiện tại. Số hiện hành: `GET /topics/comparisons`.

### Sàn views cho bảng top theo tỉ lệ (ADR-0023 1f)

`views_floor()` (`src/analysis/stats.py`) = P25 views của các bài gốc đo được, `statistics.quantiles(method="inclusive")`
(Hyndman & Fan 1996 loại 7, cùng cách tính IQR), tính lại mỗi request. `/analytics/overview` chỉ xếp vào 3 bảng top
bài có views ≥ sàn, trả `views_floor`, `views_floor_rule`, `below_views_floor`; phân phối và bucket giờ/thứ vẫn dùng
mọi bài đo được. < 2 bài đo được → không có sàn, không lọc. Căn cứ: sai số chuẩn nhị thức của tỉ lệ ở bài ít views
lớn hơn ~5 lần (ADR-0023 mục 7).

### Tầng reach: `assign_reach_tiers()` (`src/analysis/reach.py`, Layer 3, ADR-0012, 2026-10-06)

```python
def estimate_maturity(curves) -> MaturityEstimate:
    """P90 thời gian đạt 90% views mới nhất, trên các bài có snapshot đầu < 1 ngày sau khi
    đăng và snapshot cuối >= 14 ngày — tính lại mỗi lần."""

def relative_reach(views_in_post_order, window=20, min_prior=10):
    """views ÷ median views của tối đa 20 bài gốc đo được đăng ngay trước; None khi < 10 bài trước."""

def assign_reach_tiers(views_in_post_order, ages_days, maturity) -> ReachTiers:
    """P50 / P80 của reach tương đối trên bài đã chín + có mốc so sánh →
    "Above median reach" (above_median) / "Top 20% reach" (top_20)."""
```

"Bài nào lan rộng" đo bằng **độ phủ (views)**, không bằng tỉ lệ chia sẻ — `share_rate` là một chiều khác (engagement rate median "Top 20% reach" 1.61%, n = 27, vs dưới median 2.13%, n = 67: Cliff's δ = −0.32, CI 95% hiệu median [0.06; 0.94] điểm % — số lúc chốt ADR-0012, bộ Mann-Whitney cũ; chạy lại bằng engine hoán vị ADR-0023 trên dữ liệu 2026-10-09: δ −0.32, CI của δ [−0.56; −0.07], p Holm 0.031; tầng giữa chưa phân biệt được). Views thô tương quan âm với tuổi bài (Spearman ρ = −0.39, p ≈ 8e−7, n = 146: kênh lớn dần), nên tầng xếp theo **reach tương đối** = views ÷ mức gần đây của kênh — median tối đa 20 bài trước (ρ với tuổi bài còn 0.04, p = 0.62, n = 135). Views thô ở cùng phân vị trả kèm làm tham chiếu (`p50_views`, `p80_views`). Tuổi để xét độ chín là tuổi tại snapshot mới nhất (cron có thể ngắt vài ngày). Bài chưa chín → `still_growing`, chưa xếp tầng, API trả `relative_reach = null`. Tên tầng tự giải thích, không dùng nhãn cũ (Thy chốt 2026-10-06). Số liệu sinh lại bằng `uv run python -m scripts.reach_report`. API: `GET /analytics/reach`. Chi tiết, phương án đã loại (P90 tỉ lệ chia sẻ + sàn views P25 cũ) và độ nhạy cửa sổ 10/20/30: ADR-0012.

**Hạn chế đã biết — cửa sổ mốc 20 bài (Thy chốt giữ, 2026-10-07):** mốc (tối đa 20 bài trước) thường trải ~48 ngày, nhưng có bài trải tới 240 ngày. 21/135 bài đã xếp tầng có mốc rộng hơn 90 ngày — đúng điều kiện "xem lại" của ADR-0012. Đó là các bài đăng 2025-09-26 → 2026-01-07, có mốc kéo về 2025-04-14 → 2025-09-26, khi kênh còn đăng thưa; 10 bài trong số đó là bài đầu kênh, chỉ có 10–19 bài trước (mốc neo vào bài đầu tiên). Với các bài này hiệu chỉnh tăng trưởng yếu hơn; giả thuyết: mốc lấy từ thời kênh còn nhỏ làm reach tương đối bị thổi phồng — 3 bài trong số đó đang ở "Top 20% reach" chỉ nên coi là tạm thời. Phương án đã bàn nếu cần đổi: cửa sổ theo thời gian (VD bài trong 45 ngày trước, ≥ 10 bài) — sẽ là ADR mới. Mọi số ở đây do `scripts/reach_report.py` in (dòng `baseline span` và dòng ngay sau).

### Velocity & Momentum (cần `insights_snapshots`, KHÔNG dùng lifetime metric đơn lẻ)

**Hàm có, chưa nối vào sản phẩm** — `src/analysis/velocity.py` có `view_velocity` / `amplification_velocity` /
`window_velocity` kèm test, nhưng chưa endpoint hay job nào gọi; dashboard ghi "deferred" (giới hạn lấy mẫu bên dưới).

```python
def view_velocity(t1: InsightSnapshot, t2: InsightSnapshot) -> float:
    """(views_t2 - views_t1) / (t2 - t1, giờ)."""

def amplification_velocity(t1: InsightSnapshot, t2: InsightSnapshot) -> float:
    """Δ(reposts + quotes) / Δt."""
```

```python
def window_velocity(snapshots: list[InsightSnapshot]) -> float:
    """Hệ số góc hồi quy tuyến tính views~time (numpy.polyfit bậc 1) trên TOÀN BỘ
    chuỗi snapshot trong 1 window — yêu cầu >=3 điểm, raise ValueError nếu <3
    (2 điểm dùng view_velocity)."""
```

**"Window velocity" (Layer 5, 2026-09-03)** — bổ sung `view_velocity`/`amplification_velocity` (2 điểm, "velocity hiện tại"), KHÔNG thay thế: với 1 post có ≥3 snapshot trong 1 window xác định (VD 24h — cron 4h, nhưng xem giới hạn lấy mẫu bên dưới: thực tế thường < 3 điểm), hồi quy trên TOÀN BỘ chuỗi ổn định hơn trước nhiễu do lịch cron không hoàn hảo, thay vì chỉ lấy 2 điểm đầu-cuối (nhạy với 1 điểm lỗi/trễ). Ở tầng trình bày, LUÔN hiện chuỗi snapshot thô (timestamp, views — tầng 1 "Narrative Layering Principle") TRƯỚC khi hiện slope tính ra (tầng 2/3).

**Giới hạn lấy mẫu — snapshot hở ban đêm (ADR-0017, 2026-10-04):** máy chạy cron dùng Modern Standby, tiến trình bị đóng băng khi máy ngủ → lượt snapshot ban đêm thường không hoàn thành. Số liệu lấy bằng `python -m scripts.snapshot_coverage` (chạy lại trước khi trích; lần đo 2026-09-10 → 2026-10-04): 2,4 lượt/ngày (lịch 6); khoảng trống > 5h: n = 29, trung vị 15,7h; 4h–8h giờ Paris không có lượt nào; số snapshot trong 24h đầu của 1 root post: n = 6, trung vị 2. Hệ quả: (1) mọi velocity/slope tính theo khoảng thời gian THẬT giữa 2 snapshot (`fetched_at` — `view_velocity` đã làm vậy), không giả định cách đều 4h; (2) slope qua đêm là nội suy qua khoảng trống ~16h, không phải quan sát — không kết luận gì về tăng trưởng ban đêm Paris (= sáng/trưa Việt Nam, khung giờ audience VN có thể hoạt động mạnh); (3) `window_velocity` 24h (≥ 3 điểm) thường không tính được — báo số bài bị loại; (4) mốc 24h/72h của longevity chưa có quy tắc chọn snapshot (độ lệch tối đa cho phép) — chốt bằng ADR/RQ trước khi tính, bài lệch quá ngưỡng bị loại và báo số bị loại (tinh thần ADR-0011); (5) 2 lượt chạy chồng (VD chạy bù khi máy thức + lượt theo lịch) có thể ghi 2 dòng cho cùng bài cách nhau ~1 phút — gom theo lượt trước khi tính slope (như `snapshot_coverage.py`), tới khi Phase C khoá chống chạy chồng.

`MomentumIndex = CurrentVelocity / HistoricalMedianVelocity(age, publish_slot)` — **V2, không phải V1**: cần đủ nhiều post × nhiều snapshot tích luỹ hàng tháng mới có "historical median" ý nghĩa. Chỉ hook sẵn interface, chưa implement.

### Longevity

**Spec, chưa implement** — chưa có hàm `late_engagement_share` trong code; dashboard ghi "deferred".

```python
def late_engagement_share(snap_24h: InsightSnapshot, snap_72h: InsightSnapshot) -> float:
    """(Interactions_72h - Interactions_24h) / Interactions_72h,
    Interactions = likes+replies+reposts+quotes. Phân biệt burst-and-die (~95% ở 24h)
    vs long-tail (tăng dần tới 72h) — khớp quan sát thật: bài lan rộng trên Threads
    có thể sống tới 3 ngày."""
```

Khi implement, chỉ tính được cho post **có snapshot ở mốc 24h và 72h sau khi đăng** — post đăng trước khi job snapshot 4h chạy (2026-08-31) có snapshot nhưng không có 2 mốc này, nên không tính được; chỉ áp dụng post đăng từ ngày đó.

### Freshness (tách hẳn khỏi share rate)

```python
def freshness_weight(
    age_hours: float,
    *,
    grace_hours: float = 12.0,      # hypothesis ban đầu — CHƯA calibrate
    half_life_hours: float = 48.0,  # hypothesis ban đầu — CHƯA calibrate
) -> float:
    age_hours = max(age_hours, 0.0)
    if age_hours <= grace_hours:
        return 1.0
    return 0.5 ** ((age_hours - grace_hours) / half_life_hours)
```

**Chỉ dùng khi hỏi "bài nào đang hot NGAY BÂY GIỜ"** — KHÔNG nhân vào `share_rate`/báo cáo trend theo tuần/tháng (post 20 ngày trước vẫn có thể là bài lan rộng nhất quý — nhân recency vào sẽ xoá sổ sai semantic). `grace_hours=12`/`half_life_hours=48` là hypothesis dựa trên quan sát cá nhân tác giả (audience VN thức dậy trễ hơn giờ đăng ở Pháp), **cần calibrate lại bằng dữ liệu khi đủ snapshot** — đúng tinh thần "initial heuristic later calibrated using observed engagement distributions" cho portfolio.

**Confounding factor cần nhớ**: low engagement 6h đầu có thể do audience VN đang ngủ (giờ Pháp buổi tối), KHÔNG đồng nghĩa content dở — đây là lý do velocity/momentum quan trọng hơn recency đơn thuần (2 post cùng age=12h có thể 1 bài đang tăng tốc, 1 bài đang giảm tốc — recency không phân biệt được, velocity thì có).

### Reply-level analysis (`src/analysis/reply_thread.py`, Layer 6, 2026-09-03)

```python
def unique_repliers(root_post_id: str, conn: sqlite3.Connection) -> int:
    """Số người reply RIÊNG BIỆT (loại is_reply_owned_by_me=True). Dùng username
    khi có, fallback post.id khi thiếu (over-count có chủ đích, ghi rõ hạn chế)."""

def reply_depth(root_post_id: str, conn: sqlite3.Connection) -> int:
    """Độ sâu tối đa chuỗi replied_to_id tính từ root — 0/1/2+."""

def early_reply_velocity(root_post_id: str, conn: sqlite3.Connection, window_hours: float = 24.0) -> float:
    """Số reply audience / giờ trong window_hours đầu kể từ lúc root đăng."""
```

Tính trực tiếp trên graph đã có sẵn trong `posts` (`is_reply`/`replied_to_id`/`root_post_id`/`is_reply_owned_by_me`) — trước giờ các reply chỉ đóng góp vào `conversation_rate` (đếm gộp). Căn cứ chính thức: Meta Transparency Center liệt kê "engagement của descendant ở level 2 trong 1h/6h" là 1 prediction feature THẬT trong ranking — cho phép trích dẫn khi trình bày hạng mục này. `unique_repliers`/`early_reply_velocity` chỉ tính audience (loại mọi reply của tác giả) — **= 0 với data hiện tại** vì bình luận follower chưa được lưu; có số thật sau ADR-0007, không hiển thị trên dashboard trước đó; `reply_depth` tính trên toàn graph (audience có thể reply vào self-continuation, vẫn là 1 phần cấu trúc thread thật). So sánh nhóm dùng `compare_groups()` ở tầng gọi, không lặp logic thống kê trong module này.

### Topic Affinity (đổi tên từ `topic_trend_score` — không đo được "đang trend trên Threads" với Standard Access + ~2 post/ngày)

**Spec, chưa implement** — chưa có hàm `topic_affinity_score` trong code (`src/analysis/topic_affinity.py` chỉ chứa phần
reply-strategy ở mục dưới).

```python
def topic_affinity_score(topic_id: str, window_days: int) -> float:
    """Median share rate/engagement CỦA CHÍNH KÊNH cho topic này trong window_days,
    so với baseline toàn kênh cùng window."""
```

**2 khái niệm thời gian tách biệt, không trộn**: `post_maturity_window` = 0-72h (lifecycle 1 post — giả định, dùng cho reply/velocity; KHÁC mốc chín đo được của tầng reach, ADR-0012: P90 thời gian đạt 90% views, 4.0 ngày tại 2026-10-06 — nên xem lại 72h khi đủ đường cong) vs `report_window` = 7d/14d/30d/90d (khung phân tích kênh — ưu tiên 30d/90d vì ~2 post/ngày, 7d chỉ ~14 post quá thưa để có ý nghĩa thống kê, giữ lại cho operational monitoring).

### Reply-strategy evidence (`src/analysis/topic_affinity.py`, Layer 7, 2026-09-03)

```python
def is_author_reply_event(post: ThreadsPost, root_content_unit: ContentUnit) -> bool:
    """True nếu post.is_reply_owned_by_me=True VÀ post KHÔNG thuộc
    root_content_unit.continuations — tác giả trả lời vào cuộc trò chuyện
    audience, không phải tự nối tiếp nội dung mình."""

def compare_with_without_author_reply(
    posts_with_reply: list[float], posts_without_reply: list[float]
) -> ComparisonResult:
    """Tái sử dụng compare_groups() (Layer 4) — KHÔNG viết lại logic thống kê."""
```

**Correlation, not causation — PHẢI đọc trước khi diễn giải**: dù kết quả có ý nghĩa thống kê, KHÔNG kết luận "tác giả reply nhiều hơn LÀM cho bài lan rộng hơn". Confound đã biết: chiều nhân quả nhiều khả năng ngược lại — bài đang lên top khiến tác giả chủ động reply nhiều hơn để tận dụng đà, không phải reply là nguyên nhân. Kết quả chỉ có giá trị mô tả tương quan quan sát được, dùng để hình thành giả thuyết, không dùng để khẳng định 1 chiến lược content.

### Timing Fit

**Spec, chưa implement** — chưa có hàm `audience_activity_profile` trong code.

```python
def audience_activity_profile() -> dict[int, float]:
    """Infer giờ audience active từ chính velocity data kênh: group Δviews/hour theo
    publish_hour + hour_since_publish, lấy median. Đối chiếu get_follower_demographics(
    breakdown="country") (đã build, CHƯA gọi live — cần verify) để có empirical evidence
    cho hypothesis timezone VN/Pháp."""
```

### V2 (ngoài roadmap C–F — cần data tích luỹ hàng tháng)

`MomentumIndex`, maturation curve/`Projected72h` theo publish_slot (cần "vài trăm post" — với ~2 post/ngày là hàng tháng), multimodal (vision/ASR ảnh/video), ghost-post/poll/location đưa vào scoring (hiện chỉ lưu schema).

---

## 6 fixed category (câu hỏi nghiên cứu RQ-08)

| Chủ đề | Posts điển hình |
|--------|-----------------|
| Alternance | Kinh nghiệm alternance, tìm chỗ thực tập |
| CV | Cách viết CV Pháp, tips hồ sơ |
| Entretien | Tips phỏng vấn, câu hỏi thường gặp |
| Lifestyle / Đi đâu chơi gì | Địa điểm, trải nghiệm tại Pháp |
| Data / Insights | Posts dạng data, số liệu |
| Divers | Các chủ đề tổng hợp khác |

6 nhãn cố định do tác giả tự định nghĩa. Ban đầu dùng để chọn template ảnh cho bài đăng — tính năng đó đã bị loại khỏi scope (ADR-0001), nên bộ phân loại có giám sát trên 6 nhãn này giờ là **một câu hỏi nghiên cứu độc lập** (RQ-08, xem `docs/roadmap.md`): so sánh bậc thang baseline có giám sát với **cluster khám phá được** (unsupervised) — xem "NLP Pipeline" bên dưới.

---

## NLP Pipeline

> Redesign 2026-08-30 — thay thế hoàn toàn cách tiếp cận cũ ("keyword matching + Claude classification"). Đây là portfolio thể hiện chuyên môn NLP/ML, nên pipeline có tokenization → vector hoá → classify/cluster đúng phương pháp luận, không dùng LLM như black-box classifier.

**Quan trọng — giới hạn cần hiểu trước khi đọc**: Threads (nền tảng) có dùng NLP/embedding/graph-based ranking nội bộ để vận hành — nhưng đó là hệ thống **của Meta, không public, không truy cập được** qua Threads API (Standard Access chỉ đọc data tài khoản `thydilammuon`, không có signal ranking/graph nội bộ của Meta). Pipeline dưới đây là hệ thống **độc lập, tự phân tích data của chính tài khoản** — không phải "kết nối vào AI của Threads".

**Quy ước ngôn ngữ**: pipeline nội bộ (code, docs) tiếng Việt như toàn dự án. **Mọi output hướng ra ngoài** (dashboard UI copy, tên/mô tả topic do LLM sinh, RAG response) — **tiếng Anh 100%**.

### ContentUnit — abstraction cho thread dài + text attachment

Threads cho phép: (a) post đơn ≤500 ký tự, (b) `text_attachment` tới 10.000 ký tự (từ 09/2025 — đọc được qua field hay không **chưa verify**), (c) chuỗi self-reply liên tiếp (5-15 post) nối thành 1 "bài dài" (verify field `root_post`/`replied_to`/`is_reply_owned_by_me` — xem bảng ở "Threads API Integration"). `ThreadsPost` (`src/api/models.py`) vẫn là raw ingestion layer map 1:1 media object, **không đổi**. `ContentUnit` là layer derived, xây TỪ 1+ `ThreadsPost`:

```python
@dataclass(frozen=True)
class ContentUnit:
    root: ThreadsPost
    continuations: list[ThreadsPost]   # reply vai self_continuation (tác giả viết tiếp bài — ADR-0004)
    text_attachment: str | None
    full_text: str                     # root + continuations + text_attachment
    media: list[ThreadsPost]
```

**Câu trả lời của tác giả cho follower (`author_answer`) KHÔNG gộp vào `full_text`** — đó là hội thoại, không phải nội dung bài; bình luận của follower chưa được lưu (ADR-0007).

> **Phân vai reply (ADR-0004, 2026-10-01)**: `/me/replies` chỉ trả reply của chính tác giả, với 3 vai — `self_continuation` (đi ngược `replied_to` qua các đoạn nối chuỗi tới được root → gộp vào `full_text`), `author_answer` (trả lời bình luận follower, kể cả viết tiếp dưới câu trả lời đó, hoặc `replied_to` rỗng → không gộp), `outbound` (bài người khác). Chỉ suy từ đồ thị `replied_to`, không từ timestamp (composer nhiều phần cho timestamp trùng/ngược). Số đo 2026-10-01: 353 / 674 / 342. Trước ADR-0004, code gộp cả câu trả lời follower vào `full_text` (số đoạn gộp vào mỗi bài gần gấp 3 số đoạn viết tiếp thật, 2,35/bài) — topic và CMI tính trên văn bản lẫn. `full_text` = root + self_continuation (thứ tự đọc của cây) + `text_attachment`.
>
> **Verify live `/{root_id}/conversation` (2026-10-01, chỉ đọc, 1 bài)**: trả cả bình luận follower có `text` + `username` (8/8). Chưa lưu — cần ADR-0007 (privacy, pseudonymize username) trước khi có bảng `audience_replies`/`qa_pairs`.

**Schema mở rộng cho field mới Meta công bố** (context feature, KHÔNG nhét vào scoring formula tới khi có post thật dùng): `is_ephemeral` (ghost post tự hết hạn 24h → cohort longevity riêng), `format_type`, `location_id`, `reply_approvals_enabled` (nếu bật → `conversation_rate` bị selection bias).

### Kiến trúc NLP

```
Raw post (root + continuations, giữ NGUYÊN — không strip emoji/hashtag)
      ↓ text.py            raw_text (bất biến) + normalized_text (chỉ whitespace + URL, tối thiểu)
      ↓ language.py        LanguageInfo (metadata, KHÔNG rẽ nhánh xử lý downstream)
      ↓ embed()            sentence-transformers multilingual (bge-m3 / multilingual-e5-large)
      │                    — luôn chạy trên MỌI post, không có bước "chọn model theo ngôn ngữ"
      │
      ├─ Fixed-category classification (6 lớp — câu hỏi nghiên cứu RQ-08, CHƯA LÀM)
      │  bậc thang baseline → SVM-RBF, nested CV + bootstrap CI trên gold label tác giả tự gán
      │
      ├─ Unsupervised topic discovery (khám phá + visualize, cho analytics)
      │  UMAP (giảm chiều → 3D) + HDBSCAN (cluster trên TOẠ ĐỘ UMAP — xem methodology log bên dưới)
      │
      │  → LLM (Claude) tóm tắt mỗi cluster → tên + mô tả TIẾNG ANH
      │  → (RQ-08) so sánh với 6 category cố định (ARI/purity score)
      │
      └─ Knowledge base (roadmap Phase E) — tái dùng embedding đã persist, hybrid BM25 + dense
```

### 3 nguyên tắc từ paper "Challenges of Computational Processing of Code-Switching" (áp dụng 2026-08-30)

1. **Code-switching là metadata, không phải routing constraint** — không có bước "language detection → chọn model xử lý riêng cho ngôn ngữ đó" (error propagation: nếu LID sai, mọi bước sau sai theo). 2 nhánh `language.py`/`embed()` chạy song song, độc lập.
2. **Giữ nguyên ngữ liệu, không "clean" quá tay** — bỏ hẳn kế hoạch strip emoji/hashtag/"từ nước ngoài" trước embedding. Social media text: 1 token có thể emoji mang tín hiệu sentiment/lan truyền thật (`"OpenAI cooked 😭🔥 #GPT6"` → xoá emoji/hashtag là mất signal). Giữ song song `raw_text` (bất biến, để rerun pipeline khi model tốt hơn — lưu tại `data/raw/`, KHÁC `data/cache/` hiện có vì cache TTL 6h còn raw archive không hết hạn) + `normalized_text` (nhẹ — chỉ whitespace/URL + Unicode NFC + gộp dấu thanh cũ/mới "oa"/"uy", thêm Layer 9 2026-09-03, xem `src/processing/text.py`; KHÔNG động vào emoji/hashtag/từ mượn — vẫn đúng tinh thần "không clean quá tay", chỉ chuẩn hoá CHÍNH TẢ tương đương, không đổi nghĩa/xoá tín hiệu).
3. **Ưu tiên "không chắc" hơn "chắc sai"** — `primary_language` cho phép `None`/unknown khi confidence thấp, không ép argmax. Ranh giới code-switching vs borrowing (từ mượn đã thành vocabulary, VD "deploy"/"model"/"production" trong cộng đồng tech Việt) không rõ ràng — kể cả human annotator cũng không thống nhất — nên dùng **continuous score**, không dùng boolean.

```python
@dataclass(frozen=True)
class LanguageInfo:
    primary_language: str | None   # None nếu confidence thấp — không ép argmax
    detected_languages: list[str]
    confidence: float
    language_mix_score: float      # Code-Mixing Index, thang 0-100 (Layer 9, xem dưới)
```

Dùng `lingua-py` (không phải `langdetect`) — hỗ trợ confidence score native, robust hơn trên short text (gap `langdetect` gặp theo paper).

**Layer 9 (2026-09-03) — Code-Mixing Index (CMI) thay công thức span-based cũ**: `language_mix_score` trước đây tính bằng `detect_multiple_languages_of()` (`1 - độ dài span ngôn ngữ ưu thế / tổng độ dài`) — hàm này CHÍNH lingua-py gắn nhãn "experimental", kém tin cậy trên đoạn ngắn (social media post điển hình). Thay bằng **Code-Mixing Index**, định nghĩa học thuật gốc (Gambäck & Das, "On Measuring the Complexity of Code-Mixing", 2014):

```
CMI = 100 * (1 - max(w_i) / (n - u))   nếu n > u
CMI = 0                                 nếu n = u
```

`n` = tổng số token, `u` = số token "language-independent" (LID không gán được ngôn ngữ — "unknown"), `w_i` = số token ngôn ngữ i, `max(w_i)` = số token ngôn ngữ chiếm ưu thế trong phần còn lại. **Thang 0-100** (KHÁC thang 0.0-1.0 của công thức cũ) — cố tình giữ đúng thang chuẩn để so sánh trực tiếp với benchmark VietMix (CMI≈21.7 trên data Threads VI-EN thật, theo paper VietMix — ghi chép nghiên cứu riêng) — "kênh này CMI=X so với 21.7 của VietMix" là 1 con số citable thật cho report.

**LID cấp từ — hybrid** (`src/nlp/language.py` `_token_language()`): (1) dict tra cứu trực tiếp cho từ mượn chuyên ngành đã biết trước (`_BORROWED_TERMS` — "alternance", "CDI", "CV", "entretien", "stage", "titre de séjour"...) — đáng tin hơn LID thống kê trên 1 từ đơn lẻ rất ngắn; (2) `lingua-py.detect_language_of()` chạy PER-TOKEN làm fallback (API ổn định, KHÁC `detect_multiple_languages_of` đã bỏ); (3) fallback cuối `"unknown"` — nguyên tắc 3 ở trên áp dụng luôn ở cấp từ, không chỉ cấp câu.

**Lưu ý chưa hoàn thành**: `MIN_CONFIDENCE_FOR_PRIMARY = 0.5` VẪN LÀ hypothesis chưa calibrate bằng data thật — Layer 9 chỉ rà soát lại giá trị này, chưa có bước calibrate thực nghiệm (cần review tay 1 mẫu post thật + nhãn confidence kỳ vọng, chưa làm trong đợt sửa này).

**Vì sao không dùng `underthesea` ở tầng embedding**: content trộn VI/FR/EN tự nhiên — tokenizer riêng tiếng Việt sẽ segment sai phần tiếng Pháp/Anh; sentence-transformers multilingual tự xử lý đa ngôn ngữ ở tầng embedding. Từ ADR-0022 (2026-10-08) underthesea được dùng **chỉ** ở bước từ khoá c-TF-IDF sau gom cụm (ở đó từ ghép quan trọng; phần tiếng Pháp/teencode dính vào từ bên cạnh được bóc bằng stopword ở mép).

**Vì sao 2 hệ thống phân loại song song, không phải 1**: đây là 2 bài toán khác nhau. Fixed-category (6 lớp cố định) trả lời câu hỏi nghiên cứu **"nhãn do tác giả định nghĩa có học được từ embedding không, và khớp với cấu trúc tự nhiên của dữ liệu tới đâu"** (RQ-08). Cluster khám phá phục vụ **phân tích/gap analysis/visualize** — không giới hạn số lượng/tên chủ đề, có thể phát hiện chủ đề mới chưa từng nghĩ tới — nền cho RQ-07 (lỗ hổng knowledge base theo câu hỏi follower). Cả 2 dùng chung embedding, khác nhau ở bước sau.

**Vì sao SVM-RBF làm model chính, LogisticRegression chỉ là baseline**: LogReg là mô hình tuyến tính, chỉ nên đóng vai trò benchmark để biết SVM-RBF (bắt được ranh giới phi tuyến trên embedding) có thực sự tốt hơn không — không phải chọn 1 trong 2 rồi bỏ, mà giữ cả 2 trong bảng kết quả để so sánh minh bạch.

**Vì sao trong job NLP, LLM chỉ dùng ở bước labeling cluster, không dùng để classify trực tiếp**: dùng LLM đúng việc nó giỏi nhất — tóm tắt ngôn ngữ tự nhiên sau khi đã có cấu trúc thật từ NLP pipeline (HDBSCAN), không thay thế phần NLP core bằng 1 API call.

**Ranh giới Claude LLM trong pipeline (chốt tường minh 2026-09-03)** — khảo sát thị trường (ghi chép nghiên cứu riêng, 2026-09) xác nhận kiến trúc hiện tại ĐÚNG hướng, không cần sửa code, chỉ cần công bố rõ: trong pipeline kênh (job NLP) Claude **CHỈ** dùng ở duy nhất 1 điểm — `label_cluster_with_claude()` (`src/nlp/topics.py`), tóm tắt 1 cluster đã tồn tại (do HDBSCAN tìm ra) thành tên + mô tả tiếng Anh. Claude **KHÔNG BAO GIỜ**: (a) classify/gán nhãn topic trực tiếp cho 1 post (việc đó là HDBSCAN; bộ phân loại có giám sát chỉ tồn tại trong RQ-08), (b) tạo embedding (việc đó là `sentence-transformers`), (c) tham gia bất kỳ bước NLP core nào khác (LID, clustering, tokenization). Ranh giới này khớp nguyên tắc chung của dự án: dùng LLM đúng việc "tóm tắt ngôn ngữ tự nhiên", không dùng LLM như black-box thay thế phương pháp luận NLP có cấu trúc — giữ tính reproducible/explainable của pipeline (HDBSCAN cho kết quả xác định lại được từ embedding, LLM không). Ngoại lệ có phạm vi: các vai LLM trung gian, tính sẵn, của demo RAG (ADR-0037) — không bao giờ là kết quả.

> Velocity/Momentum/Longevity/Freshness/Topic Affinity — xem "Metric Architecture" phía trên, không lặp lại ở đây.

### Methodology log: clustering space cho HDBSCAN (thực nghiệm 2026-09-02)

> Viết ở dạng report — nguồn để đăng lên trang "Methodology" của dashboard/web analytics sau này (output hướng ra ngoài, sẽ dịch/viết lại tiếng Anh khi lên web, xem quy tắc ngôn ngữ ở dưới). Đây là quá trình thật, kể cả phần đã sai và sửa lại — không "làm sạch" lịch sử.

**Bối cảnh môi trường**: `hdbscan`/`umap-learn`/`scikit-learn`/`sentence-transformers` không import được trên Windows của máy chạy dự án — chẩn đoán ra là **Smart App Control** (tính năng Windows 11 Home, khác WDAC/AppLocker doanh nghiệp — xác nhận qua registry `HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy\VerifiedAndReputablePolicyState=1` và việc cmdlet `Get-AppLockerPolicy` không tồn tại trên máy). Đặc điểm quan trọng: Smart App Control **không có UI cho user thường allowlist 1 file** — chỉ có thể tắt hẳn, và theo tài liệu Microsoft, tắt rồi **không bật lại được nếu không cài lại Windows**. Đánh đổi đó không tương xứng chỉ để chạy 1 thư viện Python, nên quyết định **không tắt**.

Verify thêm cho thấy hành vi này **flaky theo thời gian**, không phải "chặn cố định": `sentence-transformers`/bge-m3 chạy được thật 1 lần (2026-09-01), rồi bị chặn lại đúng lỗi cũ ngày hôm sau (2026-09-02) mà không đổi gì ở code/dependency — nghi do reputation-check bất đồng bộ của Smart App Control. Kết luận: không dựa vào Windows cho bất kỳ bước ML thật nào (embedding lẫn clustering), kể cả khi có lúc chạy được.

**Giải pháp**: chuyển toàn bộ embedding + UMAP + HDBSCAN sang chạy trong **WSL2** (đã cài sẵn trên máy, không cần `wsl --install`/reboot). Smart App Control chỉ kiểm soát PE/DLL của Windows — binary ELF trong WSL2 nằm ngoài phạm vi đó hoàn toàn, không phải "mẹo né" mà là khác boundary hệ điều hành. Kiến trúc cầu nối 3 bước, dùng lại nguyên hàm `embed_texts()`/`cluster_embeddings()` đã viết (không viết logic riêng cho WSL, tránh 2 bản lệch nhau):
1. `src/pipeline/clustering_export.py` (Windows) — xuất `(id, full_text)` ra `data/nlp_exchange/texts_export.json`
2. `src/pipeline/cluster_wsl.py` (chạy trong WSL2 Ubuntu, venv `~/threads-clustering-env`) — tách từ cho từ khoá (underthesea, ADR-0022) + embed + cluster, ghi `data/nlp_exchange/cluster_results.json`
3. `src/pipeline/clustering_import.py` (Windows) — đọc kết quả, ghi toạ độ UMAP + chạy LLM labeling vào SQLite

**Thực nghiệm — raw embedding space vs UMAP space cho input của HDBSCAN**: thiết kế gốc của `cluster_embeddings()` (`src/nlp/topics.py`) cho HDBSCAN chạy trên embedding gốc 1024 chiều (lý do ghi trong docstring cũ: "giữ đúng density thật, không bị méo bởi UMAP"). Chạy thật trên 141 post: kết quả suy biến — 1 cluster chiếm **82%** dữ liệu (116/141), không tách được chủ đề nào. Chẩn đoán: curse of dimensionality — khoảng cách Euclidean mất khả năng phân biệt trên không gian nhiều chiều với ít điểm dữ liệu. Thử lại HDBSCAN trên chính toạ độ UMAP 3D (đã tính sẵn cho visualize, không thêm bước giảm chiều trung gian nào khác — dataset nhỏ, chưa cần) cho kết quả cân đối hơn hẳn (47/73/8 + 13 noise thay vì 116/6 + 19 noise).

**Phát hiện phụ làm nhiễu thực nghiệm**: 6/141 post có `full_text` rỗng, toàn bộ đều là `media_type=REPOST_FACADE` (tác giả repost bài người khác không thêm caption — Threads lưu dạng "vỏ", không có `text` lẫn `text_attachment`). Embedding của chuỗi rỗng gần giống hệt nhau nên HDBSCAN gom 6 post này thành 1 "cluster" giả ở cả 2 phương pháp — không phải chủ đề thật. Quyết định: loại content unit có `full_text` rỗng khỏi bước export cluster (lọc theo tiêu chí "rỗng", không hardcode `media_type`, vì đúng bản chất là "không có gì để embed" — tổng quát hơn cho các trường hợp tương lai).

**Kết quả sau khi loại nhiễu (135 post sạch)** — chênh lệch giữa 2 phương pháp rõ ràng hơn nhiều, không còn mập mờ:

| | Raw embedding (1024D) | UMAP space (3D) |
|---|---|---|
| Số cluster | 2 (40/15) | 2 (50/81) |
| Noise | 80/135 (**59%**) | 4/135 (**3%**) |

Raw-embedding-space **kém ổn định hẳn** khi bỏ 6 điểm neo (noise tăng từ 13%→59%) — chứng tỏ kết quả trước đó "có vẻ ổn" phần lớn dựa vào 1 nhóm điểm suy biến, không phải cấu trúc chủ đề thật. UMAP-space **ổn định và sạch hơn** khi bỏ nhiễu (9%→3%). Kết luận methodology: **cluster trên toạ độ UMAP đã giảm chiều, không phải embedding gốc** — đảo ngược quyết định thiết kế ban đầu, dựa trên bằng chứng thực nghiệm chứ không phải lý thuyết suông. Đã xác nhận và triển khai vào `cluster_embeddings()` (2026-09-02) — không còn là DRAFT.

**Công cụ**: mọi biểu đồ so sánh dùng SVG thuần (không dùng Plotly `scatter3d`/WebGL — artifact sandbox không render WebGL, `scatter3d` cho canvas trống không báo lỗi rõ ràng; small-multiples 2D (X-Y/X-Z/Y-Z) từ cùng toạ độ 3D cho khả năng đánh giá tương đương mà không cần rotate).

### Narrative Layering Principle

> **Điều kiện đầu vào (ADR-0011, 2026-09-30):** bài có `views == 0` ở snapshot mới nhất là insight thiếu — bị loại khỏi mọi phân phối rate (tầng 2–5) qua `split_measurable()`, số bị loại luôn được báo kèm (`excluded_no_views`). Lúc quyết: 6/150 root post như vậy (02/2026, 0 ở cả 72 snapshot).

> Thêm 2026-09-03 — quy tắc **trình bày**, áp dụng cho MỌI output phân tích hướng ra ngoài (dashboard, report, README) — không phải logic code, nhưng mọi hàm mới trong `src/analysis/` (Layer 2-9) được thiết kế để cắm vừa đúng 6 tầng này, không tầng nào được nhảy cóc lên trước tầng thấp hơn nó phụ thuộc.

Một câu chuyện thống kê tử tế không nhảy thẳng từ số thô sang kết luận — nó đi qua từng tầng, mỗi tầng trả lời 1 câu hỏi cụ thể hơn tầng trước:

1. **Số thô** (`views`/`likes`/`replies`/`reposts`/`quotes`) — "chuyện gì đã xảy ra".
2. **Rate đơn giản** (`engagement_rate`/`share_rate`/`conversation_rate`) — chuẩn hoá số thô theo `views` để so sánh được giữa các post khác quy mô.
3. **Central tendency + spread** (median, IQR — xem `engagement_by_hour`/`engagement_by_weekday` Layer 2) — 1 con số đại diện cho CẢ NHÓM, kèm độ phân tán, không phải 1 con số đơn lẻ đánh lừa (VD mean bị kéo lệch bởi 1 bài đột biến).
4. **Vị trí trong phân phối kênh** (percentile — VD P50/P80 reach tương đối của tầng reach, Layer 3) — post/giờ/nhóm này đứng đâu so với lịch sử CHÍNH kênh đó, không so với benchmark ngoài không liên quan.
5. **Suy diễn thống kê** (kiểm định + effect size + CI — `compare_groups()` Layer 4) — khác biệt quan sát được có đáng tin không, hay chỉ là nhiễu do mẫu nhỏ; effect size trả lời "khác biệt lớn tới đâu", CI trả lời "khoảng tin cậy tới đâu".
6. **Diễn giải bằng lời** — câu kết luận cuối cùng, PHẢI trích dẫn ngược lại số liệu ở tầng 1-5 (không được nói suông "giờ này tốt hơn" mà không kèm median/n/p-value đứng sau nó).

**Vì sao thứ tự này bắt buộc, không được đảo**: nhảy thẳng từ tầng 1/2 lên tầng 6 (VD "8h tối là giờ đăng tốt nhất" chỉ dựa trên mean của 2 bài) là đúng lỗi phương pháp luận đã sửa ở Layer 2 — case thực nghiệm median 412 vs mean 2.254 (gấp 5.5 lần, "best hour theo mean lại là worst theo median", nguồn `Hwemo-Chung/threads-analytics`, ghi chép nghiên cứu riêng) chứng minh tầng 3 (central tendency đúng loại) có thể đảo ngược hoàn toàn kết luận nếu bỏ qua. Tương tự, tầng 5 (suy diễn thống kê) là điều kiện để tầng 6 được phép dùng ngôn ngữ khẳng định ("A cao hơn B có ý nghĩa thống kê") thay vì chỉ mô tả ("A quan sát được cao hơn B") — thiếu tầng 5, tầng 6 chỉ được phép mô tả, không được phép khẳng định nhân quả/ý nghĩa thống kê.

**Áp dụng cụ thể cho từng layer bên dưới**: Layer 2 (median/IQR = tầng 3), Layer 3 tầng reach `assign_reach_tiers` (tầng 4), Layer 4 `compare_groups()` (tầng 5, engine dùng chung cho mọi so sánh nhóm ở Layer 3/6/7), Layer 5 velocity (luôn hiện chuỗi snapshot thô — tầng 1 — trước khi hiện slope tính ra — tầng 2/3), Layer 6/7 reply analysis (tầng 1-2 thô, dùng `compare_groups()` khi cần tầng 5).

### Methodology log: hiệu chỉnh tham số HDBSCAN cho số lượng topic (thực nghiệm 2026-09-03)

> Viết ở dạng report — cùng mục đích với report methodology phía trên (nguồn cho trang "Methodology" công khai sau này). Ghi lại đầy đủ 3 cấu hình đã thử, số liệu, và lý do chọn cấu hình cuối — không chỉ công bố kết quả cuối cùng.

**Bối cảnh**: cấu hình mặc định ban đầu (`HDBSCAN_MIN_CLUSTER_SIZE=5`, `cluster_selection_method` mặc định `'eom'`, `UMAP_N_NEIGHBORS=15`, xem thực nghiệm phía trên) chỉ tách được **2 cluster** trên 135 content unit sạch — dù đã đổi không gian clustering (raw embedding → UMAP). Tác giả (chính người viết 141 bài, domain expert thật của kênh) đánh giá 2 là quá thô, ước tính kênh có khoảng **6-8 chủ đề chính, tối đa 12 nếu chia nhỏ**. Chẩn đoán: `eom` (Excess of Mass, mặc định `hdbscan`) thiên về gộp thành ít cluster lớn hơn `leaf`; `UMAP_N_NEIGHBORS=15` khá cao so với n=135, thiên về giữ cấu trúc toàn cục/thô thay vì cục bộ.

**Phương pháp**: sweep có hệ thống trên lưới `cluster_selection_method ∈ {eom, leaf}` × `min_cluster_size ∈ {3,4,5}` × `UMAP_N_NEIGHBORS ∈ {5,8,10,15}` (24 tổ hợp), chạy trong WSL2 (script tạm cluster_sweep.py, đã xoá sau khi chốt). Với mỗi tổ hợp: số cluster, % noise, và **DBCV** (`hdbscan.relative_validity_` — density-based cluster validation, không cần nhãn ground-truth, đo mức chênh lệch mật độ trong-cluster vs ngoài-cluster). Kết quả `eom` xác nhận lại đúng như cấu hình mặc định: **luôn hội tụ về 2-3 cluster** ở mọi `min_cluster_size`/`n_neighbors`, DBCV (`relative_validity_`) cao (0.26–0.75) nhưng số cluster không đổi — xác nhận `eom` không phải tham số cần chỉnh, mà `cluster_selection_method` mới là đòn bẩy chính. Toàn bộ ứng viên khả thi (≥6 cluster) đều nằm ở `leaf`.

**3 ứng viên gần nhất với kỳ vọng domain, review trực tiếp nội dung từng cluster** (không chỉ nhìn số, in mẫu bài thật từng cluster — script tạm cluster_preview.py, đã xoá sau khi chốt):

| Ứng viên | `n_neighbors` | `min_cluster_size` | Số cluster | Noise | DBCV (`relative_validity_`) |
|---|---|---|---|---|---|
| A | 10 | 5 | 7 | 33/135 (24.4%) | 0.089 |
| B | 10 | 4 | 8 | 46/135 (34.1%) | **0.205** |
| C | 15 | 3 | 12 | 47/135 (34.8%) | 0.083 |

- **A (7 cluster)**: đời sống/văn hoá Pháp-Việt chung, vui chơi cuối tuần, du học, review đồ ăn, đi chợ/giá cả, career/finance, alternance. Mạch lạc, ít noise nhất, nhưng gộp "học/lỗi tiếng Pháp" chung vào cluster đời sống chung — thiếu 1 chủ đề tác giả cho là tách biệt.
- **B (8 cluster)**: giống A nhưng tách thêm cluster "học/lỗi tiếng Pháp + văn hoá công sở Pháp" (rõ nét, khác hẳn cluster du học) và cluster "thuê nhà + đời sống thường ngày" (hơi lẫn 2 ý phụ, nhưng vẫn đọc được chủ đề chính). DBCV cao nhất trong cả 3 ứng viên — không chỉ nhiều cluster hơn A, mà mật độ trong-cluster/ngoài-cluster tách bạch rõ hơn cả.
- **C (12 cluster)**: tách quá tay — cluster "review đồ ăn" (A/B gộp 1) vỡ thành 3 mảnh chồng chéo (matcha/cà phê, so sánh Pháp-Việt, sản phẩm mỹ phẩm/retail), có 2 cluster chỉ n=3 (housing riêng, tư vấn du học riêng) — sát ngưỡng `min_cluster_size`, khó phân biệt với noise thật. DBCV **thấp nhất trong 3 ứng viên** (0.083, thấp hơn cả A) dù nhiều cluster nhất — bằng chứng định lượng cho thấy các cluster thêm vào không có mật độ/ranh giới rõ, nhiều khả năng là mảnh vỡ của cluster lớn hơn bị ép tách bởi `min_cluster_size` quá nhỏ so với n=135, không phải chủ đề thật riêng biệt.

**Kết luận methodology** (2026-09-03 — đã thay bằng n_neighbors 8 ngày 2026-10-01, xem mục ngay dưới): **B** là lựa chọn cân bằng nhất theo cả 2 tiêu chí — định lượng (DBCV cao nhất, tốt hơn cả A) và định tính (nội dung từng cluster đọc mạch lạc, khớp với 8 chủ đề tác giả tự ước tính là "6-8 chủ đề chính"). C tuy đúng số lượng tối đa tác giả kỳ vọng (12) nhưng bằng chứng (DBCV thấp nhất + nội dung cluster chồng chéo/vỡ vụn) cho thấy đây là over-fitting tham số trên tập dữ liệu nhỏ (n=135), không phải cấu trúc chủ đề thật — minh hoạ đúng nguyên tắc "domain expectation là giả thuyết cần đối chiếu bằng chứng, không phải câu trả lời đúng sẵn". **Chốt**: `HDBSCAN_MIN_CLUSTER_SIZE=4`, `cluster_selection_method="leaf"`, `UMAP_N_NEIGHBORS=10`.

### Methodology log: gom cụm lại trên `full_text` sạch (ADR-0004, thực nghiệm 2026-10-01)

Sau khi bỏ câu trả lời follower khỏi `full_text`, chạy lại đúng tham số đã calibrate (ứng viên B: UMAP 3D, n_neighbors 10, HDBSCAN leaf, min_cluster_size 4), embedding bge-m3 trên 144 content unit (6 bài rỗng `REPOST_FACADE` vẫn loại):

| Lần chạy | Văn bản | Tham số (nn / mcs) | Cụm | Nhiễu | `relative_validity_` | `validity_index` |
|---|---|---|---|---|---|---|
| 2026-09-03 (calibrate) | `full_text` lẫn câu trả lời follower | 10 / 4 | 8 | 34,1% | 0,205 | không đo |
| 2026-09-30 (job hằng ngày) | như trên | 10 / 4 | 9 | 23% | không lưu | không lưu |
| 2026-10-01, tham số cũ | `full_text` sạch | 10 / 4 | 10 | 50,0% | 0,059 | 0,269 |
| **2026-10-01, chốt** | `full_text` sạch | **8 / 4** | **9** | **36,1%** | 0,008 | **0,317** |

- Tham số cũ trên văn bản sạch cho nhiễu 50% → sweep lại 24 tổ hợp (eom/leaf × min_cluster_size 3/4/5 × n_neighbors 5/8/10/15) × 3 seed. `eom` ra 2–8 cụm và nhảy giữa seed (VD 2/7/2) → loại. Leaf: mcs 5 / nn 8 cho chỉ số cao nhất (`relative_validity_` median 0,291, `validity_index` 0,398, 7–8 cụm, nhiễu 32%) nhưng có 1 cụm tạp 31 bài; **Thy chọn mcs 4 / nn 8** — 8–9 cụm ổn định qua seed, nhiễu ~36%, nội dung rõ nghĩa nhất (đánh đổi: `relative_validity_` thấp).
- `relative_validity_` (xấp xỉ trên cây khung nhỏ nhất) dao động mạnh giữa các lần chạy cùng tham số (0,008–0,069) → chỉ báo cáo, không dùng làm ngưỡng; `validity_index` ổn định hơn. 2 thước đo khác thang — không so chéo, luôn ghi tên hàm.
- So với cụm trước ADR-0004 (bản sao lưu DB), tách bằng 1 lần chạy chỉ đổi 1 yếu tố (cùng embedding, seed 42): **chỉ đổi dữ liệu** ARI 0,13 (chỉ bài có cụm: 0,73; 49 bài cụm → nhiễu); **chỉ đổi tham số** ARI 0,38 (0,91; 29 bài nhiễu → cụm); **gộp** ARI 0,22 (0,78). Làm sạch dữ liệu đổi cấu trúc thật; đổi tham số chủ yếu kéo bài nhiễu về cụm. ARI chỉ-trên-bài-có-cụm có điều kiện chọn mẫu (phần lõi sống sót) nên thiên cao. n = 144, 1 seed — biến thiên giữa seed thuộc RQ-01.
- Từ khoá cụm: **c-TF-IDF** (`src/nlp/topic_profile.py`) trên từ (underthesea `word_tokenize`, khoá 9.5.0, tách trong WSL2 ở bước cluster vì nó kéo torch/transformers) + bigram 2 từ đơn liền nhau, bỏ stopword có nhãn (`src/nlp/stopwords.py`: từ chức năng đơn và ghép, đại từ, teencode, từ chức năng tiếng Pháp/Anh; chỉ teencode + từ chức năng Pháp/Anh được bóc ở mép từ ghép, theo hướng: tiểu từ cuối câu chỉ ở mép phải, nhóm còn lại ở cả 2 mép, trừ từ ghép được bảo vệ như "tây_ban_nha") — chỉ ở bước từ khoá, sau gom cụm (ADR-0022); chỉ term có mặt ở ≥ 2 bài của cụm; nhiễu là lớp nền của IDF (như BERTopic tính cả lớp -1); loại term có mặt ở ≥ 80% số cụm (đo trên 9 cụm chốt: từ chức năng "những", "tại", "nha" ở 8–9/9 cụm, từ nội dung "ăn", "học" ≤ 6/9). Kết quả (lần gom cụm 2026-10-07, sau ADR-0022): "học phí, eu, miễn giảm, áp dụng" · "alternance, cty, phỏng vấn, chia sẻ" · "brocante, đồ cũ"; trước đó 12/72 từ khoá là từ chức năng/đại từ/teencode ("tui", "ko", "một").
- Bài đại diện = 3 bài gần tâm cụm nhất (cosine trên embedding đã lưu) — lưu để hiển thị; Claude đặt tên dựa trên tối đa 15 bài xếp theo độ gần tâm. `post_topic_labels.confidence` = cosine tới tâm cụm.
- **Danh tính cụm bền (ADR-0018)**: HDBSCAN đánh số cụm lại mỗi lần → ghép cụm mới với topic đang lưu (`src/nlp/topic_identity.py`): (1) theo thành viên, "đa số hai chiều" (> 1/2 cả hai phía, không tham số chỉnh tay); phép thử giữ **bỏ bài rơi vào nhiễu** khỏi mẫu số phía topic cũ (nhiễu = không thuộc cụm nào lần này, không phải đổi chủ đề), phép thử nhập tính cả nhiễu; **lõi giữ tên** khi tách (cụm nhận > 1/2 topic cũ); (2) theo ngữ nghĩa cho cụm mới/tách (không cho cụm nhập): giữ id topic cũ có tâm gần hơn mốc của lần đó — cosine lớn nhất giữa 2 topic khác nhau của lần trước (suy từ data mỗi lần, không phải ngưỡng toàn cục). Tên chỉ đặt lại khi cụm trôi khỏi **bản neo** lúc đặt tên (cùng phép thử) hoặc đổi model/phiên bản prompt. Bằng chứng (`scripts/topic_identity_eval.py`, 10 seed cùng data, 90 cặp, 828 cụm, CI95 bootstrap hai chiều theo seed): quy tắc cũ đổi tên 30,6% [21,0; 40,3] cụm khi data không đổi, quy tắc chốt 15,2% [10,7; 19,9]; đổi lại giữ id cho topic đã bị xoá hẳn 4/698 (0,6%). Ở các biến thể chỉ dùng thành viên, 85–89% cụm bị đổi tên có tâm gần topic cũ hơn mốc của chính cặp đó — HDBSCAN xáo thành viên mạnh hơn nội dung đổi. Gọi lại prompt trên cùng 9 cụm → 4/9 tên đổi: đặt tên mỗi lần chạy làm tên trôi. Danh tính bền là khoá nối các lần chạy cho RQ-06. Tài liệu + bảng đầy đủ: ADR-0018.

### Storage

- `data/raw/` — archive JSON vĩnh viễn (KHÁC `data/cache/` hiện có, TTL 6h) — cho phép rerun pipeline từ đầu khi model NLP tốt hơn, không cần crawl lại
- SQLite: `posts`, `content_units`, `insights_snapshots` (time-series), `account_daily_views`, `topics` (id `topic_N` bền, label_en, description_en, method — chỉ "cluster", centroid_embedding_json, keywords_json, representative_ids_json, labeled_at, label_model, label_prompt_version, label_anchor_json = bản neo thành viên lúc đặt tên — ADR-0018), `topic_label_history` (mỗi lần đặt tên 1 dòng: lý do, topic nguồn), `post_topic_labels` (post_id, topic_id, method, confidence = cosine tới tâm cụm), `embeddings` (vector theo `content_hash`), `cluster_runs` (DBCV, nhiễu, ARI, sự kiện topic mỗi lần gom cụm) — ADR-0004; `topic_comparison_runs` + `topic_comparisons` (so sánh topic vs phần còn lại của kênh mỗi lần gom cụm: mô tả + δ, CI, p, p Holm — ADR-0023); `data_migrations` (name, applied_at — dấu migration dữ liệu chạy một lần, VD dời nhãn ngày chuỗi views — ADR-0034)
- **Đã có (ADR-0004)**: embedding lưu trong SQLite (bảng `embeddings`, kèm `content_hash` để chỉ embed lại khi nội dung đổi). **Kế hoạch (Phase E)**: knowledge base cũng trong cùng file SQLite (`kb_documents`, `kb_chunks`, FTS5 cho BM25). Không dùng vector store riêng ngoài SQLite — lý do sẽ ghi tại ADR-0006 khi triển khai.

### Knowledge base + RAG (Retrieval-Augmented Generation)

Đích đến của dự án (ADR-0001): một **knowledge base** (cơ sở tri thức) tra cứu được, cập nhật liên tục, gồm bài đăng của kênh và câu trả lời của tác giả cho câu hỏi follower. Thiết kế đầy đủ tại `docs/roadmap.md` Phase E:
1. **Retrieval**: hybrid BM25 + dense → RRF → cross-encoder rerank → top-k, kèm nguồn (permalink)
2. **Eval** (chưa chạy; luật chốt trước ở ADR-0044): câu hỏi follower thật + câu tự soạn, tách dev / test; chỉ số chính nDCG@10 (nhãn 0–2 theo content unit hoặc cặp hỏi–đáp), cổng recall@10, bootstrap CI theo cặp so với BM25; đo riêng câu bỏ dấu và câu không có đáp án
3. **Generation** (chatbot) — CHỈ sau khi KB đạt cổng chất lượng (roadmap Phase F), không làm trước

**Demo trước KB (ADR-0037):** trang `/rag-pipeline` minh hoạ cơ chế truy xuất trên 19 content unit đóng băng (đóng băng
20, 1 bài bị tác giả xoá trên Threads sau mốc — ADR-0040), không phải KB: phần cần model tính sẵn cho 10 câu hỏi cố định (embedding OpenAI `text-embedding-3-small` — chỉ trong demo,
gom cụm vẫn bge-m3; cross-encoder `BAAI/bge-reranker-v2-m3`; các vai LLM trung gian bằng Claude Haiku 5.5, LLM rerank
chấm từng đoạn độc lập), trình duyệt chạy BM25 / trộn / MMR; output là đoạn nguồn xếp hạng, không câu trả lời LLM.
BM25 của demo (ADR-0038): công thức Lucene, `IDF = log(1 + (N − n + 0,5) / (n + 0,5))`, k1 = 1,2 và b = 0,75 có nhãn nguồn;
token theo âm tiết, không stopword, câu có dấu so khớp có dấu, câu không dấu so khớp bản bỏ dấu; hoà điểm xếp theo mã
chunk (luật này dùng chung cho dense, gộp câu con, trộn, cross-encoder; Haiku và MMR giữ thứ tự bước trước — ADR-0041,
mục "Luật xếp hạng cho mọi bước" bên dưới). Đáp án đúng theo mã bài, câu 5 và 8 thêm vị trí ký tự, bước dựng bằng Python tính sẵn chunk nào trúng.
Chi tiết token (ADR-0039 D4, `src/dashboard/src/lib/ragDemo/bm25.ts:50#tokenize`): bỏ ký tự đi kèm emoji; token mở đầu bằng
chữ hoặc số; số thập phân chỉ áp cho token toàn số (`2,5kg` thành `2,5` + `kg`, `15km` giữ một token, `12.5.2026` là một
token); dấu thanh trên nguyên âm sau ở cụm oa, oe, uy gộp về nguyên âm đầu (`tuỳ` = `tùy`), chỉ ở cuối token và không sau
`q`. `œ`, `æ` không đổi: 0 lần trong 20 bài lúc đóng băng.
Chia đoạn (ADR-0039): 7 cách (không chia, theo từng post, cố định 300 / 500 / 800 ký tự, recursive 500, semantic), chunk lấy
từ `full_text`, câu ngữ cảnh là công tắc, rerank chấm trên chữ gốc của chunk.
Tập bài đóng băng bằng danh sách mã + độ dài + hash (`src/rag_demo/corpus.py:31#FROZEN_UNITS`), không bằng "20 bài mới nhất": bài mới
không đẩy bài cũ ra; bài biến mất khỏi DB, đổi chữ hoặc có thêm post viết tiếp thì `src/rag_demo/corpus.py:165#load_units` dừng.
Bài gốc xoá trên Threads vẫn nằm trong DB (ingest không xoá hàng nào) nên chốt này không bắt được: lệnh `live-check` của
bước dựng (`src/rag_demo/corpus.py:201#live_mismatches`) so với danh sách post + reply đang sống, đọc thẳng API không qua
cache, và chạy trước mỗi lần publish; bài mất hoặc đổi chữ thì dừng, Thy quyết (ADR-0040 D3). Ca thật 2026-11-08: bài
đáp án câu 4 bị xoá → Thy bỏ, còn 19 bài (ADR-0040 D1). Tách câu
(`src/rag_demo/chunking.py:113#split_sentences`): mảnh chỉ có emoji hoặc ký hiệu gắn vào câu trước, nên mọi ký tự đều nằm trong
chunk; số thứ tự danh sách ("2.") gắn vào câu sau, không thành câu riêng; ranh giới post không phải điểm ngắt câu cứng
(rất ít câu chứa chữ của 2 post, số đo ghi trong docstring module); cỡ cố định không tính dấu cách nằm đúng ở mép cửa sổ, có thể mất 1 từ cuối đoạn mà
đoạn sau thường có lại nhờ chồng lấn (`src/rag_demo/chunking.py:147#_fixed_spans`; cả 3 điểm Thy chốt 2026-11-07). Ngưỡng
semantic tính chung trên mọi cặp câu liền kề của cả tập, không riêng từng bài (Thy chốt 2026-11-06). CI không có DB thật:
test chạy `src/rag_demo/questions.py:125#check_gold` trên bài giả có đúng độ dài đóng băng, nên vẫn kiểm được mã đáp án và 2
vị trí; lệnh `check` của bước dựng kiểm lại trên bài thật (độ dài lưu sẵn, vị trí đáp án, mỗi bài đáp án có chunk trúng ở
cả 7 cách chia, file cặp cross-encoder đúng là file code hiện tại ghi).

### Methodology log: tính sẵn của demo RAG (chặng 3, thực nghiệm 2026-11-07 → 08)

Thy yêu cầu (2026-11-07, 2026-11-08): mỗi lựa chọn kỹ thuật được lưu kèm đủ lý luận, và trang `/rag-pipeline` giải thích
được cho người đọc. Số đo dưới đây là của lần dựng 2026-11-07 → 08, trên 20 bài lúc đó (trước ADR-0040); số của tập 19
bài ở mục cuối.

- **Chunk semantic** (`src/rag_demo/chunking.py`): câu → vector OpenAI → cosine giữa 2 câu liền kề → ngưỡng = phân vị 25
  của mọi cặp câu liền kề trong cả tập (0,309 trên 330 cặp) → cắt ở cặp dưới ngưỡng, tối đa 800 ký tự. Ra 111 chunk; 19
  chunk dưới 40 ký tự, đều là 1 câu ngắn: 12 ở giữa bài có cosine dưới ngưỡng với cả câu trước lẫn câu sau, 7 ở đầu
  (2) hoặc cuối bài (5) chỉ có một câu liền kề và cosine với câu đó dưới ngưỡng. Thy giữ nguyên (S1 A, 2026-11-07),
  không thêm luật gộp, vì đây là điểm yếu thật của cách chia này; trang nói rõ vì sao có chunk 1 câu và câu ngữ cảnh giúp
  được gì.
- **Vai Haiku** (`src/rag_demo/llm_jobs.py`, Thy chốt 2026-11-07): rerank thang 0–3 có định nghĩa từng mức, giữ khi
  điểm ≥ 2 (C1 A); suy nghĩ thích ứng mức `low` (C2 A); gửi qua Message Batches, rẻ hơn 50 % (C3 A); chỉ chấm trên câu hỏi
  gốc, không trên câu đã biến đổi (C4 A), để số cặp không nhân 7. Câu trích phải là chuỗi con nguyên văn của chunk, sai
  thì bỏ câu trích (giữ điểm). Haiku 5.5 không đổi được `temperature`, nên kết quả được lưu và không tự chạy lại; mỗi
  việc có phiên bản prompt riêng, test ghim dấu vân tay (sha256 của tham số request thật — model, trần token, effort,
  schema, system, chữ prompt — dựng từ một đầu vào giả cố định) theo từng phiên bản, nên sửa prompt hay cách dựng request
  mà quên tăng phiên bản thì test đỏ, và nhãn phiên bản của kết quả là của lúc gửi lô. Mỗi dòng kết quả mang mã lô và dấu
  vân tay của lúc gửi, nhưng chỉ từ các lô sau 2026-11-08: 5.182 dòng của 3 lô (transform 10, context 472 gồm 20 bản dịch,
  rerank 4.700) ngày 2026-11-07 → 08
  được thu trước khi có hai trường này (không điền bù — điền dấu vân tay hiện tại sẽ là một khẳng định không kiểm được), nên
  bước đóng file demo phải chấp nhận dòng thiếu chúng. Từ nay mỗi dòng còn lưu output thô (`raw`) trước mọi bước chuẩn
  hoá, để đổi luật hậu kiểm (mức giữ, cách so nguyên văn) vẫn áp lại được; 5.182 dòng cũ chỉ có bản đã chuẩn hoá, nên 228
  câu trích đã bỏ (kể cả ca `not_verbatim` duy nhất) không xem lại được trừ khi tải lại kết quả lô — Batch API giữ kết
  quả 29 ngày sau khi tạo (skill claude-api, `batches.md`), tức tới khoảng 2026-12-06 cho 3 lô này. Kết quả rerank
  (4.700 cặp, 0 lỗi): 257 cặp giữ; 228 câu trích bị bỏ, trong đó 227 vì model vẫn trả câu trích khi điểm 0–1 (đúng luật)
  và chỉ 1 vì không nguyên văn ở điểm ≥ 2 (`quote_drop_reason` tách hai lý do; chỉ con số sau đo được lỗi bịa chữ). Chi
  phí thật theo bảng giá (giảm 50 % của lô cộng dồn với giá cache ×1,25 ghi / ×0,1 đọc): $0,273 cho 3 việc Haiku,
  $0,002 cho embedding.
- **Chunk trùng cả bài thì chỉ dịch, không có câu ngữ cảnh** (`src/rag_demo/llm_jobs.py`, `context_requests`): không chỉ
  cách "không chia" (19 chunk) mà mọi chunk có chữ bằng cả bài ở các cách khác (bài ngắn hơn cỡ cửa sổ): lần dựng này 15
  chunk (theo post 2, cố định 300 2, cố định 500 3, cố định 800 3, recursive 500 3, semantic 2). Cùng lý do ADR-0039 D2:
  câu ngữ cảnh "đặt chunk vào bài" vô nghĩa khi chunk đã là cả bài. Trang hiển thị các chunk này là "the chunk is the
  whole post", không để trống.
- **Câu 1 gõ không dấu**: mọi biến đổi câu hỏi của Haiku đọc sai câu này. Thy giữ nguyên (Q1 A, 2026-11-07): không chạy
  lại, không sửa prompt riêng cho câu này (chọn kết quả đẹp hoặc dạy theo đề), trang trình bày đây là kiểu lỗi thật của
  bước viết lại câu hỏi bằng LLM.
- **Cross-encoder** (`src/rag_demo/cross_encoder.py`, chạy trong WSL2 bằng `src/rag_demo/cross_encoder_wsl.py`):
  `BAAI/bge-reranker-v2-m3` khoá commit Hugging Face, chấm mọi cặp câu hỏi gốc × chữ chunk (4.700 cặp trên 20 bài trước ADR-0040; nay 4.280 trên 19 bài), chữ gốc không
  kèm câu ngữ cảnh (ADR-0039 D2). Lưu logit thô; sigmoid chỉ để hiển thị, thứ hạng không đổi. fp32, không fp16 (model card
  nói fp16 giảm nhẹ chất lượng; fp32 vẫn chỉ mất 141 giây trên RTX 4070 ở lần chấm 20 bài). Các số kiểm lặp dưới đây đo ở lần chấm trên 20 bài, trước ADR-0040. Kiểm lặp lại trên mẫu 150 cặp, chấm lại từng
  cặp một (không đệm chung lô): 100 cặp lấy cách đều trên danh sách (10 cặp mỗi câu hỏi) cộng cả 50 cặp dài hơn 512 token
  (nơi phần đệm trong lô khác nhiều nhất). Trên mẫu này, độ lệch lớn nhất so với chấm theo lô là δ = 2,7 × 10⁻⁵ logit
  (riêng 50 cặp dài: 9,5 × 10⁻⁶); δ là max trên mẫu, không phải trên mọi cặp. Hai hạng liền kề chỉ có thể đổi chỗ khi
  khoảng cách < 2δ (mỗi bên lệch một phía). Ở 20 hạng đầu mỗi câu hỏi, khoảng cách nhỏ nhất là 2,0 × 10⁻⁴ (gấp 3,8 lần
  2δ), nên trên mẫu này thứ tự phần đầu bảng không phụ thuộc cách gom lô; trên cả 470 hạng (20 bài, trước ADR-0040), 596 / 4.690 khoảng cách nhỏ
  hơn 2δ và có 4 cặp hoà điểm tuyệt đối (số đo trên 20 bài, xếp toàn cục mỗi câu hỏi; trên 19 bài: 3 cặp khi gộp mọi
  đoạn của câu hỏi, 0 trong từng cách chia — trang xếp trong từng cách chia; đo 2026-11-10), nên ở phần đuôi thứ tự có thể đổi. Luật phá hoà: ADR-0041 (như BM25 — làm tròn 6 chữ số, mã
  chunk gốc, đáp án hoà hiện khoảng hạng).
- **Độ dài tối đa của cross-encoder = 1024 token** (Thy chốt 2026-11-08, phương án A). Đo trên 4.700 cặp: dài nhất 790
  token, trung vị 120; 50 cặp vượt 512, đều thuộc 5 chunk của cách "không chia", 4 trong 5 là bài đáp án (câu 2, 4, 7, 8).
  Mức 512 (mặc định FlagEmbedding) cắt đuôi đúng các bài đó, kể cả có thể mất đáp án câu 8 (ký tự 1141–1363 của bài dài
  2625 ký tự): cách "không chia" sẽ thua vì bị cắt, không vì cách chia, làm lệch phép so sánh mà trang muốn cho thấy. Mức
  1024 không cắt cặp nào; model có 8194 vị trí, và ví dụ chấm điểm chính thức của FlagEmbedding cho model này dùng 1024.
  Giới hạn: tài liệu không nói model được fine-tune trên cặp dài bao nhiêu, nên điểm của 5 chunk dài có thể kém tin cậy
  hơn. Bước WSL2 dừng nếu có cặp vượt mức, không bao giờ cắt ngầm; bước đọc trên Windows từ chối file điểm không ghi độ dài
  cặp dài nhất.
- **Tập 19 bài (ADR-0040, đo 2026-11-08).** Bỏ bài đã xoá không đổi chữ chunk nào của 19 bài còn lại ở cả 7 cách chia
  (ngưỡng semantic tính chung trên cả tập nhưng không chỗ ngắt nào đổi bên), nên không gọi lại OpenAI hay Haiku: kết quả
  đã trả tiền dùng lại nguyên, dòng của bài đã xoá vẫn nằm trong file kết quả nhưng không vào file demo. Số chunk: không
  chia 19, theo post 63, cố định 300 / 500 / 800 là 102 / 64 / 43, recursive 500 65, semantic 102; 428 chữ chunk khác
  nhau → 4.280 cặp cross-encoder, dài nhất vẫn 790 token, 40 cặp vượt 512 (4 chunk của cách không chia). Chấm lại trong
  WSL2 (126 giây): 4.280 / 4.280 cặp còn giữ ra cùng điểm với lần chấm 20 bài, lệch lớn nhất 6,8 × 10⁻⁵ logit, cùng cỡ
  với độ lệch khi tự chấm lặp lại (lần này 9,5 × 10⁻⁶ trên mẫu 139 cặp gồm cả 40 cặp dài). `check` và `live-check` ra
  0 lỗi.
- **Đáp án chốt trước giữ nguyên** (ADR-0040 D4). Haiku chấm 2 / 3 điểm cho 43 chữ chunk không thuộc đáp án (câu 1: 7,
  câu 2: 7, câu 4: 4, câu 7: 16, câu 8: 9), không chữ chunk ngoài đáp án nào được 3, câu 10 (không có đáp án) 0. Có đoạn
  trả lời một phần thật (VD câu 7: thực đơn đồ Việt nấu tại nhà) và đoạn nhầm rõ (VD câu 1: một đoạn của bài đổi ngành).
  Thêm chúng vào đáp án sau khi thấy kết quả là chọn hậu nghiệm, và lấy điểm Haiku làm đáp án để chấm chính Haiku là đo
  vòng tròn; trang công bố con số kèm ví dụ cả hai loại. Hệ quả: 43 đoạn này vẫn tính là trượt.
- **Bản dịch máy** (ADR-0040 D5). 27 dòng `chunk_en` / `context_en` có một cụm ≥ 3 từ mang chữ cái chỉ tiếng Việt mới có;
  22 dòng là tên món, nhãn hàng (giữ tiếng Việt là đúng), 5 dòng sót thật, cả 5 ở đầu một chunk bắt đầu giữa câu (chunk
  cố định cắt ngang câu). Giữ nguyên, trang ghi chú; không dịch lại để khỏi tăng phiên bản prompt cho 5 dòng.
- **File demo** (`src/rag_demo/demo_file.py`, lệnh `assemble`; Thy chọn 2026-11-08). Không gọi mạng: chạy lại mọi phép
  kiểm của `check` và `ce-check`, dựng lại danh sách request từ code hiện tại rồi chỉ nhận đúng các mã đó. Dòng thành
  công của phiên bản prompt khác bản hiện tại là dòng đã bị thay (lô mới ghi thêm dòng cùng mã), bỏ qua — cùng định
  nghĩa "còn hiệu lực" với bước gửi lô (`is_current`). Thiếu một mã, một mã có 2 kết quả thành công cùng phiên bản, sai
  model, output sai dạng (kiểm lại ngay lúc dùng, cả các bất biến như "điểm dưới 2 không mang câu trích", vì file trên
  đĩa có thể đã bị sửa tay), câu trích không nguyên văn trong đoạn (ADR-0037 D8) → dừng, không ghi file; mọi phép đếm in
  ra cũng chạy trước khi ghi. Dòng thiếu dấu vân tay vẫn nhận, có thì phải khớp (lần ghép 2026-11-08: 0 / 4.718 dòng có
  dấu vân tay, nên phép đối chiếu này chưa được dùng trên dữ liệu thật). Mã request Haiku chỉ ghi số câu, không băm chữ
  câu hỏi, nên `check` và `assemble` so hash chữ 10 câu hỏi với hash lúc gửi lô (`PAID_QUESTION_TEXTS_SHA256`); sửa chữ
  một câu thì phải tăng phiên bản prompt và gửi lại lô. Đơn vị lưu là "đoạn" = cặp (bài, chữ chunk) khác nhau: 458 chunk
  của 7 cách chia là 428 đoạn, mỗi điểm lưu một lần. **Mọi điểm làm tròn 6 chữ số thập phân** (Thy chọn A1; từ định dạng 2 nửa ô làm tròn ra xa số 0 đúng như `toFixed`
  của trang, ADR-0041 Luật chung 5): cùng mức
  với hằng hoà của BM25 (ADR-0038 D4), để luật hoà của dense / cross-encoder / trộn (ADR-0041 Luật chung 2) dùng
  chung một hằng với BM25; 4 chữ số nhẹ hơn nhưng sinh thêm hoà, và cỡ file không phải ràng buộc. Làm tròn chia trục số
  thành ô rộng 10⁻⁶: hai điểm cùng ô thành bằng nhau, hai điểm khác ô vẫn khác nhau dù lệch rất ít. Đo trên file
  (`provenance.rounding_ties`): ở dense 7 cặp đoạn cùng câu hỏi thành hoà chỉ vì làm tròn, nhưng không cặp nào nằm trong
  cùng một cách chia (trang xếp hạng trong từng cách chia), nên làm tròn không đổi thứ hạng nào (dense và cross-encoder
  của câu hỏi gốc, trong từng cách chia; phần còn chờ đo sau, ở định dạng 3 — mục "Định dạng 3" bên dưới); cross-encoder 0 — con số dùng trong ADR-0041 (luật hoà: mục "Luật xếp hạng cho mọi bước" bên dưới). **Vị trí ký tự ghi theo đơn
  vị UTF-16** (cách chuỗi JavaScript đếm), đổi từ điểm mã của Python: 263 / 458 chunk bắt đầu sau ít
  nhất một emoji ngoài BMP, không đổi thì vị trí của chúng lệch trên trang; kiểm bằng node: cắt `full_text` theo vị trí
  ghi trong file ra đúng chữ 458 / 458 chunk, ghép post ra đúng 19 / 19 bài. Lần ghép 2026-11-08: 1.369.248 byte (34 %
  ngân sách 4.000.000, ADR-0037 D3); lần ghép định dạng 2 ngày 2026-11-10: 1.370.744 byte (34 %), so với định dạng 1
  đúng 1 ô đổi giá trị (cross-encoder câu 9, đoạn 403: −11,039062 → −11,039063), `rounding_ties` không đổi. Lần ghép
  2026-11-08 dùng 4.718 kết quả Haiku (10 biến đổi + 428 câu ngữ cảnh / bản dịch + 4.280
  rerank), bỏ qua 464 dòng không thuộc tập hiện tại (0 thất bại, 0 khác phiên bản prompt hiện tại) = 420 rerank + 44 câu
  ngữ cảnh / bản dịch của bài đã xoá; điểm Haiku 0 / 1 / 2 / 3 trên 19 bài = 3.647 / 403 / 185 / 45; đếm lại từ file: 43
  đoạn giữ mà không trúng đáp án, khớp mục trên. Định dạng 2 chưa có (mục 2 của 3e, làm ở định dạng 3 — mục dưới): điểm dense của câu hỏi biến đổi và của chunk
  kèm câu ngữ cảnh; file ghi rõ ở `provenance.pending` (định dạng 2 bỏ mục cosine kèm câu ngữ cảnh: lọc gần trùng và
  MMR dùng cosine của chữ gốc, ADR-0041 Luật chung 8). **Định dạng 2** (ADR-0041, `src/rag_demo/unit_metadata.py`):
  mỗi bài thêm `month` ("YYYY-MM", giờ Paris của post mở đầu, ADR-0034) và `topic` `{id, label_en}` của lần gom cụm
  mới nhất lúc ghép; bài không có nhãn (nhiễu hoặc ngoài lần gom cụm đó) ghi `{id: null, label_en: "Unclustered"}`
  (Thy chọn 2026-11-10). Nhãn và mã lần gom cụm đọc trong một giao dịch, vì job gom cụm ghi cả hai trong một commit;
  `provenance.topics` ghi mã + giờ lần gom cụm; `publish` từ chối file định dạng 1 và bài thiếu 2 trường. Lần ghép
  2026-11-10: lần gom cụm 37, 10 / 19 bài có topic, 9 Unclustered; tháng 2026-10: 17 bài, 2026-11: 2. `provenance.inputs` ghi hash file cặp + file điểm cross-encoder,
  hash file kết quả Haiku (băm đúng các byte đã đọc và đã kiểm), và số dòng dùng / bỏ qua theo lý do, để truy được file
  ghép từ lần chấm nào; `provenance.embedding_vectors_sha256` là hash các vector đã dùng. `--out` chỉ được nằm hẳn trong
  `data/rag_demo/` (`data/` không bị gitignore cả thư mục), là `.json` và không trùng file đầu vào nào.
- **Định dạng 3 — mục 2 của 3e** (RAG PR 3a, thẻ Thy duyệt 2026-11-27). Lệnh `embed-pending` embed chữ chỉ có sau
  Haiku: mỗi chunk kèm câu ngữ cảnh theo đúng chuỗi BM25 dùng (câu ngữ cảnh chữ gốc, xuống dòng, chunk — ADR-0041;
  một hàm `context_text`, bản TypeScript `chunkTexts`), và mọi câu hỏi biến đổi. Chạy 2026-11-27: 504 chữ khác nhau
  (409 chunk kèm câu + 95 câu con), 123.022 token, $0,0025. Mỗi câu hỏi thêm `dense_context` (câu gốc với chunk kèm
  câu; chunk là cả bài không có câu nên dùng vector chính chữ đoạn) và `transform_dense` cùng cấu trúc `transforms`
  (mỗi câu con 2 mảng: `plain`, `context`); câu gốc của expand / step-back dùng lại `dense` / `dense_context`.
  `provenance.pending` rỗng; trang đọc cả định dạng 2 (còn 2 mục chờ) lẫn 3 và quyết "in progress" theo `pending` của
  chính file. Lần ghép 2026-11-27: 2.135.219 byte (53% ngân sách); cặp hoà do làm tròn 6 chữ số (điểm thô khác nhau),
  trong từng cách chia: `dense_context` 0, `transform_dense` 17 (post 1, fixed_300 5, fixed_500 1, fixed_800 1,
  recursive_500 4, semantic 5; 83 trên mọi đoạn, mỗi câu con tính 2 mảng) — đo lại theo "Xem lại khi" 2 của ADR-0041,
  luật hoà hiện có xử lý (khoảng hạng); lần gom cụm 53, 13 / 19 bài có topic.
- **Luật xếp hạng cho mọi bước** (ADR-0041, Thy chốt 2026-11-09 / 10; bảng đầy đủ trong ADR). Thứ tự: lọc metadata (topic,
  tháng đăng, phần của thread — chunk chạm phần nào khớp phần đó, 105 / 458 chunk chạm cả post mở đầu lẫn một post viết tiếp; BM25 giữ thống kê cả kho) →
  tìm (BM25 / dense, mỗi câu con một lần; câu con gộp bằng RRF) → trộn (RRF k = 60 theo bài gốc + Elasticsearch, nhóm hoà
  nhận hạng trung bình; weighted min-max α = 0,5; DBSF mean ± 3σ, σ mẫu, không kẹp) → rerank trên top-N (N = 20; nhóm
  hoà ở mốc lấy cả nhóm; đoạn ngoài N "not reranked"; luôn chấm theo câu hỏi gốc) → lọc Haiku (bước độc lập) → lọc gần
  trùng (mặc định 0,95: trên 19 bài cosine chunk × chunk cao nhất 0,804, nên mặc định không bỏ gì) → MMR (rel = điểm
  bước chấm gần nhất min-max, λ = 0,5) → top-K (K = 10). Hoà ở điểm liên tục: làm tròn 6 chữ số, mã chunk gốc, khoảng
  hạng tính lại sau mỗi lọc; chỉ BM25 bỏ điểm 0 và có "not found" (giữ nguyên ở rerank khi đáp án vắng trong danh sách vào) — cross-encoder (logit, 24 / 77 bộ đáp án ≤ 0), dense
  và trộn xếp hạng mọi đoạn. Rerank Haiku (0–3) giữ thứ tự bước trước; MMR hoà ở một lượt → một hạng + nhãn "tied at
  this pick". Khoảng hạng của đáp án = mọi cách xếp lại trong nhóm hoà; so A/B theo cả khoảng. Mặc định khi mở trang:
  câu 1, không biến đổi câu hỏi, câu ngữ cảnh tắt, recursive 500, BM25 + dense RRF, chưa rerank, các bước lọc và MMR tắt. Biến đổi câu hỏi: mỗi lần một cách; câu con
  (multi-query, decompose) không gồm câu gốc; rewrite / HyDE thay câu gốc; expand và step-back tìm 2 lần (câu gốc + câu
  biến đổi) rồi gộp RRF (expand: 0 / 10 câu mở rộng của Haiku giữ nguyên câu gốc; nối thành một chuỗi làm câu 1 tụt
  hạng ở mọi cách chia vì chế độ dấu; đánh đổi: câu 7 kém 1–5 hạng so với chuỗi ghép; so với không biến đổi, expand làm câu 1 kém 0–3 hạng, giúp câu 6
  rõ rệt, câu 7 tốt hơn ở 5 / 7 cách chia nhưng kém 1 hạng ở recursive 500 (cách chia mặc định) — bảng đủ trong ADR-0041). A/B xét theo thứ tự:
  câu không có đáp án thì không phán quyết; một bên "in progress", hoặc một bên "hybrid rơi về BM25" còn bên kia có dense thật →
  "no clear winner"; một bên rơi về BM25 so với BM25 thật (hoặc cả hai rơi về) → so bình thường; có hạng thắng không
  hạng, cả hai không có hạng → "no clear winner"; hai bên khác cách chia → "no clear winner" (hạng đếm theo đơn vị
  khác nhau — ADR-0042); khoảng chồng nhau → "no clear winner". Mũi tên đổi hạng chỉ ở rerank và MMR,
  khoảng chồng nhau thì không vẽ. Khi file còn mục chờ (định dạng 2; định dạng 3 không còn — mục "Định dạng 3"), phần dense còn chờ có 2 trường hợp: "hybrid rơi về BM25" (chỉ chạy BM25, các bước
  sau vẫn chạy, nhãn "BM25 only") và "dense trần cần phần còn chờ" (khối dense "in progress", các bước sau bỏ qua); lọc
  gần trùng và MMR luôn dùng cosine của chữ gốc. Câu tự gõ: chỉ BM25, kèm lọc metadata, lọc gần trùng, MMR, cắt top-K,
  công tắc câu ngữ cảnh.
- **Publish + endpoint** (lệnh `publish`, `src/db/published_demo.py`; Thy chọn B1 2026-11-08, rồi 2026-11-09 đổi thứ tự:
  lên web ngay, không chờ mục 2 — phần còn chờ: "hybrid rơi về BM25" chỉ chạy BM25 (nhãn "BM25 only"), "dense trần cần phần còn chờ" ghi
  "in progress", ADR-0041 Luật chung 8). `publish` chỉ chạy ở thư mục chính, đọc
  token Blob + token Threads từ `.env` của chính checkout, chạy `live-check` trước (ADR-0040 D3), rồi kiểm file: dưới
  ngân sách cỡ, đúng định dạng, đúng mã + hash chữ các bài đóng băng hiện tại và hash chữ câu hỏi hiện tại (file dựng
  trước một thay đổi như ADR-0040 không được đè bản công khai); lỗi bất kỳ thì không tải gì. Pathname cố định
  `rag-demo/common.json` trên Blob riêng tư. API `GET /rag-demo/{name}` chỉ nhận tên trong danh sách cố định (`common`;
  tên khác → 404 trước mọi lần đọc), phát nguyên byte, không đọc DB nên không chờ bản sao DB; trên Vercel giữ file
  trong bộ nhớ instance, hỏi lại Blob theo ETag mỗi 15 phút, tải lỗi thì giữ bản cũ. Cache: `private, max-age=300` +
  ETag = sha256 nội dung (trình duyệt hỏi lại, không đổi thì 304 rỗng). **Không cho CDN giữ**: header CORS chỉ có khi
  request mang `Origin` được phép, một bản CDN giữ từ request không có `Origin` (mở thẳng link, bot) sẽ làm trang lỗi
  CORS với mọi người tới khi hết hạn (code-reviewer 2026-11-09); đổi lại mỗi lượt xem mới là một lượt Function. Bản mới
  lên trang sau tối đa ~21 phút (15 phút bộ nhớ API + 5 phút trình duyệt + ~1 phút cache đọc của Blob), khi các lần hỏi
  lại Blob thành công (lỗi tạm thì API giữ bản cũ). Gỡ gấp (VD bài vừa bị xoá, mà `live-check` chặn publish bản mới cho
  tới khi đổi bộ bài đóng băng): xoá object `rag-demo/common.json` trên Blob (API coi 404 là "đã gỡ", bỏ cả bản trong bộ
  nhớ ở lần hỏi lại kế tiếp) rồi redeploy project API để ngừng ngay; redeploy một mình thì API tải lại đúng file cũ. `publish` còn so phần provenance do code quyết định (`code_provenance`: model,
  phiên bản prompt, phần còn chờ…). Chưa bắt được: sửa code chia đoạn hay vị trí / mã bài đáp án (`questions.py`) mà quên
  `assemble` — file không ghi phiên bản của chúng (code-reviewer 2026-11-09 đề xuất `publish` dựng lại file trong bộ nhớ
  rồi so byte; để sau). Dữ liệu dựng (cặp + điểm cross-encoder, `llm/`, `demo.json`) chỉ ở `data/rag_demo/` của worktree
  `rag-visualizer`: chép về thư mục chính trước `publish` và trước khi dọn worktree.

### Phạm vi hiện tại

- 150 root post + 1.369 reply của tác giả: 353 self_continuation · 674 author_answer · 342 outbound (`posts.reply_role`, ADR-0004, số đo 2026-10-01)
- Velocity: xây hạ tầng nhưng chấp nhận chưa có data lịch sử, tích luỹ dần
- Knowledge base: chỉ truy xuất + đánh giá; phần sinh câu trả lời (chatbot) chỉ làm sau cổng Phase F
