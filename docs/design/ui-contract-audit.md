# Audit mockup theo hợp đồng UI

> Kiểm 2026-10-07 (vòng 3) trên gói Claude Design 2026-10-07, theo `docs/design/ui-contract.md` (Cập nhật tới: ADR-0020;
> gồm luật ADR-0012).
> **Người đọc:** Claude Design (sửa mockup ở vòng kế tiếp) và Claude Code (khi port). Claude Code **không sửa mockup**
> (ADR-0020). Số liệu cũ trong mockup (số bài, %, median…) không nằm trong audit này — xử lý riêng khi có file xuất
> (brief Việc 4).
> **Mức:** `cấu trúc` = phải đổi component / trạng thái / dạng dữ liệu / luồng; `chữ` = chỉ đổi câu chữ.

## 1. Cảnh báo tự động của sổ luật

Nguồn: `uv run python -m scripts.consistency.check --all` — mục "Cảnh báo mockup" (không chặn commit). Hook đầu phiên
in số cảnh báo; khi về 0, hàng này xoá. Hiện (2026-10-09, Việc 3): **9** (1 báo nhầm + 2 theo ADR-0021 + 6 theo
ADR-0023). 8 cảnh báo ADR-0012 của vòng 2 đã hết.

| File mockup | Dòng | Luật | Khớp | Xử lý |
|---|---|---|---|---|
| `src/dashboard/mockups/landing.dc.html` | 533 | `ADR0001-coming-soon` | "sắp có" | **Báo nhầm**: nội dung bài gốc tiếng Việt dùng làm dữ liệu mẫu, không phải nhãn trạng thái. Hết khi mockup lấy dữ liệu từ file xuất <!-- consistency: allow ADR0001-coming-soon --> |
| `src/dashboard/mockups/landing.dc.html` | 258, 558 | `ADR0023-old-test-engine` | tên kiểm định cũ | Theo câu Method mới ở mục "Việc 3" bên dưới |
| `src/dashboard/mockups/landing.dc.html` | 557 | `ADR0023-topic-tests-next` | node API "Per-topic comparisons are next." | Theo câu node API ở mục "Việc 3" bên dưới <!-- consistency: allow ADR0023-topic-tests-next — trích nguyên văn mockup để Claude Design sửa --> |
| `src/dashboard/mockups/landing.dc.html` | 150 | `ADR0023-topic-tests-next` | lớp 01 Measure "Comparing groups with an effect size is next." | Theo câu Approach lớp 1 ở mục "Việc 3" |
| `src/dashboard/mockups/landing.dc.html` | 210 | `ADR0023-more-engagement-question` | câu hỏi panel 1 "…more engagement than the channel?" | "Which topics get a higher engagement rate than the rest of the channel?" |
| `docs/design/layout-tiers.dc.html` | 172 | `ADR0023-more-engagement-question` | như trên (minh hoạ khối tầng A) | như trên |
| `src/dashboard/mockups/overview-amber.dc.html` | 30 | `ADR0021-placeholder-logo` | logo giữ chỗ bằng icon "at" trong vòng tròn amber | Logo `../public/brand/unthreaded-lockup.svg` cao 36px, tagline chữ HTML 15px cạnh logo ngăn bằng vạch dọc (`UI-0021-logo-placement`, `UI-0026-logo-replay`; trên web logo phát lại hoạt cảnh mỗi 15 giây) |
| `src/dashboard/mockups/overview-cyan.dc.html` | 30 | `ADR0021-placeholder-logo` | như trên | như trên (hoặc bỏ file — hướng không chọn) |

## 2. Landing so với hợp đồng

`src/dashboard/mockups/landing.dc.html` bản 2026-10-07. 3 điểm của vòng 2 đã sửa — Claude Code kiểm lại bằng tìm chuỗi:
không còn `lowN`, "under 10"; có "Paris time" (mốc đọc `RUN_AT_UTC`, đổi sang `Europe/Paris`), cờ `insufficient_data`
(n < 5), "not computed (fewer than 2 posts to compare)" cho ARI và "not computed (fewer than 2 clusters)" cho DBCV (xem
bằng tweak `ariNull`, `dbcvNull`). Không còn nhãn cũ của ADR-0012 ở mockup nào (hai luật `ADR0012-old-label-wording`, `ADR0012-raw-views-as-reach` hết cảnh báo). Còn lại:

| ui-contract id | Vị trí trong landing (dòng) | Hiện tại | Phải là | Mức |
|---|---|---|---|---|
| UI-0017-run-time | 500 (`RUN_AT_UTC`) | Giờ giữ chỗ `2026-10-01T12:30:00Z` (hiện 14:30 Paris time) | `run_at` thật của lần gom cụm cho số liệu mockup: `2026-10-01T11:35:06Z` → "2026-10-01 13:35 Paris time" (`cluster_runs.id = 3`, ghi ở handoff §0.5) | chữ |
| UI-L20260903-landing-vs-app-routes | 46, 473, 474 | "Read the methodology", "View the repo" trỏ `#` | URL thật khi deploy (handoff §3.7) — chưa phải lỗi | — |

### Port landing (PR 10, 2026-10-07) — chỗ code khác mockup

Code là bản port của mockup này; các chỗ dưới đây code **cố ý** khác, mockup nên theo ở vòng kế tiếp. Mọi số trên
landing giờ đọc từ API (`/content-units`, `/topics`, `/analytics/overview`, `/pipeline/summary`), không chép từ mockup.

| ui-contract id | Mockup | Code | Mức |
|---|---|---|---|
| UI-L20260829-mobile | Pill navbar `flex-wrap`: ở ~1360px nút "View live dashboard" rơi xuống hàng 2, khung sticky trong suốt che và chặn bấm nội dung | Pill luôn 1 hàng; dưới 1024px chỉ còn logo + nút; khung sticky không nhận chuột (`LandingNav.tsx`) | cấu trúc |
| UI-L20260903-stack-real-status | Panel 1 điền δ, p Holm, câu "None clearly…" và "computed offline from the 2026-10-01 snapshot" | Median/IQR/n theo topic là số thật (`TopicOut.engagement`); cột δ và p Holm hiện "—" kèm pill `next`; câu trả lời "<topic> has the highest median engagement rate among topics with enough posts to compare: X, against Y for the channel. The gap is not tested yet." (vế "among…" chỉ khi có topic mang cờ `insufficient_data`); cột "δ · next", "p, Holm · next"; dòng Preview: "medians and spread are live, Cliff's δ and Holm-corrected p-values are next" — từ Việc 3 (2026-10-09) chỉ còn là nhánh dự phòng khi API chưa có kết quả; chữ hiện hành ở mục "Việc 3" bên dưới | chữ |
| UI-0011-excluded | Panel 1 luôn ghi "6 excluded: no views recorded" | Chỉ hiện khi N > 0, N = số bài views = 0 trong các hàng của bảng (hiện 0 → ẩn) | chữ |
| UI-0004-ari-two-ways | Câu trả lời ARI viết cứng "Mostly, on posts that cluster at all…" | Sinh từ 2 số: cả hai = 1 → "This run matches the previous one exactly (ARI 1.00 on both measures). With the seed fixed, that shows it is reproducible, not that it is stable; stability across seeds is still research (RQ-01)."; khác → "Agreement a on posts clustered in both runs, b with noise counted."; cả hai null → "Not computed for this run." | chữ |
| UI-0004-representatives | "nearest post to the centre, similarity 0.888" luôn hiện ở thẻ Group | Chỉ ghi "nearest post to the centre" khi bài hero đứng đầu danh sách bài gần tâm; ngược lại "similarity to the centre" | chữ |
| — (RQ-04) | Khối CMI có ρ, 3 nhóm tertile, δ, p | "Not tested yet." + câu giải thích, không số (handoff §3.4) | cấu trúc |
| — | Hero chỉ có nhánh "Yes."; topic chỉ có "Above…" | Đủ nhánh trên / bằng / dưới median cho cả kênh lẫn topic (câu ở mục "Chữ landing" bên dưới) | chữ |
| — | "ruff · mypy strict · pytest · 7 pre-commit gates" | Bỏ số "7" (số đếm tay dễ trôi) | chữ |
| UI-L20260903-landing-vs-app-routes | "Read the methodology" trỏ `#`; "View the repo" trỏ `#` | "See how it works" trỏ `#method` (chưa có trang methodology); bỏ nút repo tới khi có repo công khai | chữ |
| — | Trục strip cố định 0–5.6% | Biên phải = bài cao nhất + 0,2 điểm, làm tròn lên bội 0,2 (hôm nay vẫn 5.6). Rủi ro đã biết: 1 bài ngoại lai (VD bài mới, ít views ở snapshot đầu) kéo giãn trục và dồn mọi strip sang trái — chưa đặt ngưỡng cắt vì chưa có căn cứ | — |
| — | Chấm `#9AA3AE` (nay token `--chart-dot`) | Giữ màu mockup; chỉ đạt ~2,5:1 trên nền trắng, dưới mức 3:1 cho đồ hoạ mang nghĩa (vòng rỗng của nhiễu chỉ phân biệt bằng nét) — Claude Design chọn lại màu | cấu trúc |

### Chữ landing — Thy duyệt 2026-10-08 (agent `copy-reviewer`, 2 lượt)

Lý do chung: chữ của mockup dùng thuật ngữ và mẫu số trước khi định nghĩa, dồn nhiều số vào một câu, và có câu nói
quá dữ liệu. Code đã đổi theo bản dưới; **mockup nên lấy đúng câu này**. Số trong câu sinh từ API.

- (Thay bởi mục ADR-0032 cuối file cho hero / Approach / Problem Q1 / CTA — landing dùng "content units".)
- **Hero**: câu phụ "Unthreaded shows how each post on a Threads channel did compared with the rest of that channel,
  not with Threads as a whole. Every figure says how many posts it rests on." · **dải thống kê mới** giữa 2 nút và panel
  (posts since <tháng bài đầu> · with recorded views · median engagement rate · topics · "Data as of <ngày>") · câu
  hỏi 'Did "8 kinh nghiệm sau 8 năm ở Pháp" (8 lessons from 8 years in France) do better than the channel's usual
  post?' · trả lời "Yes. Its engagement rate is higher than X% of the channel's other posts." + dòng "Engagement rate:
  likes, replies, reposts and quotes per 100 views." (dưới median: "Not this time… higher than only X%…"; bằng: "About
  usual: it sits at the channel median.") · chế độ topic "Yes, within its topic too: higher than A of the other B
  "<topic>" posts." · nút "All posts · N" / "Same topic · N" · nhãn chấm "higher than A of the other B" · nhãn trục
  "middle half a–b%" (IQR chỉ trong khối Method) · "6 of 152 excluded: no views recorded" · nút phụ "See how it works".
- **Problem**: Q1 Missing "A reference point: a 3% engagement rate means little until you know what is usual for this
  channel." · Q2 Missing "Topics found in the text itself, even though posts mix Vietnamese, French and English." · Q3
  "Has the channel already answered this somewhere?" / "One place to search the posts and the answers to followers, by
  meaning as well as keywords." (không nói follower hỏi lặp lại — chưa có dữ liệu, ADR-0007).
- **Approach** (eyebrow "02 · Approach"): "Three layers, one per question, built on the same data." / "Follow the post
  above through all three. Layer 2's topics become layer 1's comparison groups, and each post's text, tagged with its
  topic, becomes what layer 3 searches." · thanh input "the post plus the author's follow-up parts, rebuilt from reply
  links" · Measure "Each post's engagement rate is placed among all the channel's posts, with the median, the middle
  half and the post count shown." · Search "…searched by keyword and by meaning. It will be scored on a test set of real
  questions once a privacy decision is made."
- **Proof** (eyebrow "03 · Proof"): "What the data already answers, and what it doesn't yet." · panel 2 trả lời
  "Partly. A of the N posts with text fall into K topics; the other M fit none and stay unclustered." · 2 dòng loại gộp
  thành "6 of 152 posts have no text to embed; the same 6 have no recorded views." **chỉ khi** code kiểm thấy 2 tập
  trùng nhau (khác thì giữ 2 dòng, UI-0011-two-exclusions) · Limits "Topics with fewer than <min_posts_to_compare>
  posts with recorded views are faded…" (ngưỡng đọc từ API — một tên duy nhất cho cờ: "too few posts to interpret" — Thy đổi 2026-10-09, ADR-0023, dùng chung landing + app) ·
  CMI "(roughly, how much of it is in languages other than its main one)… still open: no number appears here until it
  is tested with an effect size and Holm correction."
- **How it works**: node Knowledge base "It will be scored on a test set of real questions, once a privacy decision is
  made, before any chatbot is built on top." · "gate (provisional)" (ngưỡng tạm theo `docs/roadmap.md`).
- **About**: bỏ chip 9 topic (đã có ở 2 panel) · dòng số "152 posts · 681 answers to followers · 367 follow-up parts ·
  350 replies on other accounts · …".
- **CTA / footer**: "Every post, measured against its own channel." / "The dashboard reads the same data as this page,
  with every topic and the method behind each number." · footer "Data as of <ngày>".

Giữ nguyên: tagline "The algorithm, read back to you." (UI-0009-tagline), "named by Claude", "validity_index (DBCV)".

### Việc 3 — kiểm định theo topic lên landing, sàn views ở Analytics (Thy duyệt 2026-10-09, `copy-reviewer` 1 lượt)

Code đọc `GET /topics/comparisons` (tính trong job NLP sau mỗi lần gom cụm) và `views_floor` của `/analytics/overview`.
Mockup nên lấy đúng các câu dưới; số trong câu sinh từ API (`UI-0023-comparison-test`, `-holm-family`, `-stale-tests`,
`-views-floor`).

- **Panel 1** — **Đã thay bởi mục "ADR-0024" bên dưới (2026-10-18)** cho dòng trả lời, dòng phụ, hover, Limits; câu
  cũ giữ lại để đối chiếu. Câu hỏi "Which topics get a higher engagement rate than the rest of the channel?" (thay câu duyệt
  2026-10-08: phép so là *tỉ lệ*, so với *phần còn lại*) · pill `live` khi có kết quả · trả lời "Posts on <topic> tend
  to get a higher engagement rate than the rest of the channel." (nhiều topic nối "A, B and C"; có topic thấp hơn: "…;
  posts on <C> tend to get a lower one."; không topic nào: "No topic's engagement rate can be told apart from the rest
  of the channel after correcting for multiple comparisons.") · dòng dưới "Each topic is compared with every other post,
  unclustered ones included. p-values are corrected for all 27 tests: 9 topics × engagement, share rate and
  conversation. Tests ran <ngày> at <giờ> on data collected up to <giờ> (Paris time); the medians and dots (one per
  post) use the latest data." · cột "δ" (tooltip "Cliff's delta, from −1 to +1") và "Holm p" · ghi chú mặc định thêm
  "δ runs from −1 to +1: above 0, the topic's posts tend to have a higher rate than the rest of the channel." · hover:
  "Its posts tend to get a higher rate than the rest of the channel: one of its posts beats a randomly picked other
  post 81% of the time (Cliff's δ +0.62, 95% CI +0.43 to +0.81, unadjusted; Holm-corrected p 0.002)." / "Not
  distinguishable from the rest of the channel after correction (…)" / "Too few posts to draw a conclusion; read as
  indicative only (…)" · Method định nghĩa δ, "(1 + δ) / 2 … ties counted as half", "two-sided", "95% CI from
  inverting the same permutation test, unadjusted", "across 27 tests (9 topics × …)" — chưa nói "Topics page" vì trang
  đó chưa hiện kiểm định · Limits thêm "Medians describe; only the test decides higher or lower. The CI is unadjusted,
  so it can exclude 0 while the corrected p stays above 0.05. Holm-corrected p-values are capped at 1." · kết quả
  thuộc lần gom cụm cũ: ô "—", câu "Effect sizes and p-values are hidden: topics were re-clustered after the last tests
  ran (…), so those results describe an older grouping of posts. They return once the tests are rerun on the current
  topics."
- **Approach, lớp 1** — "…with the median, the middle half and the post count shown. Each topic is then compared with
  the rest of the channel, with an effect size and a corrected p-value." (bỏ "Comparing groups with an effect size is
  next.").
- **How it works** — node API: "…Per-topic tests (each topic against the rest of the channel) run in the daily NLP job
  right after clustering; the API only reads the stored results." · stack "median/IQR on request · per topic,
  precomputed daily: Brunner-Munzel permutation test, Cliff's δ (95% CI), Holm correction" · node SQLite "…every
  clustering run with its parameters, scores and per-topic test results." + bảng `topic_comparisons` · node Cluster
  thêm dòng "tests: each topic vs the rest: Brunner-Munzel permutation, daily after clustering" (Thy chọn dòng stack,
  không thêm node).
- **Analytics, bảng top** — "Only posts with at least 1,901 views are ranked: below that, a few reactions move a rate
  too much for a fair comparison. The cut-off is the 25th percentile of views among posts with recorded views,
  recomputed as new views come in; 37 of 146 posts fall below it." (thay câu "Ranked by rate, so a post with few views
  can reach the top by chance…").

### ADR-0024 — so sánh topic dạng khám phá (Thy duyệt 2026-10-18, `copy-reviewer` 1 lượt)

Kết quả đạt p Holm chưa bền qua các cách chia cụm → là **gợi ý, chưa phải kết luận** cho tới khi RQ-01 chọn luật bền
(`UI-0024-exploratory-comparisons`). Mockup nên lấy đúng các câu dưới (số và tên sinh từ API); luật
`ADR0024-topic-claim` cảnh báo mọi câu "tend to get a higher / lower …".

- **Câu hỏi panel 1 giữ nguyên có chủ đích** (Thy chọn; landing đổi 2026-11-01 sang "Does any topic's engagement rate
  differ from the rest of the channel?" — ADR-0032): "Which topics get a higher engagement rate than the rest of
  the channel?" — câu hỏi hợp lệ; dòng trả lời mang ý tạm thời.
- **Dòng trả lời (đậm):** "For now, one topic stands out above the rest of the channel: <topic>." · nhiều topic: "For
  now, 2 topics stand out above the rest of the channel: <A> and <B>." · chỉ thấp hơn: "…stands out below the rest of
  the channel: <C>." · cả hai chiều (Thy đổi 2026-10-18 để tên luôn sau dấu hai chấm): "For now, 3 topics stand out from the rest of the
  channel: <A> and <B> above it; <C> below it." (dấu chấm phẩy: danh sách 3+ tên đã có dấu phẩy bên trong)
  · không topic nào: "For now, no topic's engagement rate can be told apart from the rest of the channel after
  correcting for multiple comparisons." — tên topic đặt sau dấu hai chấm (tên do Claude đặt, hay mở đầu bằng động từ
  "-ing", làm chủ ngữ sẽ đọc nhầm).
- **Dòng phụ:** khi có topic được nêu tên, câu đầu là "This is a lead, not a finding: it holds for the current topics,
  which are re-clustered as new posts arrive." rồi mới tới "Each topic is compared with every other post…".
- **Hover topic được nêu tên:** "A random post from this topic beats a random post from the rest of the channel 80% of
  the time (Cliff's δ +0.60, 95% CI +0.39 to +0.81, unadjusted; Holm-corrected p < 0.001). A lead in the current
  topics, not a finding yet." (bỏ "one of its posts" — đọc như 1 bài cụ thể).
- **Limits:** "A topic is named in the answer above only when its Holm-corrected p is below 0.05 and it has at least 5
  posts with recorded views; smaller topics are faded and read as indicative only. Medians only describe; the test
  alone decides which topics are named. Every comparison here is exploratory: it depends on where the topic boundaries
  fall. Topics are re-clustered daily with a fixed random seed, so the same posts give the same topics, but a few new
  posts or a different seed can redraw them. [câu "Re-running the tests on earlier groupings…" — Thy thay 2026-10-20,
  xem mục dưới] A topic will be reported as a finding only once it passes a stability rule (re-clustering with several
  random seeds); that rule is not set yet." + phần CI / Holm / "not distinguishable" giữ nguyên.
- **Thuật ngữ trên lớp chính:** "topics" + "re-clustered"; từ 2026-10-20 chỉ dùng "clustering" (bỏ "grouping"), định
  nghĩa trong Method; "exploratory" chỉ trong Limits (kèm định nghĩa).
- **Mockup còn câu kết luận dạng khác** mà regex `ADR0024-topic-claim` không bắt: `src/dashboard/mockups/landing.dc.html`
  "`N of T topics differ from the rest of the channel after correction.`" — Claude Design đổi theo dòng trả lời ở trên
  ("For now, … stands out …").
- **Không ghi số 0/2/0/1/1 lên UI** (nghiên cứu một lần, không có API) — số sống là cột "stood out in" (mục dưới).
- **Yêu cầu thiết kế (Thy chọn 2026-10-18): đánh dấu cả topic THẤP hơn kênh.** Hiện chỉ topic cao hơn được tô amber
  (`src/dashboard/src/components/LandingProof.tsx` — `highlighted`); design system chưa có token cho "thấp hơn" nên
  Claude Code không tự chọn màu. Claude Design: đề xuất kiểu đánh dấu (màu/biểu tượng, đạt AA) trong mockup + token
  trong `design-system.md`; tới lúc đó topic thấp hơn chỉ được nêu tên ở dòng trả lời. Khi có kiểu đánh dấu, Limits có
  thể thêm "topics named above or below are highlighted".

### ADR-0024 — lịch sử "k of m" (Thy duyệt 2026-10-20, `copy-reviewer` 1 lượt + sửa theo `code-reviewer`)

`UI-0024-partition-history`: cột mới cạnh "Holm p" ở panel 1 (code: `LandingProof.tsx`, câu hover ở `historySentence`,
`src/dashboard/src/lib/landing.ts`; hướng + k từ API `history.direction` / `stood_out`). Bản nháp "passed in k of the
last m clusterings" bị thay vì "passed" đụng chữ "passes a stability rule" và đứng cạnh câu trả lời "no topic … can be
told apart"; "stood out" dùng lại đúng từ của dòng trả lời. Mockup Topics/landing lấy đúng các câu dưới (số từ API).

- **Tên cột:** "stood out in" (khi chưa có kiểm định: "stood out in · next"); tooltip: "Clusterings in which this
  topic stood out, out of those with enough of its posts to test. See Method and limits."
- **Ô:** "2 of 3 ↑" (↓ = thấp hơn kênh); k = 0 → "0 of 5", không mũi tên; "—" khi m = 0. Mũi tên bắt buộc: thiếu
  hướng, topic thấp hơn sẽ đọc thành "cao hơn" dưới câu hỏi "higher…". Screen reader: "stood out above the rest of
  the channel in 2 of 3 clusterings" · k = 0: "stood out in 0 of 5 clusterings" · m = 0: "no clustering had enough of
  its posts to test yet".
- **Hover (nối sau câu kiểm định):** "Since 2026-10-12, this topic has been tested on 4 clusterings: it stood out
  above the rest of the channel in 2 of the 3 with enough of its posts to test, but not in the current one." (4 = số
  cách chia ĐÃ kiểm định topic — không viết "the posts have been clustered N ways": bước so sánh có thể lỗi suốt 1
  cách chia; đuôi "including the current one" khi lần hiện tại đạt — đạt cả hai hướng thì thêm "(above)"/"(below)";
  "; the current one had too few of its posts to test" khi thiếu bài; bỏ hẳn khi `stale`; không có cách chia thiếu bài
  → "in 2 of them") · cả hai hướng: "…stood out above the rest of the channel in 2 and below it in 1 of the 3 …" · k =
  0: "Since 2026-10-09, this topic has been tested on 5 clusterings and did not stand out in any of them." · k = 0 có
  cách chia thiếu bài: "Since 2026-10-17, this topic has been tested on 3 clusterings; it had enough posts to test in
  2 and stood out in none." · 1 cách chia: "Since 2026-10-20, this topic has been tested on one clustering and did not
  stand out in it." / "…and stood out above the rest of the channel in it." · m = 1 có cách chia thiếu bài và đã
  đạt: "Since 2026-10-19, this topic has been tested on 2 clusterings: it stood out above the rest of the channel in
  the only one with enough of its posts to test, the current one." (không "in 1 of the 1") · m = 0: "Since 2026-10-17, this topic has
  never had enough posts to test."
- **Limits — câu 2026-10-18 chỉ đổi 1 từ:** "Re-running the tests on earlier clusterings of the same posts has made
  results appear and disappear." ("groupings" → "clusterings"; không gắn "the column shows this" — cột tính trên tập
  bài lớn dần, không phải cùng tập bài)
- **Limits — thêm sau "that rule is not set yet.":** "The "stood out in" column is a record, not that rule. A
  clustering is one way of grouping the posts into topics; daily runs that give the same topics count once, using the
  latest test. The column counts the 5 clusterings tested since 2026-10-09 and leaves out those that gave a topic too
  few posts to test; each topic's count starts at its first counted clustering. ↑ means above the rest of the channel,
  ↓ below; a topic that stood out both ways shows the direction of its current δ, or, while tests are hidden, the
  direction it stood out in more often. The clusterings share most of their
  posts, so they are not independent tests. Topics are matched across clusterings by their posts and content; when
  topics merge or split, the result may count as a new topic, and its count starts again." (không ghi "id" — chữ nội
  bộ, và sai một nửa với ADR-0018: phần giữ quá nửa bài khi tách vẫn giữ id)

### Việc 4 — trang /topics dựng lại (Thy duyệt bố cục + chữ 2026-10-29; `ux-reviewer` 7 lượt, `copy-reviewer` 2 lượt)

Thy bác 3 lần trước khi duyệt:
1. Lần 1: số trần, Method đóng, thiếu công thức.
2. Lần 2: tiêu đề nhỏ hơn nội dung.
3. Lần 3: khoảng trắng bên phải.

Luật trình bày đã chốt nằm ở `docs/claude/design-system.md` §3 (thang chữ chung cho mọi trang, ba lớp màu nền, nhấn chữ), §3b (sổ luật UI/UX) và §9 (bản đồ đa sắc). Mockup Topics phải theo đúng các câu dưới. Số liệu lấy từ API; nguyên văn từng câu nằm trong `src/dashboard/src/components/TopicsView.tsx`, `TopicComparisonTable.tsx`, `TopicMethods.tsx` và `AppEngagementPanel` trong `LandingProof.tsx`.

**Khung trang**
- Đầu trang căn giữa, theo thứ tự:
  - nhãn "TOPIC ANALYSIS";
  - h1 "Topic Explorer";
  - câu hỏi "What does the channel write about, and does any topic's engagement differ from the rest of the channel?";
  - 2 chip "clustered …" và "data as of …";
  - dải mục lục 6 khối.
- Mỗi khối gồm:
  - nhãn "NN · TÊN NGẮN" (cùng chữ với mục lục, `lib/topicSections.ts`);
  - h2;
  - 1 câu mục đích;
  - khung "ANSWER";
  - "What to know" + "Key numbers";
  - các mục h3;
  - "Method and limits" mở sẵn: "How it is computed" rồi "Limits", xếp dọc.

**Tên 6 khối** (tên ngắn → tiêu đề h2)
| # | Tên ngắn | Tiêu đề |
|---|---|---|
| 01 | How to read this page | How to read this page |
| 02 | Topics and map | What does the channel write about? |
| 03 | Engagement by topic | Does any topic's engagement rate differ from the rest of the channel? |
| 04 | All three rates | Does any topic differ from the rest of the channel in engagement, share or conversation rate? |
| 05 | Stability | How stable are these topics? |
| 06 | How it is computed | How every number on this page is computed |

**Nhãn kết quả** (`components/Verdict.tsx`, Thy chốt 2026-10-29)
- "▲ Stood out above" / "▼ Stood out below"
- "● Not significant after correction"
- "◌ Too few content units (n < 5): not concluded", đặt trong pill xám
- "— Not tested"

Bảng có chú giải "How to read the result column" ngay bên trên.

**Câu trả lời** (mẫu, số từ API)
- Khối 02: "11 topics cover 84 of the 162 content units in the latest clustering run (52%)."
- Khối 03: "For now, no topic large enough to conclude on has an engagement rate significantly different from the rest of the channel (corrected for all 33 tests)."
  - Câu này tách khỏi landing; landing giữ "can be told apart".
- Khối 04: "For now, no: none of the 27 tests on topics large enough to conclude (of 33 in all) has a corrected p below 0.05."
- Khối 05: "No stability rule is set yet, so a topic that stands out on this page is at most a lead, not a finding."

**Song ngữ**
- Bảng dùng cột "Topic (English)" (thay 2026-11-01, ADR-0031: tên topic tiếng Anh nằm trên chữ gốc, cùng ô — `UnitText`).
- Mỗi bài đại diện có dòng "Original language · topic: …" (thay 2026-11-01, ADR-0031: dòng "Topic: … · original
  language" nằm trên chữ gốc).
- Từ khoá ghi "Shown in the original language … The keywords are not translated; …".
- Tóm tắt tiếng Anh từng bài chờ ADR riêng (phương án A, Thy chốt 2026-10-29).

**Bản đồ topic**
- Đa sắc: 8 màu `--cat-1..8`, topic thứ 9 trở đi dùng hình thoi.
- Đặt bên trái, danh sách topic bên phải làm chú giải (`UI-L20261029-topic-categorical`).
- Landing vẫn một màu nhấn (đến 2026-11-01; từ đó landing dùng bản đồ nhiều màu của /topics — ADR-0032).

**ADR-0026 (logo):** `src/dashboard/mockups/landing.dc.html` dòng 24, 40-41 còn navbar logo tĩnh 28px và hero
bản động lặp (`picture` + công tắc `animatedLogo`) — đổi sang logo phát lại mỗi 15 giây ở navbar và hero (Claude
Design sửa mockup; code đã theo `UI-0026-logo-replay`).

### Ghi chú cho vòng thiết kế kế tiếp

1. **Dữ liệu landing:** API đã trả bài gần tâm, từ khoá, `run_at`, DBCV (`validity_index`), 2 ARI, nhiễu và cờ n nhỏ
   theo topic (`/topics`, `/pipeline/summary`, PR 10), và từ Việc 3 (2026-10-09) δ + CI + p Holm theo topic × 3 chỉ số
   (`/topics/comparisons`). Còn thiếu: CMI theo engagement (RQ-04). Lần gom cụm mới nhất lúc audit vòng 3 (2026-10-07, `cluster_runs.id = 7`) có số khác mockup:
   nhiễu 41,1%, validity_index (DBCV) 0,261 — mockup sẽ đổi số khi có file xuất (Việc 4).
2. **Chưa audit theo hợp đồng** `overview-amber.dc.html`, `overview-cyan.dc.html`, `design-system.dc.html`,
   `docs/design/layout-tiers.dc.html` — ngoài cảnh báo tự động ở mục 1. Làm khi các mockup đó vào vòng port.
   `design-system.dc.html` ghi màu Blue cho "follower geography": dữ liệu đó chưa có trong DB hay API — chỉ là ý nghĩa
   màu, không phải lời hứa tính năng.
3. **Claude Code đã sửa trong tài liệu của Claude Design (dữ kiện kỹ thuật):** 2026-10-06 — `landing-handoff.md`
   `src/main.py:258` → `:270`, 4 chỗ "chờ Câu hỏi mở" → id hợp đồng; `topics-brief-for-claude-code.md` 2 dòng "Câu hỏi <!-- consistency: allow ref-anchor — ghi lại tham chiếu cũ trước khi sửa -->
   mở 1 / 2" → "Đã chốt"; `brief-ui-contract-review-2026-10-06.md` gắn `consistency: allow ADR0001-coming-soon`.
   2026-10-07 — `landing-handoff.md` §0.5 dòng UI-0017-run-time: thêm `run_at` thật (`cluster_runs.id = 3`); PR 10 —
   `landing-handoff.md` §0 (bảng A, B) và §4: trường đã có API trỏ tới `/topics`, `/pipeline/summary`;
   `docs/claude/design-system.md` §2.1 thêm token `--chart-dot` / `--chart-dot-faint` (2 màu chấm mockup landing đang
   dùng mà §2 chưa có) — mockup nên gọi đúng tên token này.
   2026-10-09 (ADR-0023) — `topics-proposal.md` §2: engine so sánh là Brunner-Munzel (không còn Mann-Whitney), họ
   Holm 27 phép so (không còn 9); §1 bảng trường: engine Brunner-Munzel, `holm_adjust` đã có, nhóm so sánh đã
   chốt. `landing-handoff.md` §4 dòng δ/Holm: "chưa có API — Việc 3"; §0 bảng A dòng "Cliff's δ, p, p Holm": việc repo đã làm/còn thiếu, ghi chú họ 27; ref `src/main.py:270` → `:302`. `topics-brief-for-claude-code.md` Việc 1: <!-- consistency: allow ref-anchor — ghi lại tham chiếu cũ trước khi sửa -->
   ghi chú "đã chốt ở ADR-0023" (1a–1f + 1h), Việc 3: `holm_adjust` đã có.
4. **Tầng reach (ADR-0012)** chưa có trên mockup nào: `UI-0012-reach-tiers`, `UI-0012-raw-views-reference`,
   `UI-0012-not-tiered` là ràng buộc cho lần thiết kế Analytics / Topics tới; mốc so sánh mô tả là "the channel's recent
   level (median of up to 20 prior posts)" (hạn chế cửa sổ 20 bài: `docs/claude/data-model.md`).
5. **(Đã chốt bởi ADR-0023, 2026-10-09)** Nhóm so sánh theo topic = phần còn lại của kênh, gồm bài nhiễu; kiểm định
   Brunner-Munzel hoán vị, số chính là Cliff's δ kèm CI ghi "unadjusted"; chỉ khẳng định khi p Holm < 0.05 trong họ
   mọi phép so của trang Topics (9 topic × 3 chỉ số) **và** — từ ADR-0024 (2026-10-18) — qua luật bền qua các cách
   chia cụm (chưa có luật nên hiện chưa có câu khẳng định; xem mục ADR-0024) — landing dùng đúng p Holm đó, không có họ riêng 9 phép so;
   topic n < `min_posts_to_compare` không kết luận. Mean không hiện ở đâu trên UI (median + IQR + n; IQR có
   tooltip "interquartile range: the range the middle 50% of posts fall in"; n = 0 → "—").
   Mockup landing còn ghi "Mann-Whitney U … Holm across 9 tests" và "Mann-Whitney U + Cliff's δ + bootstrap CI" (cảnh <!-- consistency: allow ADR0023-old-test-engine — trích nguyên văn mockup để Claude Design sửa -->
   báo `ADR0023-old-test-engine`) — đổi theo câu mới trong code (`LandingProof.tsx`, `LandingTechStack.tsx`).
6. **(Đã sửa bởi ADR-0022, 2026-10-08 — từ khoá mới có sau khi merge + lần gom cụm kế tiếp)** **Từ khoá c-TF-IDF còn lẫn stopword tiếng Việt** ("một", "điều", "tui", "tớ", "ko"…) — lỗi phương pháp, không phải
   chữ; Thy chọn sửa bằng ADR + PR riêng trước khi công khai trang (2026-10-08). Mockup đừng chép bộ từ khoá hiện tại.

### ADR-0031 — Overview và Analytics theo khuôn khối của Topics (2026-10-31 → 2026-11-01; `ux-reviewer` 4 lượt, `copy-reviewer` 4 lượt)

- Mockup `overview-amber.dc.html` và `overview-cyan.dc.html` còn ghi "root posts in window" ở dải KPI (cảnh báo
  `ADR0031-old-app-copy`). Code đã bỏ dải KPI (số của cửa sổ nằm ở dải hero + hộp Key numbers của khối 01) và dùng một
  tên "content units" có định nghĩa dưới câu hỏi đầu trang. Vòng thiết kế kế tiếp: dựng lại mockup Overview theo 3 khối
  01 cửa sổ → 02 nhiều views nhất → 03 các chỉ số (`UI-0031-page-shape`).
- **Thy duyệt chữ cuối 2026-11-01** (PR 2a, "OK commit" sau khi xem 3 trang trên localhost). Mockup theo đúng các câu:
  - Câu hỏi Overview: "How did the channel perform in the time window you choose, and which content units published in
    it drew the most views?"; Analytics: "Which content units have the highest rates per 100 views, and how does
    engagement rate vary with posting hour and weekday?".
  - Eyebrow: "MEASURE · ONE TIME WINDOW", "MEASURE · RANKINGS AND POSTING TIME", "GROUP · TOPICS FROM TEXT".
  - Định nghĩa dưới câu hỏi: "A content unit is one post as published, plus the follow-up parts its author added in the
    same thread; comments are left out. Each rate counts interactions per 100 views of a content unit's opening post
    (its first post)." (giữ "comments are left out" — Thy: phần nối tiếp của tác giả thuộc content unit, bình luận của
    người khác thì không; không mâu thuẫn với conversation rate).
  - Câu trả lời Overview 01: "Content units published from <date> to <date> have a median engagement rate of X%; across
    all content units collected so far, it is Y% (not tested)." + gạch đầu dòng "All content units collected so far:
    median Y%, middle half a–b% (IQR), n = N. This window is part of that set, and the gap between the two medians has
    not been tested, so it does not show a better or worse period." Mẫu nhỏ: "(n = N, too few content units to
    interpret)", bỏ vế so với kênh.
  - Limits Overview: "…so numbers can be up to a day old; the time at the top of the page says when they were last
    read."
  - Dòng ngữ cảnh trên chữ gốc: "Topic: X · original language" / "Unclustered: fits none of the N topics · original
    language"; bảng Topics: tiêu đề "Content unit: topic in English, then the first line as written".
  - Ghi chú median: "Middle half a–b% (IQR) · n = N content units with recorded views[ · too few content units to
    interpret]."; Holm: "Holm-corrected across all 39 tests; only topics with at least 5 content units with recorded
    views can count."; chú giải heatmap: "no n: no content unit published then".
  - Ngày trong thân trang "Oct 2, 2026" (+ ", 9:08 PM"); ISO chỉ ở chip "data as of".

### ADR-0032 — Landing dùng lại khối của trang app (2026-11-01; `ux-reviewer` 3 lượt, `copy-reviewer` 2 lượt)

- Mockup `landing.dc.html` lệch code ở nhiều chỗ (vòng thiết kế kế tiếp dựng lại theo `UI-0032-*`): panel hero có tiêu đề
  là câu hỏi + khung ANSWER, không hộp Key numbers, nút "Compare with"; Problem 3 cột; Proof = 3 khối của /topics (bản
  đồ 3D nhiều màu, mục lục 3 khối); sơ đồ "How it works" 960px; một tên "content units" trên cả landing; CTA "Every
  content unit, measured against its own channel." + nút 2 "Explore all topics" → /topics.
- **Thy chốt chữ 2026-11-01** (qua câu hỏi trong PR 2b; câu cuối duyệt cùng lúc OK commit):
  - Câu dẫn hero: "Unthreaded shows how each content unit on a Threads channel did compared with the rest of that
    channel, not with Threads as a whole. Every figure says how many content units it rests on." + định nghĩa
    `CONTENT_UNIT` ngay dưới (trước 2 nút).
  - Panel hero: tiêu đề 'Did "8 kinh nghiệm sau 8 năm ở Pháp" (8 lessons from 8 years in France) do better than the
    channel's usual content unit?' (giữ ngoặc kép — tên gọi của bài); mục đích "Ranks this content unit against the
    channel's other content units by engagement rate: likes, replies, reposts and quotes per 100 views of its opening
    post."; bước Rank "Yes means its rate is above the median. The percentage counts the other content units with a
    lower rate (ties not counted), as a share of all the others, rounded down."
  - Problem Q1: "Which content units did well by this channel's own standard?"
  - Panel engagement của landing: câu hỏi "Does any topic's engagement rate differ from the rest of the channel?"
    (thay "Which topics get a higher engagement rate than the rest of the channel?").
  - Ghi chú ARI (panel độ bền, cả /topics): "On content units with a topic in both runs. 1 = identical grouping. Same
    seed every run, so 1.00 shows reproducibility, not stability."

### ADR-0034 — nhãn ngày của chuỗi views theo ngày (Thy duyệt 2026-11-01 cùng OK commit PR #34; `ux-reviewer` + `copy-reviewer`)

- Mockup chưa có các chữ dưới (vòng thiết kế kế tiếp theo `UI-0034-meta-day` + `UI-0034-paris-post-day`):
  - Phụ đề biểu đồ khối 01 Overview: "As Threads reports them: one total per day, with days in Pacific time."
  - Bước Method "Which day": "The Threads API gives the account's views only as one total per day, and its days run on
    Pacific time (California). So each chart day starts at midnight Pacific, which is 9 am in Paris for most of the
    year. A content unit falls in a window by the day it was published in Paris time: the date printed under it in
    block 02." + 3 dòng công thức: "chart day = calendar date in America/Los_Angeles", "content unit day = publish date
    in Europe/Paris", "unit in window when start ≤ content unit day ≤ end (start, end = chart days at the two handles)".
  - Limits: "A content unit published between midnight and 9 am Paris time (8 am for a few weeks a year) is counted on
    its Paris date, but the account's views from those first hours land on the chart day before. This only matters at
    the edges of a window." + câu đếm lúc chạy "So far, it applies to N of the M content units collected, with or
    without recorded views."
  - Ngày dưới mỗi bài ở khối 02: "Oct 2, 2026 · Paris time"; "What to know": "n = N content units with recorded views."
- PR nợ nhỏ sau ADR-0034 (`copy-reviewer` + `ux-reviewer` 2 lượt; Thy chọn 2026-11-02, câu cuối duyệt cùng OK commit):
  - Một động từ "Published" cho cột ngày đăng: /topics và /analytics cùng ghi "Published (Paris time)" (/analytics trước
    là "Posted (Paris time)"). Thẻ màn hẹp của /topics: "published Oct 2, 2026 · Paris time" (múi giờ sau ngày, như khối
    02 Overview). Tiêu đề bảng căn đáy (`align-bottom`) để tiêu đề 1 dòng và 2 dòng chung đường chân.
  - Heatmap /analytics, bước "Readable cells": "A cell is readable (coloured, and counted in the ranges at the top of this
    section) only when it rests on at least N content units, the same minimum every comparison on this dashboard uses. The
    colour scale runs only across those cells." (trước: "A cell is read only when…", dễ đọc thành "read-only" và sai — ô n < N
    vẫn có median trong hover và bảng). Công thức 3 dòng "n ≥ N → coloured" / "1 ≤ n < N → hatched" / "n = 0 → plain, no
    n" ("plain", không "grey": nền ô n = 0 gần trắng, ô sọc mới trông xám) (thay "readable ⇔ n ≥ N" — ký hiệu lạ với người không chuyên; 3 nhánh khớp `cellStyle` và 3 dòng chú giải).
    Còn mở (toàn sản phẩm, ux-reviewer 2026-11-02): `next/font` chỉ nạp bộ ký tự `latin` của IBM Plex Mono nên → ≤ ≥ ⇔
    (và các ký hiệu toán ở `/topics`) rơi xuống font dự phòng, rộng hơn ký tự mono khác.
  - Cùng khối, sửa câu sai sự thật có từ trước: "What to know" — "…are **hatched** instead of coloured; their median
    appears only in the hover text and the table below." (trước: "only in the table below", nhưng hover cũng hiện
    median); chú giải "too few content units (n < N): hatched, not coloured" (trước: "not coloured", lẫn với ô n = 0).
  - Bước "Median per cell": "n = their count" tách thành dòng công thức riêng (màn hẹp ngắt giữa biểu thức).
  - Một cách ghi múi giờ (Thy chọn 2026-11-02): tiêu đề bảng "(Paris time)", mọi dòng dữ liệu "<ngày> · Paris time" —
    gồm danh sách màn hẹp của /analytics: "6,365 views · May 14, 2026, 12:52 PM · Paris time". Chip "data as of … Paris
    time" và câu mốc kiểm định "(Paris time)" của landing không phải dòng dữ liệu, giữ nguyên.
  - Heatmap, ô n = 0 (sửa câu sai có từ trước, copy-reviewer 2026-11-02): chú giải "no n: no content units with
    recorded views in that hour or weekday" (trước: "no content unit published then" — sai khi giờ đó chỉ có bài chưa ghi
    được views, VD 08:00 Paris trên dữ liệu 2026-11-02); hover / aria "… · no content units with recorded views" (hằng
    `NO_POSTS` chung). Dòng dữ liệu /analytics màn hẹp giữ "· Paris time" thành một khối không ngắt (như /topics).
  - Khổ 320px (Thy chọn: sửa 2 chỗ tràn ngang, chưa thêm 320px vào máy đo): navbar landing thu khoảng cách + lề trong
    dưới `sm` (nút "View live dashboard" không còn tràn khỏi pill); thang màu heatmap xuống dòng (`flex-wrap`).

### Promise-audit 2026-11-02 — một content unit so với kênh, n của ARI, giờ gom cụm (Thy duyệt toàn bộ chữ 2026-11-02; `ux-reviewer` 3 lượt, `copy-reviewer` 2 lượt)

- Thy chọn 2026-11-02 (câu hỏi bật ra): khối mới 02 ở `/analytics` (giờ đăng thành 03); chọn bài bằng ô tìm kiếm + nút
  "Compare ↓" trên từng dòng bảng top (mang tỉ lệ của tab đang xem sang); so được cả 3 tỉ lệ (API `/topics` thêm
  `share_rate` + `conversation` theo topic); hộp Key numbers chỉ ở `/analytics` (panel hero landing giữ nguyên); link
  mới dưới panel hero landing tới `/analytics#unit`; nhiều bài trùng một giá trị (VD 37/163 bài share rate 0%) → cột vẽ
  gọn trong khung + nhãn đếm "37 content units at 0.000%" (phương án a, chiều cao biểu đồ giữ nguyên giữa 3 tỉ lệ).
- Mockup chưa có (vòng thiết kế kế tiếp):
  - Đầu trang `/analytics`: eyebrow "Measure · Rankings, one content unit, posting time"; câu hỏi "Which content units
    rank highest on each rate, how does any single content unit compare with the rest of the channel, and how does
    engagement rate vary with posting hour and weekday?".
  - Khối 02 "One content unit": tiêu đề "Did the content unit you pick do better than the channel's usual content
    unit?"; mục đích "Pick a content unit with recorded views. It is ranked on the rate you choose, against the rest of
    the channel or the rest of its own topic."; nhãn ô "Content unit to compare (N with recorded views, newest first)",
    gợi ý "Search first line or topic", không khớp "No content unit matches "…". Try a word from an English topic
    name."; "SELECTED CONTENT UNIT" + "Preselected: the example from the home page ("8 lessons from 8 years in
    France")."; 4 gạch "What to know" (tập đang so + nút đổi được gì · "Yes" = trên median · thứ hạng chỉ đếm bài thấp
    hơn hẳn · mô tả, không kiểm định); Key numbers 3 số (tỉ lệ của bài · "k of n other content units with a lower rate"
    + thanh "N% of the n others" · median + IQR + n của tập so); câu trả lời thêm nhánh "the highest in the channel",
    "the lowest in the channel, tied with N other content units", "higher than only k of the channel's n other content
    units" (thay "<1%"); Limits tách đôi ("…re-read every 4 hours while the collecting laptop is awake, so they are
    usually less than a day old." · "Newer content units have had less time…") + câu đếm số bài 0% cho share /
    conversation; bước Rank tách 3 câu, "strictly lower rate (equal rates do not count as lower)".
  - Khối 03: mục đích bắt đầu "All content units with recorded views, placed on a Paris or a Vietnam clock; …".
  - Landing: link "Compare any other content unit by engagement, share or conversation rate, on the Analytics page →";
    node "Dashboard · Landing" sửa câu sai kỹ thuật (promise-audit 2b): "Charts are hand-built in HTML/CSS; the
    daily-views chart on Overview and this diagram are SVG, and the 3D topic map uses Plotly (WebGL)." + stack
    "charts · HTML/CSS · SVG · Plotly (WebGL)" (trước: "Charts are hand-built SVG").
  - Khối độ bền (`/topics` + landing): "Clustered on <ngày> at <giờ> (Paris time), from the N content units that had
    text when it ran."; ghi chú ARI có n ("On the 110 content units with a topic in both runs." / "On the 163 content
    units present in both runs."), cảnh báo seed cho cả 2 ARI; DBCV "Weighted over all N content units; the M
    unclustered pull it toward 0." (bài unclustered chỉ vào mẫu số trọng số |t|/n).
- Cảnh báo mockup mới (ADR-0035, luật `ADR0035-old-chart-tech`): `src/dashboard/mockups/landing.dc.html:560#body` node
  "Dashboard · Landing" còn "Charts are hand-built SVG; the topic map uses Plotly." — vòng thiết kế kế tiếp đổi theo câu
  đã duyệt ở trên (biểu đồ HTML/CSS; SVG chỉ cho biểu đồ views theo ngày và sơ đồ; bản đồ 3D Plotly WebGL).

### Promise-audit 2026-11-02 gói 4 — 2 chữ cũ trong ruột (Thy duyệt 2026-11-04)

- Bảng công thức `/topics`, mục "Content unit": bỏ câu cuối "The landing page calls a content unit a “post”." — sai
  từ ADR-0032 (landing dùng chung tên "content units").
- Trạng thái rỗng `/topics` + landing panel Proof (lần gom cụm không ra topic nào), một helper `noTopicsSentence`:
  "The latest clustering run found no topics: none of its N content units grouped densely enough with others, so all of
  them stay unclustered." (N = `n_units` của lần gom cụm; trước: "…every content unit was left as noise" ở `/topics`,
  "…left unclustered" ở landing). Thy chọn bản có n + nguyên nhân (copy-reviewer); "noise" là từ riêng của HDBSCAN.
- Bảng công thức `/topics`, mục DBCV: "…Unclustered content units count in the total with weight 0, so a large
  unclustered share pulls the score toward 0." (trước: "a lot of noise lowers the score" — sai khi điểm âm: trọng số
  0 kéo điểm về 0, không luôn hạ; code-reviewer 2026-11-04) — cùng cách nói "toward 0" với khối Stability.
- Lỗi tải `/topics`: dùng `LoadError` chung (câu "The data service is not reachable right now." + nút "Try again" 44px,
  thử lại = tải lại dữ liệu server của trang) thay link gạch chân tự viết; chữ trạng thái rỗng theo thang `body` 15px
  (ux-reviewer 2026-11-04: C2, C3, T1).

### ADR-0036 — luật bền chốt trước RQ-01 (Thy duyệt bộ chữ cuối 2026-11-04, sau 3 vòng `copy-reviewer` / `ux-reviewer` / `code-reviewer`)

- Khối Stability (`/topics` khối 05, landing panel 03), câu trả lời: "Stability across random seeds is not measured yet,
  so a topic that stands out on this page is at most a lead, not a finding." (trước: "No stability rule is set yet, so …").
- Gạch đầu dòng: "The rule a lead must pass is **fixed in advance**: it must hold on reruns with other random seeds and a
  few content units left out. Those reruns have not been done yet." (trước: "The rule will come from …").
- Hàng "Stability across random seeds" (Thy giữ tên): "Re-clustering the content units with other seeds, a few left out
  each time, measures how much the topics depend on chance and on small changes in the data. A result becomes a finding
  only if it passes a rule fixed in advance on those reruns." — "rule fixed in advance" là link tới "Lead vs finding".
- Limits khối 01 `/topics`: "…measuring that is planned, and the reruns have not been done yet (see the stability block
  below)." · bảng công thức, "Random seed": "…measuring that (stability across seeds) is planned: the rule is fixed in
  advance and the reruns have not been done yet." (trước: "… is still research").
- Landing panel Proof, Limits: "A result becomes a finding only after it passes **a stability rule across random seeds**.
  That rule is fixed in advance, but it has not been applied yet: the reruns with other seeds have not been done."
- Khối Stability, Limits: "Comparing with the previous run mixes two changes: new content units, and the re-drawing they
  cause. The planned reruns separate them: some keep the same content units with other seeds (chance alone), others also
  leave 3% out at random (small changes in the data). They have not been done yet." (trước: "… would measure the chance
  part alone (same content units, other seeds); it is not measured yet.")
- Bảng công thức, "Lead vs finding" (plain + formula + where): "A lead is a result marked ▲ or ▼ on today's topics:
  corrected p below 0.05 with enough content units to test. A finding is a lead that also passes a stability rule fixed in
  advance. The reruns that apply the rule have not been done yet, so a result here is at most a lead." · công thức
  "finding = lead today and kept in ≥ 75 of K = 100 reruns" · "J(t, c) = |t ∩ c| ÷ |(t ∩ S) ∪ c|" · "found again: max over
  c of J(t, c) > 0.5" · "Rerun: today's content units clustered again with another UMAP seed and a shuffled order, with 3%
  of them left out at random." · "t: today's topic; c: a topic of the rerun; S: the content units kept in that rerun; |·|:
  number of content units; J: Jaccard overlap, 0.5 being the convention of the R package fpc (clusterboot). Unclustered
  is not a topic." · "Kept: the topic is found again (J above 0.5), has enough content units to
  test, and stands out again with corrected p below 0.05 in the same direction (▲ or ▼)." · "A rerun where the topic is
  missing or cannot be tested counts as not kept; the count is always out of 100."

### `/rag-pipeline` — trang bản đầu thu hẹp, giao theo đợt (Thy chốt 2026-11-12)

**Quyết định.** PR 1 (Draft PR #41) đưa lên web một trang bản đầu gồm 5 khối (3 khối theo đề xuất đầu + khối Loading và bản đồ pipeline thêm sau), chỉ ghép từ component có sẵn của
`AppBlock.tsx` (không thêm component mới). Các bước còn lại bật dần ở PR 2–4, mỗi PR có thẻ phạm vi riêng. Trang
đích không đổi: vẫn là toàn bộ ADR-0037 → ADR-0041. Đổi ở đây chỉ là **thứ tự giao**.

**Bản đầu có gì.**
(Ghi lại theo trang đã dựng, 2026-11-12 sau review vòng 1 — lần ghi đầu liệt kê "bảng thuật ngữ" và xếp
`UI-0040-honest-data-notes` là "đáp ứng đủ"; cả hai sai, reviewer bắt, nay chuyển vào bảng hoãn bên dưới.)
- Đầu trang: định nghĩa RAG (trang chỉ có bước tìm, không viết câu trả lời) + định nghĩa passage.
- **Khối 01 "The pipeline, step by step" — bản đồ pipeline (thêm sau, Thy chọn 2026-11-12):** đủ 9 bước của repo mẫu
  theo đúng số + tên (README vietnh1009/RAG-pipeline-visualizer, đọc 2026-11-12; repo không có bước 5–6), chia 2 giai
  đoạn Indexing / Generation, mỗi bước ghi trạng thái (on this page = có thiết lập làm đổi bảng xếp hạng / fixed choice / later version / left
  out on purpose — sửa sau review: Loader không đổi được bảng xếp hạng nên là fixed choice) + link tới khối chứa nó. **Lý do:** Thy hỏi "đã so phiên bản hiện tại với chuẩn của thầy chưa?" — Claude
  chưa so có hệ thống (chỉ đối chiếu hợp đồng UI của dự án); bảng đối chiếu dưới cho thấy người quen chuẩn không dò được
  bước nào ở đâu: bước 3–4 chỉ nằm trong chữ Method, bước 7 chưa có, bước 10–11 bỏ có chủ đích nhưng không hiện ra.
  Phương án đã cân nhắc: dựng lại mỗi bước một khối ngay PR 1 (~5–7 giờ, không kịp trong ngày) → PR 2–4 xếp lại theo
  số bước của chuẩn; lên web không có bản đồ → trang công khai không dò được theo chuẩn.

  | # | Bước (chuẩn) | Trang bản đầu | Còn thiếu so với chuẩn → PR |
  |---|---|---|---|
  | 1 | Loader | khối Loading (thống kê + xem từng bài theo post) | tổng ký tự, bảng thống kê cả 19 bài → PR 2 |
  | 2 | Chunking | 7 cách chia trong khối "Ranked passages" | **xong ở PR 2b**: khối riêng 03 "Chunking" — bảng cỡ đoạn 7 cách (Thy D3), đoạn của 1 bài, công tắc câu ngữ cảnh; một lựa chọn chung với khối kết quả (Thy D2). Dense của đoạn kèm câu ngữ cảnh → PR 3 |
  | 3 | Embedding | tính sẵn, giải thích trong Method | **xong ở PR 2b**: khối riêng 04 "Embedding" — heatmap cosine 19 × 19 bài (cách "whole") + 5 đoạn gần nhất của 1 đoạn ở cách chia đang chọn (Thy D1); cùng thang màu amber với heatmap giờ đăng `/analytics` |
  | 4 | Vector DB | không có, có chủ đích (ADR-0037 D3: điểm tính sẵn trong 1 file + chỉ mục BM25 trong trình duyệt) | — (bản đồ nói rõ) |
  | 7 | Pre-retrieval | **xong ở RAG PR 3a**: khối riêng 06 (Thy chọn 2026-11-27) — 7 lựa chọn dùng chung state với khối kết quả, liệt kê đúng các câu con bước tìm nhận (tiếng Anh trước, chữ gốc dưới), gộp RRF; dense của câu biến đổi ở file định dạng 3 | ô gõ tự do → PR 3b; `self_query`, `route` của chuẩn không có trong ADR-0037 D7 |
  | 8 | Retrieval | BM25 / dense / hybrid RRF | **xong ở RAG PR 4a commit 1**: weighted / DBSF + thanh kéo α (chỉ khi Hybrid), lọc metadata là lựa chọn đầu của khối 07 (Thy chọn 2026-12-09); `parent_document`, `sentence_window`, `multi_hop` không có trong ADR |
  | 9 | Post-retrieval | rerank cross-encoder / Haiku | **commit 2 RAG PR 4a**: khối riêng 08 (Thy chọn 2026-12-09 tách theo bước) — rerank + thanh kéo N / K, danh sách cuối ghi hạng trước rerank + mũi tên; lọc metadata ở khối 07 (commit 1); **commit 3**: lọc Haiku, lọc gần trùng, MMR cùng khối 08 theo thứ tự pipeline. Nén context, sắp xếp context không có trong ADR |
  | 10–11 | Prompt, Generation | không có, có chủ đích (ADR-0001, ADR-0037 D4: cổng F đóng) | — (bản đồ nói rõ) |

  Thứ tự PR 2–4 ở bảng trên (gợi ý của Claude, không phải ràng buộc kỹ thuật) thay thứ tự cũ trong bảng "Dòng hợp đồng"
  bên dưới; **nguồn đúng cho việc nào thuộc PR nào là mục *Ngoài* của thẻ phạm vi trong `docs/status.md`** (kể cả k1 / b,
  thanh kéo N, "filtered out at" mà bảng trên không nhắc): PR 2 = Indexing đủ bước, PR 3 = Pre-retrieval + ô gõ, PR 4 = Post-retrieval đủ + A/B.
- **Khối 02 "Load the content units" (thêm sau, Thy chọn phương án A trong 3, 2026-11-12):** nguồn (Threads API →
  SQLite mỗi 4 giờ, demo đọc bản sao đóng băng), cách ghép content unit (theo liên kết "replied to" về post mở đầu; bình
  luận người khác và câu trả lời của tác giả cho họ bị loại), mốc đóng băng 20 → 19 (khoá id + độ dài + SHA-256,
  `live-check` trước mỗi lần publish), chỉ chữ, giữ hoa thường + dấu, emoji riêng Threads → `[emoji]`; Key numbers 19
  bài / 44 post viết tiếp trên 63 post / trung vị 1.277 ký tự (IQR 996–1.546, n = 19 — đo lại bằng Python 2026-11-12);
  chọn 1 bài xem tách theo từng post (bản dịch của đoạn cách chia "post": 19/19 bài trùng khít vị trí post).
  **Lý do:** Thy kiểm trang bản 3 khối, thấy thiếu bước Loading — bước đầu của pipeline trong repo mẫu
  (vietnh1009/RAG-pipeline-visualizer: Indexing = Loader → Chunking → Embedding → Vector DB). Bản thu hẹp đầu tiên
  Claude đề xuất đã cắt bước này mà không nêu riêng trong danh sách cắt (lỗi của Claude). Phương án đã cân nhắc: B
  dựng lại đủ 2 giai đoạn như repo mẫu (~4–5 giờ, khó kịp trong ngày) → PR sau; C lên web không có Loading → trang
  công khai thiếu bước đầu. Thêm Loading làm PR 1 to ra ~1,5–2 giờ.
- Khối 03 "Pick a question": 10 câu hỏi cố định, nhãn "Fixed questions · precomputed"; câu hỏi tiếng Anh, chữ gốc, câu
  đó kiểm điều gì, đáp án chốt trước.
- Khối 04 "Where the answer lands": 7 cách chia đoạn (mỗi cách 1 câu giải thích + số đoạn); cách tìm BM25 / dense /
  hybrid (trộn bằng RRF); rerank none / cross-encoder / Haiku. Các thông số còn lại giữ mặc định của `DEFAULT_PIPELINE`:
  không biến đổi câu hỏi, câu ngữ cảnh tắt, lọc và MMR tắt, top-N = 20, top-K = 10, k1 = 1,2, b = 0,75 (ghi nguồn).
  Câu trả lời = hạng đáp án đúng (định nghĩa ADR-0038, khoảng hạng khi hoà, "outside top K", câu 10 không có đáp án);
  Key numbers; danh sách top-K (nhóm hoà vắt mốc K hiện cả nhóm) + chú giải nhãn; Method mở sẵn (công thức BM25,
  cosine, RRF; cross-encoder; thang Haiku 0–3; luật hoà).
- Khối 05 "What this demo is, and is not": "minh hoạ cơ chế, không phải đánh giá" kèm n; số cặp ngoài đáp án Haiku chấm ≥ 2 kèm mẫu số (43 / 4.280 cặp, 0 cặp điểm 3 — đo lại 2026-11-12 bằng
  `non_gold_kept`); ghi chú bản dịch máy; dòng ghi công repo mẫu; model + phiên bản prompt.
- **Ký tự `▓` (Thy chọn 2026-11-12):** API Threads trả emoji riêng của Threads thành `▓` (Thy đối chiếu ứng dụng trên
  1 bài; `docs/claude/data-model.md`, bảng field). Trang chỉ lúc hiển thị thay bằng nhãn `[emoji]` + 1 câu ghi chú. Lý
  do: giữ `▓` trông như lỗi font, người đọc không đọc ghi chú sẽ hiểu lầm; ẩn hẳn thì mất dấu câu gốc có emoji. Dữ
  liệu, điểm số không đổi (BM25 bỏ qua ký tự này). Trang khác vẫn hiện `▓` (224 post trong DB) — việc riêng, chưa xếp.

**Lý do (vì sao đổi quyết định 2026-11-09).**
- 2026-11-09 Thy chọn "trang bản đầu đủ phạm vi ADR-0037" (mọi bước, A/B, ô gõ tự do), dù Claude đã đề xuất bản gọn.
  Cùng ngày, mục tiêu đặt ra là "lên web ngay". Hai mục tiêu kéo ngược nhau: bản đủ cần đặc tả xếp hạng cho mọi bước
  (ADR-0041: 25 vòng consistency-auditor, 24 vòng code-reviewer), rồi engine cho mọi bước, rồi một trang 12–13 khối.
- Đo 2026-11-11 / 12: nhánh có 16 commit trên `main`, từ commit ADR-0037 đầu tiên (2026-11-05) chưa phần nào lên web.
  Ước lượng tới khi bản đủ lên web: 7–11 phiên (2026-11-10), còn 5–7 phiên (2026-11-11) — báo con số nhưng không có
  mốc buộc hỏi lại phạm vi.
- 2026-11-12, bản phác bố cục bản đủ lệch sổ luật `design-system.md` §3b ở 6 chỗ (Method thu gọn trên trang app; dải
  "STAGE" không có vai; dòng đoạn thiếu dòng "original language"; nhãn thiếu chú giải — N3; cột điểm trần — N1; 2 cột
  chữ A/B cạnh nhau — L5) và cần thêm 4 vai mới. Mỗi phần tử mới là một chỗ có thể lệch phong cách giữa các trang.
- Bản đầu thu hẹp lên được trong một ngày. Nó chỉ dùng component đã qua máy đo `ux-shots.mjs` + `ux-reviewer` trên
  3 trang hiện có, nên thống nhất trình bày có sẵn từ cách dựng, không phụ thuộc việc tự đọc luật.
- Không phải làm lại gì: engine TypeScript cho mọi bước đã xong và có test (ảnh chụp hồi quy khớp Bối cảnh ADR-0041).
  Phần hoãn chỉ là giao diện.

**Vì sao ghi ở đây mà không mở ADR mới (Thy chọn phương án A trong 2, 2026-11-12).**
- Đây là thứ tự giao, không phải quyết định kiến trúc / methodology / metric — 3 loại `CLAUDE.md` bắt ghi ADR. File
  này là chỗ đã dùng để ghi "chỗ trang lệch hợp đồng đã biết".
- Phương án B (ADR-0042 qua `/record-decision`) cần consistency-auditor sạch trước commit (ADR-0015): ước 1–2 giờ
  (ADR-0040 mất 2 vòng, ADR-0041 mất 25), cạnh tranh với mục tiêu lên web trong ngày.
- **Cái giá của A, ghi để không ai hiểu sai:** gạch đầu dòng đầu tiên của mục "Bối cảnh" trong ADR-0041 viết "Trang
  `/rag-pipeline` bản đầu (Thy chốt 2026-11-09: đủ phạm vi ADR-0037) có mọi bước". Câu đó **sai với bản đầu thực tế**
  từ PR 1 tới khi PR 4 merge; ADR Accepted không được sửa để đổi ý, nên lời giải thích nằm ở đây. Người chỉ đọc bộ
  ADR sẽ không thấy việc giao theo đợt.

**Dòng hợp đồng (`ui-contract.md`) chưa đáp ứng đủ ở bản đầu → PR làm.**

| Dòng | Bản đầu | Phần còn lại → PR |
|---|---|---|
| `UI-0037-rag-pipeline-page` | tên trang, route, tab; hạng đáp án đúng; dòng ghi công; câu về bài bị xoá | mỗi bước một khối Indexing → Query, hạng ở từng bước, số đoạn bị lọc, mũi tên đổi hạng, A/B → mỗi PR thêm khối cho bước của nó; A/B + mũi tên + bảng hạng qua từng bước → PR 4 |
| `UI-0037-free-query-bm25-only` | chưa có ô gõ | PR 2 |
| `UI-0037-explain-every-step` | đủ cho các bước có trên trang | mỗi PR giải thích bước nó thêm |
| `UI-0038-bm25-controls` | k1 / b mặc định, có nguồn | 2 thanh kéo → PR 2 |
| `UI-0038-gold-definition` | đủ, trừ 2 phần bên phải | "filtered out at" → PR 3; phán quyết A/B → PR 4 |
| `UI-0039-chunking-options` | 7 cách chia | **xong ở PR 2b**: công tắc câu ngữ cảnh ở khối Chunking + khối kết quả (cùng một state); ở "No chunking" thay bằng một câu vì sao; khối kết quả hiện "in progress" (Dense) và "in progress — showing BM25 only" (Hybrid) theo ADR-0041 Luật chung 8; điểm dense của đoạn kèm câu ngữ cảnh → PR 3 |
| `UI-0041-stable-rerank-ties` | rerank top-N = 20 cố định, nhãn "not reranked", keep / drop | thanh kéo N → PR 3 |
| `UI-0041-step-order` | thứ tự bước đúng (engine), lọc và MMR tắt | khối từng bước, câu về lọc gần trùng, MMR → PR 3 |
| `UI-0041-metadata-filter` | chưa có | **xong ở RAG PR 4a commit 1**: 3 trường chọn nhiều (topic + số bài, tháng + số bài, phần của thread), ghi chú luật OR / AND, mốc ảnh chụp topic, 2 tháng nói thật, số đoạn vắt qua 2 phần, số đoạn bộ lọc giữ / bỏ, "no passages left after: metadata filter" |
| trộn weighted / DBSF (`UI-0041-step-order`) | chỉ RRF | **xong ở RAG PR 4a commit 1**: bộ chọn cách trộn + α, nhãn điểm theo cách trộn, Method có công thức, Limits có số đo 2026-12-09 |
| `UI-0040-honest-data-notes` | số cặp ngoài đáp án + mẫu số, ghi chú bản dịch | **xong ở PR 2a**: 2 ví dụ thật (câu 2 · đoạn 55 trả lời một phần, câu 7 · đoạn 52 Haiku chấm nhầm — Claude đọc đủ 43 cặp 2026-11-25 rồi chọn, Thy duyệt chữ; `honestExamples` bỏ ví dụ không còn đúng với file đang chạy); mẫu số đổi thành số cặp ngoài đáp án (đo 2026-11-25: 4.012 trong 4.280) |
| tô sáng chỗ khớp (ADR-0037 D4) | chưa có | **xong ở PR 3b commit 3** (2026-12-08): từ BM25 khớp được tô trong chữ gốc của đoạn và trong câu ngữ cảnh gốc; chi tiết ở mục PR 3b |
| bảng thuật ngữ riêng của trang (luật dashboard: thuật ngữ định nghĩa tại chỗ hoặc bảng thuật ngữ) | định nghĩa tại chỗ: RAG + passage ở đầu trang, mỗi phương pháp trong Method | **xong ở PR 2a**: khối 06 "Terms used on this page" (4 nhóm, 17 mục), nhãn Key numbers link `#term-*`; markup chung với khối 06 của `/topics` qua `TermGroups` (`src/dashboard/src/components/TermGlossary.tsx`) |

Đáp ứng đủ ở bản đầu: `UI-0037-static-precomputed` (nhãn "Fixed questions · precomputed"; 2 loại kết quả LLM trang
hiện — dòng dịch và điểm Haiku khi rerank bằng Haiku — đều ghi model + phiên bản prompt trên từng dòng; câu ngữ cảnh và
câu hỏi biến đổi có trong file nhưng bản đầu chưa hiện, Method khối About nói rõ — từ PR 2b câu ngữ cảnh hiện khi bật
công tắc, cũng ghi model + phiên bản prompt), `UI-0038-tied-rank`.

**Xem lại khi.** (1) Bắt đầu PR 2: Thy xác nhận lại thứ tự PR 2 → 4 (gợi ý của Claude, không phải ràng buộc kỹ thuật;
đổi thứ tự không tốn thêm vì engine đã đủ — trừ phần dense / hybrid của bước 7 (câu biến đổi) và của câu ngữ cảnh ở bước 2: cả hai cần tính điểm dense rồi publish lại file demo trước, đúng 2 mục của `provenance.pending`). (2) PR 4 merge: trang đạt trang đích, câu Bối cảnh ADR-0041 đúng trở lại
→ đóng mục này. (3) Nếu Thy muốn bộ ADR tự đứng được cho người đọc portfolio: chạy `/record-decision` ghi lại đúng
nội dung mục này.

### Landing dẫn tới `/rag-pipeline` (Thy chọn 2026-11-12)

- Lớp 03 "Search" giữ `next` (ADR-0037 khung đầu: knowledge base thật chưa làm), thêm 1 câu + link: "The retrieval
  steps can already be tried in a separate demo on a frozen set of content units: it ranks source passages and writes
  no answer. Open the RAG pipeline demo" (`src/dashboard/src/components/LandingSolution.tsx`, prop `extra` của `Layer`).
- Khối CTA cuối thêm nút thứ ba "Try the RAG pipeline demo" → `/rag-pipeline`, cùng kiểu nút phụ "Explore all topics".
- **Lý do:** trang demo đã live nhưng landing không có đường dẫn tới nó (Thy hỏi 2026-11-12). Phương án đã cân nhắc: chỉ
  câu ở lớp 03 (ít chữ hơn, kém nổi với người xem portfolio); không sửa landing (theo quy tắc "landing chỉ sửa khi sai kỹ
  thuật" — landing không sai, nhưng trang demo không ai tìm thấy). Đây là lời hứa mới → `/promise-audit` đo lại sau merge.

### Landing nói rõ kênh nào + định vị sản phẩm AI (Thy duyệt chữ 2026-11-20; `copy-reviewer` 3 lượt, `ux-reviewer` 2 lượt)

Thy hỏi 2026-11-19: landing không chỗ nào nói dữ liệu là của ai, kênh gì, nội dung gì. Bản cũ chỉ có `@thydilammuon`
dạng chữ trần ở Problem + About, pill tài khoản ở topbar app là nút giả (mũi tên thả xuống không mở gì).

- **Eyebrow trên H1**: "AN AI PRODUCT · NLP ANALYTICS + RAG PIPELINE VISUALIZER". H1 giữ tagline (ADR-0009).
- **Pitch 2 đoạn** (đoạn 1 = ý tưởng sản phẩm, đoạn 2 = công nghệ; Thy: cô đọng, tách dòng):
  - "Unthreaded is an AI product that reads @thydilammuon, Thy's Threads channel for Vietnamese students and workers in
    France, and ranks content units by engagement rate within the channel."
  - "An NLP pipeline finds topics in the Vietnamese text by meaning. A RAG pipeline visualizer shows which passages each
    search setup ranks first for a fixed question."
- **Dòng định nghĩa content unit** dưới pitch: chữ `text-muted`, cụm in đậm `text-secondary` — lớp phụ, không lấn pitch
  (Thy 2026-11-20).
- **Tên kênh = link** tới `https://www.threads.com/@thydilammuon` (tab mới) ở hero, Problem, tiêu đề About, và pill +
  avatar ở topbar app (một link, mũi tên ↗, chữ ẩn "on Threads (opens in a new tab)"). Một nguồn URL:
  `src/dashboard/src/components/ChannelLink.tsx:7#CHANNEL_URL`.
- **Meta description**: "An AI product built on one real Threads channel, @thydilammuon: NLP topic analytics and a RAG
  pipeline visualizer, statistics first."
- **Bề rộng**: pitch + định nghĩa chung khung 880px (nới X8 — design-system §3b, Thy 2026-11-20).

**Lý do chọn chữ.** `copy-reviewer` lượt 1 chặn 3 câu nói quá: gán việc xếp hạng cho NLP (xếp hạng là thống kê
engagement rate); ngụ ý mọi content unit có topic (HDBSCAN để một phần content unit là nhiễu, không thuộc topic nào); "finds the
passages that answer it" (demo chỉ xếp hạng đoạn, không viết câu trả lời). Lượt 2 chặn "ranks each content unit" (có
content unit chưa có views nên không được xếp) → "ranks content units". Phương án bị bác: "A case study on one real
Threads channel" (Thy: chưa đủ mạnh, cần định vị sản phẩm AI).

**Xem lại khi.** (1) Có tên miền riêng hoặc đổi tên kênh Threads: sửa một chỗ `CHANNEL_URL` (`ChannelLink.tsx`), kiểm
link live (200). (2) Chatbot / knowledge base lên (sau cổng chất lượng ADR-0001): eyebrow + đoạn công nghệ của pitch phải
nói thêm phần đó — hiện chỉ "NLP analytics + RAG pipeline visualizer". (3) Pitch hero thêm chữ hoặc đổi cỡ: đo lại bề rộng
dòng (dòng dài nhất ≤ 880px, dòng cuối không < 25% dòng dài nhất) ở 1440 / 1024 / 375 trước khi gửi Thy (X8).

**NIT để sau (không sửa ở PR này).** (1) Meta description kết thúc bằng cụm "statistics first" rời. (2) Trên 375px nút
CTA hero nằm dưới màn hình đầu (pitch 6 + 5 dòng). (3) Chấm xanh trong pill topbar chưa rõ nghĩa — Thy quyết giữ/bỏ.
(4) Trang RAG mang 2 tên ("RAG pipeline visualizer" ở hero, "RAG pipeline demo" ở lớp 03 + CTA cuối) — Thy chọn một
tên. (5) Hero chưa có nút thứ ba tới `/rag-pipeline`. (6) Topic Explorer chưa có định nghĩa content unit ở đầu trang
như Overview / Analytics (ADR-0031 quyết định 2 chỉ áp 2 trang đó) → PR nhỏ riêng ngay sau PR này (Thy chọn 2026-11-20). (7) Link kênh ở hero / Problem / About mở tab mới
nhưng chưa báo cho trình đọc màn hình (chỉ pill topbar có "opens in a new tab") — đưa câu ẩn vào nhánh mặc định của
`ChannelLink`. (8) Eyebrow hero viết class tại chỗ, trùng eyebrow của `PageHeader` → thêm vai `TYPE` riêng. (9) "the
Vietnamese text" — kênh trộn Việt + Pháp; cân nhắc "the mostly Vietnamese text" khi chạm lại hero. (10) Luật máy đề xuất
(lỗi lặp lần 2): tham chiếu dạng khoảng `:a-b#Tên` không tự dời khi code phía trên thêm dòng — `check` nên đòi dòng đầu
khoảng chứa tên neo.

### Định nghĩa content unit ở đầu Topic Explorer + tông nhạt chung (Thy chốt 2026-11-20)

- Topic Explorer in cùng dòng định nghĩa với Overview / Analytics dưới câu hỏi đầu trang (`CONTENT_UNIT` +
  `RATE_DEFINITION`). **Lý do:** Thy hỏi 2026-11-19 vì sao 2 trang có mà Topics không — nguyên nhân: khối 01 "How to read
  this page" của Topics có trước khuôn `PageHeader` của ADR-0031, và ADR-0031 quyết định 2 chỉ áp định nghĩa đầu trang
  cho Overview / Analytics. Khối 01 giữ nguyên câu của nó (Thy chọn: PR nhỏ nhất; ý lặp lại vẫn đúng, khối 01 còn các ý
  riêng). Phương án bị bác: viết lại câu đầu khối 01 (cần thêm vòng duyệt chữ); không thêm lên đầu trang.
- Mọi dòng định nghĩa của `PageHeader` (4 trang app: content unit ở Overview / Analytics / Topics, RAG + passage ở RAG
  pipeline — Thy chọn RAG nhạt luôn cho một vai một kiểu) + hero landing dùng một tông `DEFINITION_TONE` (`typeScale.ts`): chữ text-muted
  `#6b7280`, cụm in đậm text-secondary `#4b5563`. **Lý do:** Thy 2026-11-20 — định nghĩa là thông tin cần biết thêm, không
  được lấn câu hỏi / pitch.
- Câu hỏi + định nghĩa của `PageHeader` đổi `balance` → `pretty`, chung khung 720px (Thy chọn sau khi xem ảnh 2 kiểu).
  **Lý do:** đo 1440px, `balance` làm 2 đoạn rộng khác nhau (/topics câu hỏi 469px, định nghĩa 522px; /analytics 555 vs
  522). Đánh đổi Thy chấp nhận: dòng cuối ngắn — định nghĩa kết bằng "(its first post)." ~99px, câu hỏi /topics kết bằng
  "the rest of the channel?" ~200px. Áp cả câu hỏi + định nghĩa của `/rag-pipeline` (dùng chung `PageHeader`; đo 1440px: câu hỏi 716px, định nghĩa
  714/688/715px + dòng cuối "you choose." 87px).

**Xem lại khi.** (1) Viết lại khối 01 "How to read this page" của Topics: bỏ câu trùng với dòng định nghĩa đầu trang.
(2) Định nghĩa đổi chữ hoặc dài thêm: đo lại dòng cuối (hiện "(its first post)." ~99px) — nếu < 10% dòng dài nhất, cân
nhắc rút câu hoặc đổi khung. (3) Thêm trang app mới dùng `PageHeader` có `definition`: tự nhận tông nhạt + `pretty` —
liệt kê trang đó ở đây và trong `design-system.md`. (4) Firefox hỗ trợ `text-wrap: pretty`: không cần làm gì (hiện ngắt
thường, cùng khung nên lề vẫn thẳng).

**NIT để sau (không sửa ở PR này).** (1) ADR-0031 quyết định 2 vẫn chỉ nêu Overview / Analytics — người đọc ADR không
thấy quyết định 2026-11-20 (ADR Accepted giữ nguyên; nếu muốn bộ ADR tự đứng được → `/record-decision`). (2) Comment trên
`PageHeader` (`AppBlock.tsx`) liệt kê thứ tự thiếu dòng định nghĩa (có từ trước). (3) Bảng màu design-system §2: vai của
`--text-muted` chưa ghi "dòng định nghĩa phụ". (4) Chip mốc dữ liệu (#4b5563) đậm hơn dòng định nghĩa ngay trên nó
(#6b7280). (5) /topics lặp ý định nghĩa ở đầu trang + khối 01 (Thy chọn giữ khối 01). (6) Cỡ chữ dòng định nghĩa: landing
13px (`TYPE.note`), app 15px (`TYPE.body`) — chỉ màu là chung; Thy quyết: ghi ngoại lệ X9 cho hero, hay đưa landing lên
15px (T3). (7) `UI-0031-content-unit-term` nêu `CONTENT_UNIT` mà chưa nêu `RATE_DEFINITION`. (8) Thứ tự import ở
`topics/page.tsx`. (9) Ảnh 375px chụp bằng script tay (ngoài `ux-shots`) có thể bị nút công cụ Next.js che góc trái
dưới — `ux-shots.mjs` đã ẩn `nextjs-portal`; script tay nên làm giống. (10) Luật làm việc đề xuất: đổi component dùng chung (`PageHeader`, `Section`,
`KeyNumbers`) → grep mọi chỗ gọi và liệt kê đủ trong docs + phép đo (lần này sót `/rag-pipeline`, `code-reviewer` bắt).

### `/rag-pipeline` PR 2b — khối Chunking + Embedding (Thy chốt 2026-11-26; commit `9574bfa`, `d546592`)

**Quyết định Thy (kèm lý do).**
- D1 Embedding = heatmap 19 × 19 bài (cosine cách "whole") + 5 đoạn gần nhất của 1 đoạn ở cách chia đang chọn. Lý do:
  lưới đủ đoạn 102 × 102 = 10.404 ô, ~3px / ô trên điện thoại. Xem lại khi có component ma trận lớn dùng chung.
- D2 một lựa chọn cách chia + công tắc câu ngữ cảnh chung cho khối 03 và khối kết quả (cả 2 khối hiện cùng bộ nút). Lý
  do: 2 lựa chọn riêng dễ khiến người xem đọc đoạn của cách A nhưng kết quả là cách B.
- D3 bảng 7 dòng, không histogram. Lý do: component có sẵn, so 7 cách cạnh nhau, đọc được ở 375px.
- Viền câu ngữ cảnh: xám (ux-reviewer: amber dành cho thứ bấm được + khung ANSWER) — làm ở commit 3.
- "No chunking": giữ ẩn công tắc + một câu vì sao (không thêm `disabled` vào `ToggleGroup` dùng chung).
- Nhóm NIT đáng sửa nhất làm ở commit 3 (cùng file).
- Thy chọn 2026-11-27 (cả hai là phương án Claude khuyên): lối vào bàn phím cho heatmap = nút "Show as table" như
  `/analytics` (dùng lại cách đã có, trình đọc màn hình đọc bảng tốt; phím mũi tên trong lưới = code mới, khác
  `/analytics`) — bảng 171 cặp, cosine cao nhất trước; cột chú giải đứng cạnh lưới chỉ từ ≥ 1280px (`xl`; ở 1024px cột
  chỉ còn ~120px). Xem lại khi: có component ma trận / heatmap dùng chung cho cả 2 trang.

**Số đo (2026-11-26, file demo đang chạy):** semantic median 182 ký tự, ngắn nhất 7 ("Bisous."); 19 đoạn không có câu
ngữ cảnh = đúng 19 đoạn trùng cả bài; cửa sổ cố định 152 chỗ cắt trong bài, 0 chỗ giữa từ; cosine 171 cặp bài
0,235–0,696, median 0,429; mã chunk mọi cách chia = (thứ tự bài mới trước, vị trí trong bài).

**Commit 3 (2026-11-27) đã sửa:** nhóm ưu tiên — câu trả lời "No chunking keeps the 19 content units whole…"
(`chunkingAnswer`); ghi chú "Passages ranked" theo bộ tìm thật sự xếp (`rankedNote(rankedBy(…))`); 3 bảng của trang
dùng chung `DataTable` (`table-fixed` + `colgroup`, mọi ô `px-3`, không hover, số màu primary — đo: bề rộng cột không
đổi khi đổi dòng chọn ở 1024 và 1280); heatmap "Show as table" + `xl`. Kèm (cùng hàm / cùng dòng): `unitPassagesNote`
"Kept whole with No chunking", số ít "1 of 3 passages has"; "1 of the N passages is a whole content unit"; "Point at a
cell" chỉ còn 1 lần; Glossary tách "Embedding, cosine similarity" (đoạn–đoạn) khỏi "Dense similarity" (câu hỏi–đoạn).
Luật máy cho lỗi lặp lần 2: `ADR0039-every-passage-context` (bắt "each [passage] with its context sentence"; ca miss là
câu đúng của `CONTEXT_SHOWN.on`); dữ liệu "context null ⇔ đoạn = cả bài" đã có test ở bước dựng
(`tests/rag_demo/test_demo_file.py#test_whole_unit_chunks_carry_a_translation_but_no_context`). Loader: Key number thứ 4
"Characters in all" (25.037, đo lại bằng Python) + bảng 19 bài (#, tháng, số post, số ký tự, topic EN; dòng đang xem
ghi "selected").

**NIT chưa sửa (review vòng 1–2 của 2 commit; PR chạm file sau):**
- *Chữ khối 03:* `CONTEXT_SHOWN.on` một câu 3 ý; nhãn công tắc "indexed" khó với người không chuyên; "short passages are
  shown as they are" → "kept as they are, not merged or dropped"; Key number "Passages with a context sentence" khi công
  tắc Off dễ hiểu là đang dùng; ghi chú "Unicode code points" nên ở Method; Method Lengths in khoảng nhưng công thức định
  nghĩa IQR là độ rộng (thêm câu như `/analytics`); "about 12%" (thật 11,4–13,3%); Method Context sentence 5 mệnh đề +
  "language of the post" → "content unit"; nhãn chữ gốc câu ngữ cảnh "(what BM25 searches)" → "with the passage";
  `unitPassagesNote` "Cut with … stays one passage"; nhánh "partial" gần như không chạy.
- *Chữ khối 04:* purpose "the similarity that dense retrieval ranks by" (cùng thước đo, khác cặp: đoạn–đoạn vs câu
  hỏi–đoạn); câu trả lời dồn 3 số trùng Key numbers; "a list of numbers in which texts … point" sai chủ ngữ; "Unclustered"
  trơ; "Point at a cell" không hợp điện thoại; "every
  question" (chỉ 10 câu gốc, chưa có câu biến đổi); đường chéo "stays grey" nhưng trông trắng; Limits nên nói vector của
  chữ gốc (không phải bản dịch), "(a design choice)" đặt sai chỗ, hàng xếp theo ngày không theo topic; nhãn cột "1…19" vs
  hàng "#1…#19", nút "P3" vs "passage 3 of 5"; câu hoà "Equal cosines keep …" diễn đạt lại.
- *Khác:* bước 2 bản đồ pipeline một câu 4 ý; ghi chú giai đoạn Indexing thiếu "dựng lại khi bật / tắt câu ngữ cảnh";
  công thức BM25 chưa nói |d| gồm câu ngữ cảnh khi bật; 2 `ToggleGroup` trùng
  `aria-label` ("Chunking", "Context sentence") ở 2 khối; comment cũ "5 khối", "Method khối 04"; "block 03 / 05" trong câu
  dẫn nên là link; bảng 7 cách ở 375 cuộn ngang không có dấu hiệu; nhãn hàng heatmap trôi khi cuộn ngang ở 375 (sticky);
  `heatBackground` chép công thức `color-mix` của `PostingTimeHeatmap` (nên export helper); dòng láng giềng chép lưới của
  `PassageRow` (tách layout chung); nút "Show as table" chép class của `PostingTimeHeatmap` (nên thành component chung
— đổi component dùng chung thì chạm cả `/analytics`); bảng 19 bài ở 375 dòng cao lệch nhau khi tên topic xuống dòng; "#n" suy từ mã chunk "whole" — nên khoá bằng test / `parseDemoFile`; fixture test cách
  "whole" có câu ngữ cảnh (trái bất biến); test `cosineSpread` chưa có ca hoà ở 2 đầu; `ux-shots` báo nhầm L2 cho ô trong
  khung cuộn ngang + chưa chụp trạng thái tương tác.

**NIT review commit 3 (vòng 1, 2026-11-27: code + ux + copy đều 0 chặn; PR chạm file sau):**
- *UX:* bảng 171 cặp ở 375 đẩy cột Cosine ra ngoài khung (`minWidth` 480 → ~320, hoặc cột Cosine lên trước); bảng 19 bài
  ở 375 giấu "Characters" + "Topic (English)", hàng topic dài trông như hàng trống; 2 mật độ hàng trong một trang
  (`compact` py-1.5 vs py-3; `/topics` py-2) → một mật độ; heatmap 1024–1279px: lưới 910px cao ~900px, dòng đọc cặp rơi
  ngoài màn hình → **đã sửa ở commit 3** (Thy chọn 2026-11-27, sau khi hỏi heatmap là gì: lưới tối đa 760px ở mọi khổ,
  chú giải vẫn chỉ đứng cạnh lưới từ ≥ 1280px). Review vòng 2 (ux + code, 0 chặn) thêm NIT: ở 1150–1279px bên phải lưới
  trống tới 405px (35%; chú giải 374px đã vừa từ ~1150px) — Thy chọn 2026-11-27: **giữ `xl` 1280px** (khổ 1150–1279 ít gặp, dòng đọc cặp vẫn ngay dưới lưới; cột 270–370px ở mốc 1152 làm dòng đọc xuống 2–3 dòng);
  `ux-shots` gộp key L2 theo class (4 khung cuộn khác nhau ở 375 đếm là 1) và ảnh khối chụp cột sticky ở đáy lưới; mục
  "đã sửa" nằm giữa danh sách "PR chạm file sau" dễ đọc nhầm (tách gạch đầu dòng khi chạm file); ghi chú BM25 khi xếp đủ 100% (19/19 ở No chunking)
  vẫn "leaves out"; nút "Show as table" không đổi nhãn khi mở (như `/analytics`); `DataTable` nên lên `AppBlock` khi trang
  khác cần bảng; máy đo: trạng thái `expanded` của `ux-shots.mjs` không mở `<details>` → bảng sau "Show as table" chưa
  được máy chấm.
- *Chữ:* "Unclustered" chưa định nghĩa trong 2 bảng (9/19 bài) — (a) thêm định nghĩa (copy khuyên ở PR này hoặc sau), (b)
  vài chữ đầu bản dịch đoạn mở đầu làm ngữ cảnh tiếng Anh — Thy chọn 2026-11-27: **(a)**, ở PR chạm file sau (rẻ,
  không đổi dữ liệu; (b) làm bảng dài hơn và bản dịch máy có thể sót tiếng Việt); "Characters in all" vs "in total" (đổi
  thì đổi cả "posts in all"); ghi chú "which chunking then cuts" sai với No chunking → "that chunking turns into
  passages"; ghi chú bảng 19 bài lặp "month of the opening post, Paris time"; "Pick a content unit…" lặp ý 3 lần; "Kept
  whole with No chunking" gượng → "No chunking: this content unit is one passage."; "Cut with Fixed 300. This content unit
  stays one passage" tự mâu thuẫn → "Fixed 300 leaves this content unit whole, as one passage, …"; "Cut with One per post"
  vấp; `rankedNote` Hybrid "BM25 adds to those" thiếu tân ngữ; "the table below lists every pair" khi bảng đang đóng →
  "or open “Show as table” below"; Glossary cosine "higher means closer in meaning" nói mạnh hơn "relative measure"; ghi
  chú bảng 19 bài thiếu "(Unicode code points)"; `rankedNote` "every passage" sẽ sai khi PR 4 thêm bước lọc.
- *Code:* test `rankedNote` ca Hybrid chỉ kiểm `startswith` → so nguyên văn; regex `ADR0039-every-passage-context` chưa
  bắt "every passage with…", "each passage, with…", "each passage shows its…"; `chunkingAnswer` in `units` số trần,
  còn lại `toLocaleString`; `cosinePairs` `if (k < values.length)` lặng lẽ cắt (parse đã chặn → bỏ hoặc ném lỗi); không
  còn link `#term-dense` nào; nhánh chết `unitPassagesNote("whole", true, …)` và `withSentence === total === 1`.

**Lỗi reviewer bắt lần 2 → luật máy / test (quy tắc Thy 2026-11-12), đề xuất cho commit 3:** câu "mỗi / mọi đoạn có câu
ngữ cảnh" (bắt ở vòng 1 lẫn vòng 2 của commit 1) → test dữ liệu "`context` null ⇔ đoạn = cả bài" trong `tests/rag_demo/`
+ luật `[[forbid]]` cho cụm "each passage with its context sentence" kèm ca miss là câu đúng ("every passage that is not
a whole content unit").

### `/rag-pipeline` PR 3a — file demo định dạng 3 + Pre-retrieval (thẻ Thy duyệt 2026-11-27)

**Quyết định Thy 2026-11-27 (đều phương án Claude khuyên):** tách PR 3 thành 3a (dense còn chờ + khối Pre-retrieval +
bỏ "in progress") và 3b (ô gõ tự do + k1 / b + tô sáng) — lý do: mỗi PR ~3 commit, không chạm dây báo động; cho gọi
OpenAI + publish Blob; khối riêng 06 Pre-retrieval (đúng thứ tự bước của repo mẫu, như PR 2b tách Chunking / Embedding).
Thứ tự bắt buộc (ràng buộc kỹ thuật, code-reviewer bắt 2026-11-27; Claude từng nói sai "thứ tự nào cũng được"): merge →
Vercel triển khai xong → publish, vì trang đang live chỉ đọc file định dạng 2.

**Commit 1 (file định dạng 3 + bộ đọc / engine):** review vòng 1 code 1 chặn (test chưa khoá nối mảng điểm của từng
cách biến đổi → test `WIRING` 7 biến đổi × công tắc, đột biến tay 4 kiểu đều đỏ) + auditor ADR-0041 5 câu docs thành
sai do chính commit (Claude xếp lên chặn, sửa); vòng 2 code + auditor 0 chặn.

**NIT chưa sửa (PR chạm file sau):**
- *Code:* docstring `context_text` trỏ `chunkTexts` ở dòng 77 của `retrieve.ts` (thật 78) — bắt 2 lần (vòng 1 + 2) → **đề xuất luật
  máy:** mở rộng `check_ref_anchors` (`scripts/consistency/check.py`, hiện chỉ quét `.md`) sang comment / docstring trong
  `src/`, `scripts/`, `tests/`, hoặc ghi ADR-0033 rằng code comment ngoài phạm vi — PR riêng, cần Thy duyệt;
  `build_demo` thiếu vector chữ sau Haiku vẫn báo "chạy lệnh embed" (nên "embed-pending"); `run_embed_pending` gọi
  `all_chunks` ngoài `try` (cache thiếu vector câu → traceback thay câu dễ đọc); docstring `pending_texts` nói "một nguồn
  cho `build_demo`" (thật: `run_assemble` gọi, `build_demo` dùng cùng 2 hàm phụ); `rounding_ties.transform_dense` đếm cả
  mảng `context` ở cách "whole" (trang không đọc) và câu con trùng chữ 2 lần — định nghĩa số đo; test Python
  `transform_dense` không assert hyde / step_back, vector "b" / "c" / "f" trùng nhau.
- *Docs:* ADR-0041 dòng ~81 "Dense … chưa có nên chưa đo" (mục đo 2026-11-08 / 09, đọc như lịch sử) nên thêm "(định dạng
  1–2; đã đo ở Xem lại 2)"; tiêu đề Luật chung 8 có thể thêm "(định dạng 2)"; "Xem lại 3" (đo lại hoà chạm đáp án ở RRF,
  `data/rag_demo/measure/rrf_ties.mjs`) — **hứa làm trong RAG PR 3a**, commit 2 hoặc 3.
- *Commit 2 (đã thoả thuận):* chữ "in progress" / "not computed yet" ở `ragPage.ts`, `RagPipelineView.tsx`,
  `docs/claude/architecture.md`, dòng `UI-0041-*` của `ui-contract.md`.

**Commit 2 (chữ trang theo file đang đọc + đo lại hoà RRF):** review vòng 1 — code 2 chặn (chú giải ¶ + nhãn chữ gốc
câu ngữ cảnh nói "BM25" khi chọn Dense; Method khối 04 hứa câu ngữ cảnh cho mọi đoạn — lần 3 của lỗi này → nới luật
`ADR0039-every-passage-context` sang "every"), ux 1 chặn (trùng chú giải ¶), copy + auditor ADR-0041 0 chặn. Sửa: một
câu chung cho mọi bộ tìm (`CONTEXT_LEGEND`, `CONTEXT_ORIGINAL_LABEL`), `embeddingMethodText`, test viết cứng chữ.

**NIT commit 2 (PR chạm file sau):**
- *Chữ (copy, Thy chọn câu cuối):* ý "dense cũng dùng câu ngữ cảnh" có 4 động từ khác nhau (indexes / reads / searches /
  uses) — copy khuyên một cách nói "read … as one text" ở cả 4 chỗ; câu công tắc bản định dạng 2 "each passage is
  searched together…" rồi "Only BM25 uses it" lệch một nhịp; mệnh đề "that places…" tách khỏi danh từ; Method khối 03
  "together … together"; Method Dense "a passage's vector is that of…" vòng + không nêu ngoại lệ đoạn trùng cả bài;
  thuật ngữ "BM25 and dense similarity search…" dễ đọc thành danh từ ghép; bước 7 bản đồ bỏ ý "BM25 can already search
  with them" (copy khuyên giữ lại — đúng với cả 2 định dạng).
- *UX / code:* dòng "What to know" khối 03 "BM25 searches each passage together with it" chưa nhắc dense (đúng, lệch
  câu công tắc ngay trên); chưa test nào bắt đảo nhánh `pending.context ? A : B` còn nằm trong `RagPipelineView.tsx`
  (chuyển vào `ragPage.ts` thành hàm nhận `Pending`); `ux-shots` chỉ chụp trạng thái mặc định → đề xuất danh sách trạng
  thái riêng cho mỗi trang (VD /rag-pipeline: câu ngữ cảnh On × BM25 / Dense / Hybrid); `ui-contract.md`
  UI-0041-step-order "dense trần cần phần còn chờ" chưa chú "(định dạng 2)" như "hybrid rơi về BM25".
- *ADR-0041 "Xem lại khi 3":* lý do "0–3 / 63 ô" của quyết định 2026-11-10 nay đứng cạnh số mới (cao nhất 6 / 63) —
  **chờ Thy chốt giữ / đổi cách hiện khoảng hạng**; câu "Đo lại (cùng script)" nay có 2 script, đều gitignored (clone
  công khai không chạy lại được).
- *Vòng 2–3 (code 1 chặn ở vòng 2 → sửa; vòng 3 0 chặn; ux PASS; copy 0 chặn):* Method "Dense similarity" (bản định
  dạng 3) từng hứa câu ngữ cảnh cho mọi đoạn — **lần 4** của cùng lỗi, regex `ADR0039-every-passage-context` không bắt
  được cách viết mới → đề xuất luật theo cấu trúc: mọi chữ trang nói tới "context sentence" đi qua hàm / hằng của
  `ragPage.ts` có test (chờ Thy chọn); chữ (copy): chú giải "when the context sentence is on" → "when the
  context-sentence switch is on", có thể thêm "(the rerankers read the passage alone)", "a whole" → "the whole" cho
  thống nhất, `embeddingMethodText` "joined to that sentence" lơ lửng + ngoặc "(rewrites, sub-questions, the HyDE
  answer)" thiếu expand / step-back và "to search with" khi trang chưa tìm bằng câu biến đổi, thuật ngữ "BM25 and dense
  similarity search…" → "both read…"; nhãn chữ gốc ở 375 ngắt giữa ngoặc (có thể rút "(searched with the passage)");
  test nhãn chỉ kiểm hằng, không kiểm component + "dense" phân biệt hoa thường; comment `test_consistency.py` còn nhắc
  `CONTEXT_SHOWN.on` (đã xoá); comment code `RagPipelineView.tsx` trỏ `_context_of` ở dòng 266 của `demo_file.py`
  (thật 311, lệch từ commit 1; `ref_anchor` không quét comment code); Method Dense viết cứng tên model thay
  `provenanceText`; `embeddingMethodText` chưa test tổ hợp chỉ còn 1 trong 2 phần chờ (không xảy ra với định dạng 2 / 3).

**Commit 3 (khối 06 Pre-retrieval + gom chữ câu ngữ cảnh + ADR-0041 giữ khoảng hạng):** review vòng 1 — code 2 chặn,
copy 4, ux 4, auditor 0 chặn nhưng thiếu 2 câu ADR-0041 bắt "trang ghi rõ"; cùng một gốc: thêm trục `transform` làm
câu cố định ở khối khác thành sai ("the question", "every step searches with", nhãn điểm RRF ghi "BM25 score" /
"cosine similarity", ý "Language"). Sửa: `scoreName(…, mergedQueries)` (Thy chọn 2026-11-28 nhãn "BM25 / cosine, merged
over N queries (RRF)"), `rankedNote(ranker, transformed)`, khối 05 2 câu, câu Rewrite / Expand / HyDE đúng dữ liệu,
Limits khối 06 thêm HyDE-BM25 là biến thể + expand chọn sau khi xem hạng + ví dụ Q1 (Thy chọn A: dòng cố định; đo
2026-11-28: mọi câu Haiku viết cho Q1 nói về tiền cọc, trừ step-back).

**NIT commit 3 (PR chạm file sau):**
- *Luật máy đề xuất (code-reviewer):* thêm một trục vào `Settings` → grep mọi chữ chứa danh từ trục đó đổi ("the
  question", "searches with", "original wording"), mỗi chuỗi nhận trục làm tham số hoặc có test; hoặc `[[forbid]]` cho
  "every step searches with" / "share(s) no word with the question" ngoài `ragPage.ts`.
- *Code:* câu "not found … shares no word with the question" (`outcomeText`, `answerSentence`) và "No passage shares a
  word with this question" cùng họ C1 (0 / 840 ô hôm nay); `transformMerges` / `subQueryRows` chép lại `MERGED` /
  `subQueries` của engine (nên export dùng chung); test cấu trúc chỉ quét `contextCopy` + `embeddingMethodText`
  (`CONTEXT_SHOWN.off`, `unitPassagesNote`, "off. With it on…" ngoài phạm vi); "Three other phrasings" viết cứng
  (`check_output` không kiểm số câu con); `transformAnswer` với 1 câu con ra "all written… their lists" (không xảy ra
  với dữ liệu); ô "Written by Claude Haiku" = 0 vẫn kèm "Written in advance…" và không có `term`.
- *Chữ (copy / ux):* câu bản đồ pipeline ≥ 3 vế nên có dấu phẩy Oxford; bước 7 "Rewrites the question… no rewrite" tự
  mâu thuẫn; ghi chú Stage 2 chưa có bước biến đổi; purpose khối 06 "each option" → "the chosen option"; "One ranked
  list, used as it is." lệch khi Hybrid; nhãn "English (written by … with the query…)" mơ hồ; "include_original=False"
  nên nêu `MultiQueryRetriever`; Method bước 3 "one scale" mơ hồ — nên nói điểm khối 07 là điểm gộp; thuật ngữ HyDE nên
  trích Gao et al. 2022 và nói BM25 cũng tìm; Method BM25 "question words" → "query words"; About "Computed in
  advance" chưa nhắc câu Haiku viết × đoạn; `chunkingPoint` "one / it" + "a whole content unit" (số nhiều); mạo từ
  "the / a whole content unit" chưa thống nhất; tên chung "query" / "rewritten query" (copy khuyên); nguồn cho rewrite
  (Ma et al. 2023), step-back, RAG-Fusion chưa có ở khối 06.
- *Docs (auditor):* audit "khối 06 'Terms used on this page'" (nay khối 09); NIT commit 2 "chờ Thy chốt giữ / đổi"
  (đã chốt); dòng `UI-0041-step-order` "lọc gần trùng, MMR → PR 3" (nên PR 4); điều kiện xem lại mới ở ADR-0041 Xem
  lại 3 ("thêm bước / cấu hình mới") Claude viết — Thy xác nhận khi duyệt commit.
- *Vòng 2–3 (vòng 2: code + copy 4 câu sai — khối 05 sai với Expand / Step-back, "terms the posts use", "a clearer
  rewrite" → sửa; ux PASS; vòng 3: code + copy 0 chặn):* câu "Original wording" 3 vế dài (copy: rút còn "the text both
  rerankers score, and the text searched unless the option chosen in block 06 replaces it"); "the queries Claude Haiku
  wrote" bao cả bài HyDE (một bài giả); ý "Language" "an expansion" ≠ nhãn nút "Expand", "on purpose" → "because its
  prompt asks for them"; thuật ngữ "Question rewriting" "Changing the question" lệch Expand / Step-back (chỉ thêm câu),
  "an expansion with related terms" thật là danh sách từ; viết hoa "Expand and Step-back" (khối 05) vs "Expand and
  step-back" (Method khối 06); Method khối 07 chưa có câu trỏ công thức gộp RRF qua câu con (nhãn "(RRF)" ở mỗi dòng);
  nhãn gộp ở 1440 chiếm 3 dòng trong cột 96px (có thể tách "merged over N queries (RRF)" thành dòng nhãn riêng);
  "the HyDE post" số ít trong danh sách số nhiều; `rankedNote` "any of the queries" khi chỉ 1 câu (Rewrite / HyDE);
  thuật ngữ HyDE nên nói rào ("tends to be closer") + trích Gao et al. 2022; câu khối 07 "which shows the rewritten
  queries" sai nhẹ khi No rewrite; **luật máy đề xuất (2 reviewer):** `[[forbid]]` "every step searches with" /
  "share(s) no word with (the|this) question" ngoài `ragPage.ts`, hoặc test so câu khối 05 với `subQueries` của cả 7
  lựa chọn; `ux-shots` thêm lượt chụp có lựa chọn khác mặc định (Expand, Decompose) — Thy chọn khi nào làm.

### `/rag-pipeline` PR 3b — câu hỏi tự gõ + k1 / b + tô sáng chỗ khớp (thẻ Thy duyệt 2026-12-01)

Thẻ *Trong / Ngoài / Xong khi*: `docs/status.md` mục Next 0a. Thy chọn 2026-12-01 (cả 4 qua câu hỏi, 3 theo khuyến
nghị của Claude):
1. **Bước bị tắt với câu tự gõ** (Dense, Hybrid, khối 06, rerank): ẩn nút + một câu lý do, như "No chunking" — lý do: không
   sửa `ToggleGroup` dùng chung mọi trang. **Lệch hợp đồng** `UI-0037-free-query-bm25-only` (cột "Lựa chọn bị tắt vẫn
   hiện, kèm một câu vì sao") — Claude đề xuất trước khi đọc hợp đồng. **Thy đổi 2026-12-01 (hỏi lại sau review commit 1):
   VẪN HIỆN, bấm không được + một câu vì sao**, đúng hợp đồng — cái giá: `ToggleGroup` dùng chung thêm tuỳ chọn
   `disabled` (trang khác không truyền thì không đổi).
2. **Tô sáng**: chỉ tô từ khớp, không bảng điểm góp từng từ (lý do: đủ lời hứa ADR-0037 D4, tránh PR phình; bảng
   "vì sao hạng này" có thể thành PR sau).
3. **k1 / b** ở khối 07 cạnh bộ chọn Retrieval, chỉ hiện khi BM25 tham gia (lý do: kéo là thấy bảng xếp hạng đổi ngay bên
   dưới; trong Method thì xa bảng).
4. **NIT PR 3a**: nhóm liên quan trục mới **và cả nhóm chữ khối 06** (Thy chọn rộng hơn khuyến nghị "chỉ trục mới" →
   ước lượng ~4 commit thay vì ~3).

**Số đo tác động k1 / b (2026-12-01, script `data/rag_demo/measure/k1b_grid.mjs`, engine thật, file định dạng 3)**: mọi
vị trí 2 thanh kéo (61 × 21) × 10 câu × 7 cách chia, BM25 thuần, không biến đổi, câu ngữ cảnh tắt, so với 1,2 / 0,75.
Hạng đáp án (giữa khoảng hạng) đổi ở 4,0 % (recursive 500) → 12,5 % (semantic) số ô có đáp án (11.529 ô mỗi cách), xa
nhất 12 bậc (Q7 semantic, k1 1,9 / b 1: 16 → 4); thứ tự top 5 đổi ở 40,7 % (fixed 500) → 81,5 % (semantic) số ô
(12.810). k1 1,2 → 1,5: thứ tự top 5 giữ ở whole 6, post 3, fixed 300 / 500 7, fixed 800 8, recursive 500 7, semantic 3
trên 10 câu — ADR-0038 ghi 8–9 / 10 vì đo trên đoạn đại diện trước khi có cách chia thật (ADR đã nhận rủi ro này ở mục
"Rủi ro chấp nhận"). Vậy câu trang ghi "thường xếp lại top 5 nhưng ít khi dời đáp án đúng" thay "tác động thường nhỏ"
chung chung; thân ADR không sửa (Accepted) — Thy chọn 2026-12-01 ghi chú ở dòng Trạng thái ADR-0038, số mới ở đây + `ragPage.ts:787#BM25_SLIDER_NOTE`.

**Commit 1 (`0e02b4d`, k1 / b) — review:** vòng 1 auditor 1 chặn (cột kiểm `UI-0038-bm25-controls` còn đòi "tác động
thường nhỏ") + Claude nâng 4 câu lên chặn (nhãn k1 ngược chiều; b chỉ nói "phạt đoạn dài"; "as set above" khi Dense
ẩn thanh kéo; Limits ghi "10 questions" cho mẫu số 9 câu) → sửa; vòng 2: 4 reviewer 0 chặn. Script đo đọc nhầm `r.from`
/ `r.to` (không tồn tại) → khoá thực chất đã là mã chunk; sửa tường minh + ghi số đếm thô, số không đổi.

**NIT commit 1 (PR chạm file sau; Thy xem):**
- *UX:* nút Reset biến mất → focus rơi về `body` (giữ nút `disabled` hoặc đưa focus về thanh k1); nhãn b nhảy 1 ↔ 2 dòng
  khi kéo ở 375 (ô giá trị `min-w-[8ch] text-right`); dòng ký hiệu mono ngắt "k₁ ⏎ = 1.5" (tách `bm25ParamsLine` thành
  phần tử formula riêng); mục Method "BM25 settings k1 and b" dày (2 gạch k1 / b); nhóm thanh kéo chưa có `role="group"`
  + `aria-labelledby`; khối Reranking bị đẩy xuống 52px khi nút Reset hiện.
- *Chữ:* tên lệch "BM25 settings (k1 and b)" ↔ "BM25 settings k1 and b", "k1" ↔ k₁; Limits k1 / b vẫn hiện ở Dense (bọc
  `usesBm25`); số Hybrid chưa ghi (đo 2026-12-01: hạng đáp án đổi 2,4–12 %, top 5 32,8–71,4 %, xa nhất 6 bậc — Thy chọn có
  thêm không); "top 5" ↔ "first 5 passages", mẫu số 12.810 chưa ghi; "4% to 13%" so với 12,5 % thật; "1,281 slider
  positions" là tổ hợp 2 thanh + tính cả vị trí mặc định; "its rank" mơ hồ; "kept from the sliders" → "not used by
  Dense"; "follows … in full" vòng vo; nhãn k1 "how long" gợi điểm dừng (đề xuất "how much repeats of a word count");
  câu dưới thanh kéo lặp "Defaults … the defaults", "shares" mơ hồ, thiếu khoảng 0–3 / 0–1; nhãn nhóm nên có nghĩa thường
  "(how keyword scores are weighed)"; purpose khối 07 chưa nhắc thanh kéo; trộn chính tả Anh / Mỹ (penalised ↔
  visualization); comment code còn nhắc "review vòng 1".
- *Docs:* `docs/status.md` dòng "PR 3 … + k1/b" (mục Next 0) lỗi thời; dòng 579 / 582 mục bản đầu ("2 thanh kéo → PR 2",
  "thanh kéo N → PR 3" nay PR 4).
- *Test / máy:* không test nối state ↔ engine (đảo 2 tham số `bm25Params` khi cả hai ≤ 100 vẫn xanh); `data/` không bị
  gitignore toàn bộ → ux-reviewer để ảnh ở `data/ux-review-tmp/` suýt bị stage (sửa `.gitignore` hoặc chỉ dẫn agent).
  Luật đề xuất: script đo có số lên trang ghi tử / mẫu thô (đã làm cho `k1b_grid.mjs`); khoảng "x % to y %" có test từ số
  đếm thô.

**Commit 2 (câu hỏi tự gõ) — review (chạm trần 3 vòng, Thy cho vòng 4 hẹp 2026-12-01):** vòng 1 copy 1 chặn ("English
line" ở câu tự gõ) + Claude nâng 4 (luật `ADR0037-searched-text` từng miễn `ragPage.ts` — đúng file nguồn lỗi; chữ gõ đi
qua `rich()`; placeholder mời gõ tiếng Anh; nút tắt quá giống nút thường) → sửa; vòng 2 code + copy 1 chặn (Limits quên câu
ngữ cảnh — `chunkTexts` nối câu Haiku viết) → sửa + test; vòng 3 code + copy 1 chặn (cùng dòng: "an English question
matches only English words…" sai — câu không dấu so với chỉ mục bỏ dấu, "can I get a visa" ra 23 đoạn ở recursive 500 qua
can / i / a ↔ cần / à, đo 2026-12-01). **Thy chọn 2026-12-01:** B — bỏ câu tóm tắt "khớp gì", chỉ giữ "BM25 đọc gì" (lý
do: 3 vòng vấp cùng một câu tóm tắt cơ chế 2 nhánh dấu; Method đã có luật dấu); vòng 4 hẹp; 3 NIT sửa ngay (ngoại lệ, vì
câu tự gõ làm người xem gặp thường xuyên): "Only 1 passages" → `shownNote` (số ít / 0), ô gõ mờ + "not in use" khi đã bấm
câu cố định (bấm vào ô có chữ → về câu tự gõ), bỏ ô "Correct answer rank" ở câu tự gõ (L5, như "in progress"). Vòng 4
(hẹp): auditor + copy 0 chặn; code 1 chặn (ô mờ dùng `onFocus` → đi Tab qua ô có chữ là đổi câu hỏi, WCAG 3.2.1) + ux 1
chặn (chữ ô mờ #6b7280 trên #f1f3f6 = 4,34:1 < 4,5, axe `color-contrast` serious) — cả hai ở phần ô mờ. **Thy chọn
2026-12-01: gỡ phần ô mờ** (ô gõ về như bản vòng 2), giữ 2 sửa kia — lý do: sửa thêm NIT trong vòng hẹp đưa code mới vào
và sinh lỗi mới; làm lại ở PR sau kèm trạng thái câu tự gõ cho `ux-shots` để máy bắt được lỗi loại này.

**NIT commit 2 (PR chạm file sau; Thy xem):**
- *Chữ:* "typed" hai nghĩa (Q1 "a question typed without diacritics" ↔ câu tự gõ — đổi "written without"); `TYPED_METHOD`
  "any diacritic" chưa nói đ cũng tính, chưa nói câu gõ thiếu dấu một phần thì từ không dấu không khớp ("đi lam" 33 đoạn
  ↔ "di lam" 45); Limits "là" / "có" thiếu nghĩa tiếng Anh; "verdict" là chữ nội bộ; ý "no correct answer fixed in advance"
  lặp 3–4 lần ở câu tự gõ; "in its own language" thừa / gợi ý trang nhận diện ngôn ngữ; "that switch" không có tiền ngữ ở
  khối 05 (gọi tên công tắc + khối); "plus its context sentence" chưa nói 19 / 428 đoạn không có câu nào; tiêu đề khối 05
  "Pick a question" / khối 07 "Where the answer lands" ở câu tự gõ (Thy chọn đổi theo trạng thái hay giữ); purpose khối 05
  "searched with BM25 only" chưa giải nghĩa BM25; ghi chú dưới thanh kéo "seldom moves the correct answer" hiện cả ở câu
  tự gõ; thuật ngữ BM25 khối 09 "as typed, or a rewrite" trùng tên nút Rewrite; Method BM25 trộn "query" / "question";
  Limits câu tự gõ cũng hiện ở câu cố định.
- *UX:* ô gõ còn chữ sau khi bấm câu cố định, không có dấu hiệu đang không dùng (đã thử sửa ở vòng 4 rồi gỡ — PR sau:
  `onClick` + Enter thay `onFocus`, chữ `--text-secondary` trên `--bg-surface` ≥ 4,5:1, ghi chú qua `aria-describedby`
  ngoài `<label>`); chú giải ("Tied", "[emoji]") vẫn hiện khi danh sách rỗng; Q10 (không đáp án) vẫn có mục ★ trong chú giải
  (`hasAnswer` nên là `!typed && gold !== null`); nút tắt thiếu `aria-describedby` tới câu vì sao, `disabled` gốc bỏ khỏi
  thứ tự Tab (cân nhắc `aria-disabled`); khoảng trắng ~50px dưới dòng câu con ở khối 06 (có từ trước); nền nút tắt trùng
  nền nút phụ (`ActionButton`) — kiểm lại nếu đổi một trong hai.
- *Code / docs:* `outcomeText` nhánh rank nhận `searched` thừa; assert `"English" not in placeholder` yếu; nhánh else của
  `TransformBlock` chưa thụt lề lại; comment đầu `ToggleGroup` "viền đứt đậm" lỗi thời; comment số đo 14 / 409 nên ghi
  "không phân biệt hoa thường"; audit dòng 577 / 579 (bảng bản đầu: "chưa có ô gõ → PR 2", "2 thanh kéo → PR 2");
  `design-system.md` câu hỏi của `/rag-pipeline` "với một câu hỏi cố định"; `data-model.md` câu tự gõ thiếu "cách chia,
  k1 / b".
- *Máy:* `ux-shots` chưa chụp trạng thái câu tự gõ (thêm "states" theo route); phép đo nút tắt so với nút bật cùng nhóm;
  luật đề xuất: `[[forbid]]` không được `allow` đúng file nguồn lỗi (kiểm "allow thừa"); forbid "matches only English
  words" trong `ragPage.ts` (câu đã bỏ — làm nếu tái phát).

**Commit 3 (tô sáng từ khớp, 2026-12-08) — cách làm + số đo.** Phạm vi theo lựa chọn 2 ở trên (Thy 2026-12-01): chỉ tô
từ khớp, tô cả trong câu ngữ cảnh, Dense không tô + một câu lý do, câu tự gõ cũng tô.
- *Từ nào được tô*: đúng những từ BM25 cộng điểm. Vị trí từ lấy từ bộ tách từ của engine (`tokenSpans` trong
  `src/dashboard/src/lib/ragDemo/bm25.ts`, cùng regex + cùng chuẩn hoá với `tokenize`), luật dấu lấy từ `queryTerms`
  (một nguồn với `searchBm25`), ghép ở `src/dashboard/src/lib/ragDemo/highlight.ts`. Lý do không viết bộ tìm từ riêng
  cho phần hiển thị: hai bộ tách từ sẽ lệch nhau ở chữ hoa, dấu thanh `oà` / `òa`, khung số emoji, chữ ở dạng tách dấu.
- *Chỉ chữ gốc*: BM25 đọc chữ gốc của đoạn + câu ngữ cảnh gốc khi công tắc có hiệu lực (`chunkTexts`), không đọc bản
  dịch → dòng tiếng Anh không bao giờ có từ tô; chú giải nói điều này.
- *Chữ không lấy được vị trí* (chuẩn hoá phụ thuộc ký tự bên cạnh: sigma cuối từ của tiếng Hy Lạp, jamo tiếng Hàn):
  `tokenSpans` trả null, trang không tô gì thay vì tô lệch. 19 bài hiện tại không có ca nào (số đo dưới).
- *Kiểu tô* (lựa chọn thiết kế của Claude, **chờ Thy duyệt**): thẻ `<mark>`, nền `--amber-soft` + chữ w600, màu chữ giữ
  nguyên — component `MatchText` trong `AppBlock.tsx`, design-system §6. Phương án khác đã cân nhắc: chỉ nền (màu là tín
  hiệu duy nhất, trái A2), gạch chân (giống link, trái C3).
- *Số đo trên file demo thật* (định dạng 3, sha256 2b7c46f4e064; script `data/rag_demo/measure/highlight_check.mjs`,
  `highlight_unmarked.mjs`, engine thật): 837 chuỗi BM25 đọc (428 đoạn + 409 câu ngữ cảnh), 58.649 token — 0 chuỗi
  null, 0 chuỗi lệch dãy token so với `tokenize`, 0 vị trí chồng nhau. BM25, 910 cấu hình (cách chia × công tắc có
  hiệu lực × 10 câu × 7 cách biến đổi), 62.790 lượt (cấu hình, đoạn): "đoạn có ít nhất một từ tô" trùng "đoạn nằm
  trong danh sách BM25" ở mọi lượt (0 lệch). Hybrid, cùng 910 cấu hình, số dòng hiện ra không có từ tô nào theo lựa
  chọn rerank: không rerank 1 / 9.112 dòng (1 cấu hình: cách "không chia", không biến đổi); cross-encoder 97 / 9.100
  dòng (22 cấu hình); Claude Haiku 72 / 9.107 dòng (13 cấu hình) — rerank kéo lên đầu những đoạn chỉ dense tìm thấy.
  Câu chú giải "found by dense similarity alone" tính theo dòng đang hiện nên chỉ hiện khi có dòng như vậy.
  Cấu hình mặc định khi mở trang, BM25, 10 câu × 10 dòng đầu: 1–18 từ tô mỗi dòng, trung vị 6,4 % số từ của đoạn
  (phân vị nội suy tuyến tính, cùng quy ước với `quartiles` của `ragPage.ts`).
- *Câu hỏi không dấu* (Q1 là câu mở trang): từ được so sau khi bỏ dấu nên "lắm", "lầm" được tô cho "lam" — đúng với
  cách BM25 chấm (ADR-0038 D3); chú giải thêm mệnh đề "compared with diacritics removed…" khi có câu tìm ở chế độ đó.
- *Công tắc câu ngữ cảnh có hiệu lực*: chú giải đổi thành "a word of the passage, or of its context sentence, that
  BM25 matched…" — có dòng chỉ mang từ tô trong câu ngữ cảnh (copy-reviewer + ux-reviewer bắt ở vòng 1).
- *Từ thông dụng*: không có danh sách stopword nên "là", "có" cũng được tô; dòng Limits mới của khối 07 nói từ được tô
  chưa chắc là từ quan trọng, và trang không hiện điểm góp của từng từ (bảng "vì sao hạng này" = PR sau nếu Thy muốn).
- *Tự kiểm trạng thái* (script ở scratchpad, 1440 + 375): mặc định Hybrid, BM25, Dense (0 từ tô + câu lý do), BM25 +
  câu ngữ cảnh bật (27 từ tô trong câu ngữ cảnh gốc, 73 trong chữ gốc, 0 trong dòng tiếng Anh), BM25 + multi-query,
  câu tự gõ không dấu / có dấu / không khớp gì, Hybrid + cross-encoder; 0 lỗi console, không cuộn ngang.

**Commit 3 — review vòng 1 (2026-12-08, 4 agent độc lập).** consistency-auditor (ADR-0031 / 0032 / 0039 / 0041 chỉ dời
số dòng; ADR-0037 / 0038 sạch) 0 chặn; ux-reviewer 0 chặn (`ux-shots` PASS, 0 vi phạm máy trên 5 trang); copy-reviewer
0 chặn; code-reviewer 2 chặn, đều ngoài code sản phẩm. Đã sửa:
- *Test xanh khi code sai*: không ca thử nào có câu ở chế độ có dấu chứa một từ không dấu, nên cách viết sai "luật dấu
  theo từng từ" (tô "làm" cho câu "đi lam") vẫn xanh. Thêm 2 ca viết tay vào `tests/rag_demo/test_highlight.py` (mức
  từ + mức đoạn); tự làm hỏng code đúng kiểu đó → test đỏ.
- *Số sai trong docs*: trung vị ghi 6,5 % do script lấy phần tử giữa phía trên; đo lại bằng phân vị nội suy = 6,4 %.
- *Chú giải thiếu câu ngữ cảnh* (copy-reviewer + ux-reviewer cùng nêu, xếp NIT; Claude nâng lên sửa ngay vì ở dòng chỉ
  có từ tô trong câu ngữ cảnh, chú giải mô tả sai cái đang hiện): `matchLegend` nhận thêm `context`, có test.
- *Số "1 dòng không có từ tô" thiếu điều kiện* (code-reviewer, NIT; sửa cùng lúc vì đang sửa đúng câu đó): ghi rõ
  "không rerank" + đo thêm 2 lựa chọn rerank.

**Commit 3 — review vòng 2 (agent mới, chỉ phần vừa sửa).** code-reviewer 0 chặn (tự làm hỏng `matchSpans` /
`queryMatcher` / `matchLegend` trên bản sao: mọi cách viết sai đã thử đều làm test đỏ), ux-reviewer 0 chặn (`ux-shots`
PASS), copy-reviewer 1 chặn — do chính lần sửa vòng 1 gây ra: chú giải đã tách "the passage" và "its context sentence",
nhưng câu cuối vẫn ghi "A passage with no marked word was found by dense similarity alone", nên dòng chỉ có từ tô trong
câu ngữ cảnh (BM25 có tìm thấy) bị đọc thành "chỉ do dense" (tái hiện: Q6, một đoạn mỗi bài, công tắc bật, Hybrid +
cross-encoder). Code vốn đúng (`unmarkedRow` tính cả câu ngữ cảnh), chỉ chữ lệch. Đã sửa: khi công tắc có hiệu lực, câu
cuối là "A passage with no marked word, in its own text or in its context sentence, was found by dense similarity
alone."; test ghim cả 2 dạng; tự kiểm đúng trạng thái đó ở 1440 + 375 (0 lỗi console, không cuộn ngang).

**Commit 3 — review vòng 3 (agent mới, chỉ phần vừa sửa; trần 3 vòng).** copy-reviewer 0 chặn (đối chiếu trên trang thật
và engine: mọi dòng 0 từ tô vắng khỏi mọi danh sách BM25, mọi dòng có từ tô — kể cả dòng chỉ tô trong câu ngữ cảnh —
nằm trong danh sách BM25). code-reviewer 1 chặn, chỉ ở test: các ca ghim 2 dạng câu dense để `folded` và `context`
luôn cùng giá trị, nên chọn câu theo `folded` vẫn xanh (lần thứ 2 trong commit này gặp kiểu "ca thử không tách được 2
cách viết"). Theo trần 3 vòng Claude dừng, báo Thy; Thy cho commit (2026-12-09) → Claude làm phương án đã đề xuất: thêm
4 ca test có `folded` ≠ `context` và `searched` đổi khi `context` giữ nguyên, không đụng code sản phẩm; tự làm hỏng cách
chọn câu 8 kiểu (theo `folded`, `context && folded`, `context || folded`, ghép với `searched` 2 kiểu, luôn tắt, luôn
bật, đảo) → cả 8 làm test đỏ. Không gọi vòng 4.

**Commit 3 — NIT để lại (chưa sửa; Thy xem, sửa ở PR chạm file đó).**
- *Thêm ở vòng 3*: 3 tên cho cùng một thứ trong chú giải và thuật ngữ ("the passage", "its own text", "a passage's
  original text") — gợi ý câu cuối "A passage with no marked word in either place was found by dense similarity alone."
  (**Thy quyết**); kiểu lỗi "2 tham số boolean luôn cùng giá trị trong các ca ghim" lặp ở hàm chữ → đề xuất test máy:
  với hàm chữ thuần có ≥ 2 tham số boolean, so cả ma trận tổ hợp với bảng kỳ vọng viết tay (lỗi reviewer bắt lần 2 →
  luật máy).
- *Thêm ở vòng 2*: lời gọi `matchLegend` trong `PassagesBlock` không có test máy (đổi `withContext` thành
  `settings.context` thì "No chunking" + công tắc bật nói sai mà mọi cổng vẫn xanh) → gom `matcher` + `unmarkedRow` +
  lời gọi vào một hàm thuần có test; `MATCH_METHOD` chỉ nói "passage words", chưa nhắc câu ngữ cảnh; ở khổ 1024 mục
  "Matched word" thêm 1 dòng khi công tắc bật, tăng khoảng trống dưới hộp Key numbers.
- *Chữ (copy-reviewer)*: (1) bước 8 của bản đồ gộp 2 ý, chủ thể "Retrieval … marks" trong khi trang mới là bên tô;
  (2) "matched with a word of" + mệnh đề dấu treo sau dấu phẩy — đề xuất tách câu; (3) câu Dense "not marked with
  Dense: it compares…" cụt, "it" mơ hồ; (4) `MATCH_METHOD` không nói khớp với gì; (5) `MATCH_LIMIT` một câu 3 ý, "little
  weight" lỏng ở cách chia Semantic → "less weight than a rare one"; (6) `MATCH_TERM`: "that switch" thiếu từ đứng
  trước, "original text" lệch nhãn "original language", không nói tô ở khối nào; (7) "any of the queries searched" khi
  chỉ có 1 câu (Rewrite, HyDE); (8) Method BM25 có từ trước: "a question typed without diacritics" nay nên là "a query
  written…"; ví dụ "là" / "có" ở khối 05 chưa có chú nghĩa. **Thy quyết**: "marked" hay "highlighted" ("marked" đang
  mang nghĩa "gắn nhãn" ở chỗ khác của trang); thêm dòng Limits "câu không dấu → từ khác nghĩa viết giống nhau được tô
  và chấm như một từ" (dòng đầu khi mở trang tô cả "bật" lẫn "bất" cho "bat"); chú nghĩa "diacritics" một lần.
- *Trình bày (ux-reviewer)*: chú giải "Matched word" là mục dài nhất của hộp chú giải ở 375 (**Thy quyết** có rút câu không); mẫu "a" dễ đọc
  nhầm thành mạo từ; với HyDE mật độ từ tô cao tới mức phần tô kém phân biệt; người không đọc tiếng Việt không biết nghĩa của từ
  được tô (cần dữ liệu dịch theo từ — **Thy quyết**); chú giải vẫn hiện khi danh sách rỗng; đệm 2px của `<mark>` tạo
  khe trước dấu câu; đổi Dense ↔ BM25 làm 1 đoạn ở 375 dài thêm 1 dòng; có từ trước: URL dài tràn cột chữ ở 375 (trang
  không cuộn ngang) → `overflow-wrap: anywhere`.
- *Code + test (code-reviewer)*: `tokenSpans` trả null thì bỏ tô cả đoạn dù BM25 vẫn chấm (0 / 837 chuỗi hiện tại) →
  thêm kiểm ở bước dựng file demo; bảng chữ của test ngẫu nhiên thiếu U+FE0E; ký tự vô hình / NFD viết thô trong
  `test_highlight.py` → viết bằng `\u…`; 2 script đo trên dữ liệu thật không vào CI; comment đầu `highlight.ts` ghi
  "đối chiếu với `searchBm25`" (thật ra là danh sách của `retrieve`); `tokens.map(foldToken)` thừa trong `queryTerms`;
  cỡ chữ `text-[12.5px]` viết tại chỗ ở mục chú giải; `MATCH_METHOD` nói "in the list above" cả khi đang chọn Dense.
- *Hợp đồng UI (consistency-auditor)*: `docs/design/ui-contract.md` chưa có dòng `UI-0037-…` cho việc tô sáng.
- *Máy đo của Claude*: `states_extra.mjs` phần đối chiếu từ tô với câu hỏi chưa hề chạy (bộ chọn sai) — phép đối chiếu
  độc lập của ux-reviewer trên trang thật thay cho nó (số của reviewer, Claude chưa đo lại nên không ghi ở đây).

**Commit 4 (chữ khối 06 của PR 3a + ảnh README, 2026-12-09).** Phạm vi Claude hiểu từ thẻ mục (6) "NIT chữ khối 06 của
PR 3a": các NIT chữ ở mục "NIT commit 3" của PR 3a nằm trong khối 06 hoặc tả khối 06 (bản đồ bước 7, ghi chú Stage 2,
thuật ngữ rewriting / HyDE). Đã sửa:
- Bản đồ bước 7 hết tự mâu thuẫn ("Rewrites the question… no rewrite") → "Chooses what is searched…, with 6 options",
  dấu phẩy Oxford; ghi chú Stage 2 thêm bước biến đổi.
- Purpose khối 06 "each option" → "the chosen option"; ý "Language" dùng tên nút "the Expand list" + lý do thật
  ("because its prompt asks for them" — `TRANSFORM_SYSTEM`).
- Key numbers: ghi chú "One ranked list, used as it is." (sai với Hybrid) → "A single query: no lists of queries to
  merge."; ô "Written by Claude Haiku" = 0 → "This option searches the question only." + thêm `term`.
- Nhãn bản tiếng Anh "written by … with the query" → "in the same reply as the query".
- Method: viết hoa theo nhãn nút (Expand, Step-back, Multi-query, Decompose — như khối 05); nêu `MultiQueryRetriever`;
  "one scale" → nói thẳng khối 07 hiện điểm gộp "merged over N queries (RRF)" khi BM25 / Dense đứng một mình; mục mới
  "Where the options come from": Ma et al. 2023 (arXiv 2305.14283), Gao et al. 2022 (2212.10496), Zheng et al. 2023
  (2310.06117), Rackauckas 2024 (2402.03367) — researcher kiểm từng trang arXiv 2026-12-09; LangChain
  `MultiQueryRetriever` gộp bằng `unique_union`, không RRF (đọc mã nguồn).
- Thuật ngữ "Question rewriting" hết "Changing the question" (Expand / Step-back chỉ thêm câu); HyDE trích Gao et al.,
  nói rào ("tends to land among…" — bài báo không viết "closer to"), nói BM25 cũng tìm bằng bài giả.
- `transformAnswer` với 1 câu con (số ít, vẫn qua bước gộp) có test; `embeddingMethodText` "HyDE posts"; About
  "Computed in advance" nhắc câu Haiku viết × đoạn khi file không còn chờ phần "transformed".
- Ảnh `docs/screenshots/rag-pipeline.png` chụp lại (`npm run screenshots -- rag-pipeline`).
- Tự kiểm: 7 lựa chọn × Q1 / Q3 ở 1440 + 375 — chữ ANSWER + Key numbers đúng, 0 lỗi console, không cuộn ngang; `ux-shots`
  PASS 5 trang.

Để lại (ngoài khối 06 hoặc cần Thy chọn): tên chung "query" / "rewritten query" (đổi khắp trang — Thy chọn);
`chunkingPoint` + mạo từ "the / a whole content unit" (khối 03); Method BM25 "question words" (khối 07); câu "Original
wording" của khối 05; mọi NIT khối 07 ở vòng 2–3 (nhãn gộp 3 dòng ở 1440, câu trỏ công thức RRF, `rankedNote` "any of
the queries" khi 1 câu, "which shows the rewritten queries" khi No rewrite); "Three other phrasings" viết cứng (mã);
mục *Docs (auditor)* của NIT commit 3.

**Commit 4 — review vòng 1 (2026-12-09).** code-reviewer 0 chặn; copy-reviewer 1 chặn + 1 "chặn nếu kiểm lại đúng";
ux-reviewer `ux-shots` PASS, 2 chặn (một trùng copy, một là neo tham chiếu dời dòng do chính bản sửa). Researcher kiểm
lại trên ar5iv: (1) Ma et al. 2023 có cấu hình "LLM as a frozen rewriter" ("We first prompt an LLM to generate the
query") — câu cũ "which trains its rewriter, whereas Claude Haiku is only prompted here" hàm ý sai → "in its prompted
form…; the paper’s main method also trains a small rewriter with reinforcement learning, which this page does not do";
(2) HyDE §3.2 lấy trung bình vector của N bài giả + vector câu hỏi (phương trình 8) — thuật ngữ HyDE nay nói bài báo làm
vậy, trang tìm bằng một bài giả; (3) Rackauckas 2024 ghi RAG-Fusion do Raudaschl phổ biến (Towards Data Science, 2023) →
"(Raudaschl, 2023; evaluated by Rackauckas, 2024)". Neo `ui-contract.md` chạy `--fix-refs`.

**NIT commit 4 (chưa sửa; Thy xem):**
- *Một thứ ba tên*: "a list of related terms" (Method, thuật ngữ), "the Expand list" (ý Language), "expansion(s)" (2 dòng
  Limits khối 06, `embeddingMethodText`) — chốt cùng lúc với tên chung "query" / "rewritten query" (**Thy quyết**: "the
  list of related terms" hay "the Expand terms"). Đề xuất máy (lỗi đổi tên sót chỗ, lần 2 sau "the HyDE post"):
  `[[forbid]]` "expansion" trong `ragPage.ts` / `RagPipelineView.tsx` kèm test câu đúng cùng từ khoá.
- *Bước 7 + ghi chú Stage 2 + purpose khối 06*: "the question as it is, or texts…" / "rewrite it if an option is
  chosen" / "or rewritten first" bỏ sót Expand / Step-back tìm cả hai, "No rewrite" cũng là lựa chọn, "rerank" là tuỳ
  chọn; "6 options" cạnh 7 nút; tên lựa chọn viết thường ở bước 7; dấu phẩy Oxford ở bước 7 là chỗ duy nhất trên trang
  (**Thy quyết**: bỏ cho khớp trang hay thêm khắp trang).
- *Câu chữ*: "A single query: no lists of queries to merge." ("lists of queries" đọc thành danh sách câu hỏi); Decompose
  2 câu "all written" → "both"; ý Language "writes" (thì hiện tại cho chữ viết sẵn) + 3 ý một câu; Method "Merging" câu 2
  dài 4 vế + "N" trong nhãn trích; thuật ngữ "Question rewriting" định nghĩa bằng "Searching" (lệch loại); About "between
  A, and B, and C"; mục nguồn chưa nói Expand / Decompose không theo nguồn riêng (**Thy quyết**: thêm câu "no single
  source" hay nhờ researcher tìm query2doc / least-to-most); câu LangChain nên dời sang mục "Which queries are searched";
  thuật ngữ HyDE lặp 2 dòng Limits khối 06.
- *Code*: câu Method "with BM25 or Dense alone … merged score" không rẽ nhánh theo `pending.transformed` (file định dạng
  2: Dense + gộp hiện "in progress"); ghi chú Key numbers "Their ranked lists…" số nhiều khi gộp 1 câu (không xảy ra với
  dữ liệu); 2 nhánh mới trong TSX (ô = 0, About theo `pending`) chưa có test máy — nên chuyển vào `ragPage.ts`; bước 4
  "Vector DB" của bản đồ chưa nhắc câu Haiku viết (cùng lỗ hổng đã vá ở About).
- *Dữ liệu (ngoài commit)*: bản Expand tiếng Việt của Q3 có "sưởi ưởi" — lỗi output Haiku, trang giữ nguyên output máy.

**Commit 4 — review vòng 2 (agent mới, chỉ phần vừa sửa):** code-reviewer + copy-reviewer 0 chặn (đối chiếu câu mới với
ar5iv + engine: HyDE tìm đúng `[t.hyde]`, một bài giả, không kèm câu hỏi; 18 neo `path:N#Tên` trỏ đúng). NIT vòng 2:
"in its prompted form" là tiếng nghề + "the paper’s main method" hơi quá (rewriter có warm-up giám sát rồi RL — đề xuất
"the paper also proposes training a small rewriter (supervised warm-up, then reinforcement learning)"); câu Step-back
"which also … both" mơ hồ chủ ngữ; thuật ngữ HyDE gọi "made-up passage" rồi "made-up post" (chỗ khác đều "post"),
"land among" mơ hồ, "with BM25 as well" đọc 2 nghĩa và không rẽ nhánh theo `pending.transformed`; comment nguồn
2305.14283 phía trên còn ghi như thể chỉ có RL; ý nguồn của mục này (đầu mục Commit 4) chưa có Raudaschl. **Đề xuất
luật máy (lỗi bắt lần 2: "closer to" của HyDE, "trains its rewriter" của Ma et al.)**: mọi câu trích `et al\., 20\d\d`
trong `src/dashboard/src/` có comment ngay trên ghi câu nguyên văn của nguồn + ngày kiểm — Thy chọn khi nào làm.

### `/rag-pipeline` PR 4a — Post-retrieval đủ bước (thẻ Thy duyệt 2026-12-09)

Phạm vi + lý do tách 4a / 4b: `docs/status.md` mục Next 0a. Chữ là bản nháp, Thy duyệt câu cuối.

**Commit 1 — lọc metadata + trộn weighted / DBSF.** Lọc metadata là lựa chọn đầu của khối 07 (Thy chọn 2026-12-09):
3 trường chọn nhiều (`MultiToggleGroup`), ghi chú luật OR / AND, mốc ảnh chụp topic, 2 tháng nói thật, số đoạn vắt qua 2
phần, số đoạn bộ lọc giữ / bỏ, nút "Clear the filter". Cách trộn RRF / Weighted / DBSF chỉ khi Hybrid, thanh kéo α chỉ
khi Weighted; nhãn điểm theo cách trộn; Method có công thức; Limits có số đo 2026-12-09
(`data/rag_demo/measure/fusion_grid.mjs` ở thư mục chính; 3 reviewer chạy lại, khớp).

**Review vòng 1** (code, copy, ux, consistency-auditor): 5 lỗi chặn, đã sửa — cùng một gốc: lựa chọn mới làm sai câu cũ
viết với giả định "chỉ có một cách". (1) câu tự gõ + câu danh sách rỗng nói "mọi đoạn có từ chung" khi bộ lọc đang bỏ
đoạn; (2) Method lọc metadata "không đổi điểm" — sai với điểm trộn (RRF tính hạng, weighted / DBSF chuẩn hoá trên đoạn
còn lại); (3) câu Hybrid "BM25 lifts…" sai ở α = 1, chú giải "found by dense similarity alone" sai ở α = 0
(`fusionCounts`); (4) Method khối 06 + thuật ngữ "merge" nói "như Hybrid" — Hybrid giờ có 3 cách trộn; (5) dòng công
thức weighted "m(x) = … · α: the slider" đọc thành m nhân α → tách dòng.

**NIT vòng 1 (không sửa trong commit này, Thy xem):**
- *Chữ*: "the correct answer moved in 16…" — 2 / 16 ô chỉ là khoảng hạng co lại → "its rank changed"; Method lọc
  metadata "whose content unit matches" sai với trường "Part of the thread" (so theo đoạn); câu mục đích khối 07 "which
  content units are searched" → "which passages"; bản đồ bước 8 một câu 3 ý, lọc kể sau dù chạy trước, DBSF chưa viết
  đầy đủ; gạch đầu dòng tháng + vắt 2 phần dồn 2 ý, hai số 17 đứng sát nhau → tách 2 gạch; "brackets" (Anh-Anh) +
  "topic run" (landing gọi "clustering run") + có ghi "named by Claude" không (**Thy quyết**); "Nothing selected" mơ hồ
  cả bộ lọc hay từng trường; nhãn "Metadata filter" nên kể 3 trường; tiêu đề Method "Hybrid (reciprocal rank fusion,
  RRF)" → "Reciprocal rank fusion (RRF)"; "counting BM25 scores of 0" khó hiểu và sai khi có gộp câu con (điểm vào là
  RRF đã gộp); câu DBSF "một điểm cực trị kéo giãn min-max…" chỉ đúng khi n > 36 (đo: 122 / 140 danh sách mặc định có
  6σ lớn hơn khoảng min–max) — **Thy quyết** bỏ hay giữ kèm điều kiện; `fusionNote` thiếu câu tác động như ghi chú k1 /
  b; `FUSION_LIMITS` dồn số, "cases" chưa định nghĩa, nên thêm %; câu Q10 rỗng hơi dài và mâu thuẫn với câu dưới "add
  values or clear a field"; mục thuật ngữ cho Weighted / DBSF (commit 4).
- *Trình bày*: đoạn có URL dài tràn 27px ở 375 (có từ trước, `overflow-wrap:anywhere` cho cột chữ của dòng đoạn);
  "Correct answer rank —" khi bộ lọc loại đáp án vẫn mang ghi chú "Rank of the best-ranked passage…" (`goldRankNote`
  thiếu nhánh `filtered`); câu trả lời khi bộ lọc làm rỗng chỉ nói "removed by the metadata filter", câu "No passages
  left after" cách ~1000px ở 375; số "(3)" rơi một mình xuống dòng trong nút topic ở 375 (dùng ` `); bấm "Clear
  the filter" / "Reset to α" thì nút biến mất, focus rơi về `body` (như reset k1 / b); ghi chú "Passages ranked 0" vẫn
  tả Hybrid; `FusionControls` vẫn hiện khi Hybrid rơi về BM25 (chỉ file định dạng 2). **Thy quyết**: nhãn trường con
  13px to hơn nhãn nhóm 12px (cùng mẫu `RangeSlider` — đổi cả hai ở PR riêng?); bộ lọc đẩy câu trả lời khối 07 xuống
  thêm ~650px ở 375.
- *Test*: chưa có test nối state → engine (bỏ `fusion` / `alpha` / `metadata` khỏi config hay `fusion` khỏi
  `PassageRow` thì test vẫn xanh) — đề xuất tách hàm dựng config vào `ragPage.ts` rồi test.
- *Máy đo*: `ux-shots` không bắt chữ tràn ở trạng thái tương tác; nút "Insight" của Next dev overlay lọt vào ảnh.
- *Docs (consistency-auditor)*: hàng 9 Post-retrieval ở bảng đầu mục `/rag-pipeline` còn ghi "lọc … metadata → PR 4";
  câu "PR 4 = Post-retrieval đủ + A/B" chưa ghi tách 4a / 4b; README ×3 dòng Tech stack "RRF fusion" → "RRF / weighted
  / DBSF fusion" (sửa cả 3 cùng lúc).
- **Đề xuất luật (code-reviewer)**: mỗi lựa chọn mới → grep mọi câu gọi tên bước đó ("Hybrid", "every passage",
  "scores", "RRF"); hàm sinh câu nhận đủ trạng thái liên quan và có test ở 2 đầu thanh kéo.

**Review vòng 2** (agent mới, chỉ phần vừa sửa): consistency-auditor 0 chặn; code-reviewer + copy-reviewer cùng bắt 1
lỗi chặn, đã sửa — câu α = 0 ("scores 0, tied" ở chú giải, "tie at the bottom" ở ghi chú danh sách) chỉ đúng với điểm
trộn: khi có rerank, đoạn điểm trộn 0 vẫn lọt khối rerank và hiện điểm reranker, hạng riêng (code-reviewer đo 410 / 980
ô cross-encoder; ví dụ Q6, cách chia `whole`: hạng 3, 5, 8, 9, 10). Sửa: `FusionSetting` nhận `rerank`, có rerank thì
câu nói "before reranking"; test 3 cách rerank × 2 câu (đỏ khi gỡ bản sửa).

**NIT vòng 2 (không sửa trong commit này, Thy xem):**
- *Chữ*: α = 1 "so BM25 changes nothing" → "so the order is the dense order and BM25 has no effect"; câu rỗng có lọc
  "No passage the metadata filter keeps shares…" đọc vấp → "None of the passages the metadata filter keeps shares…";
  câu tự gõ có lọc "ranks the 12 passages, among those the metadata filter keeps, that share…" → "Of the passages the
  metadata filter keeps, BM25 ranks the 12 that share…"; câu cuối Method lọc metadata dài, nên tách 2 câu và kể cả
  điểm "merged over N queries" (cũng đổi khi lọc); Method khối 06 lặp tên "reciprocal rank fusion … RRF" → "(RRF), the
  formula Hybrid uses by default"; thuật ngữ "merge" điều kiện "When an option gives several queries" hẹp hơn khối 06
  ("always merge, even when they give a single query"); thuật ngữ "Hybrid (RRF)" còn nói "by rank, not by score" — giờ
  weighted / DBSF trộn theo điểm → "By default … by rank (RRF); weighted and DBSF combine by score"; α = 1 các dòng vẫn
  tô từ BM25 khớp — chú giải nên thêm "with α = 1, marked words do not affect the ranking" (ux-reviewer).
- *Trình bày (ux-reviewer, máy đo PASS 0 vi phạm)*: α, μ, σ, Σ rơi xuống font dự phòng (IBM Plex Mono chỉ nạp subset
  `latin`, `src/dashboard/src/app/layout.tsx`) — gộp với việc font subset đang mở; dòng công thức xuống dòng ở 375
  không thụt lề, đọc như dòng mới (`Formula` trong `AppBlock.tsx`, mẫu chung → thụt lề treo).
- **Đề xuất luật (code-reviewer, lần 2 cùng gốc)**: câu khẳng định về điểm / hạng / hoà phải nói điểm của bước nào
  (trộn hay rerank); test phủ tích các trục đổi được số đó: cách trộn × 2 đầu α × rerank × có lọc.
- **NIT vòng 3 commit 1** (ghi ở commit 2 như đã báo Thy): chú giải α = 0 có rerank "its fused score, before reranking,
  is 0" đọc vấp → "With α = 0, its weighted fusion score (the score before reranking) is 0, tied with every such
  passage"; "tied with every such passage" chưa tính bộ lọc → "… in the list"; `FusionSetting.rerank` nên bắt buộc
  (TypeScript bắt chỗ gọi quên truyền); ghi chú "Passages ranked" α = 0 + rerank: ", before reranking" bám lỏng.

**Commit 2 — khối 08 Post-retrieval.** Thy chọn 2026-12-09 (2 câu hỏi bật ra, kèm bản phác): (1) **tách theo bước** —
khối 07 "What retrieval finds" dừng ở danh sách sau bước tìm (hạng đáp án sau bước tìm), bộ chọn rerank + thanh kéo N
(5–50 bước 5, mặc định 20) và K (1–20, mặc định 10) + danh sách cuối + hạng đáp án cuối sang khối 08 "Where the answer
lands" (lý do: đúng luật hợp đồng "mỗi khối một bước, theo thứ tự"; người xem thấy hạng đổi giữa 07 và 08); (2) **một
danh sách** theo thứ tự sau rerank, mỗi dòng "before: 7" + "▲ 5" / "▼ 1" (vừa khổ 375px, dùng lại `PassageRow`; hai cột
cạnh nhau cần component mới và phải xếp chồng ở 375). Không rerank → khối 08 không lặp danh sách của khối 07. Khối 07
chạy lại cùng cấu hình với mọi bước sau tắt (`retrievalOnly`), engine không đổi. Thuật ngữ Top-N / Top-K / hạng đáp
án sửa vì câu cũ "chỉ hiện top 10 nên không đoạn 'not reranked' nào hiện" sai khi có thanh kéo N.

*Review vòng 1 commit 2* — 3 CHẶN đã sửa: (1) câu trả lời khối 08 với câu cần 2 content unit (Q3, Q7) gán chuyển động
cho "the later of the 2 …" — rerank đổi được unit nào đến sau cùng (Q3 recursive 500: unit 2 từ 3 lên 1, unit 1 từ 1
xuống 2 → chỉ số 3 → 2, không unit nào đi 3 → 2; code-reviewer đo 26/84 ô ở cấu hình mặc định) → câu nói về chỉ số "the
correct answer rank" + câu "With 2 answering content units, this is the rank of whichever of the 2 appears later";
nhánh "dưới khối N" giữ câu về unit (unit sau cùng nằm ngoài khối, unit kia vẫn đứng trên nó) (code + copy-reviewer);
(2) "(a design choice)" ở Key number "Passages shown" (khối 07 + 08) và "Passages reranked" sai khi người xem kéo N / K
→ chỉ giá trị mặc định 20 / 10 là lựa chọn thiết kế, khác mặc định ghi "(K, set in block 08)" / "(N, set in this
block)"; K = 1 không in "first 1" / "1th" (thêm `ordinal`, cả chú giải "Tied across the cut") (3 reviewer); (3) cụm
"before: 15 ▲ 14" nowrap tràn cột trái 96px 11–26px, dính chữ đoạn ở ≥ 640px → 2 mảnh, xuống dòng giữa 2 mảnh, cột
trái 112px (cả danh sách láng giềng khối 04 để cùng khung); đo lại 768 / 1024 / 1440 × N 50, K 20, Haiku, Q6 BM25: 0
dòng tràn, khe 24px (ux-reviewer).
- *NIT chữ (copy + code-reviewer)*: câu 1 unit "moves the correct answer down from rank 2 to rank 9" đúng ở cấp unit
  nhưng đoạn ★ tốt nhất có thể đổi (copy đo 21 / 54 ô; code đo 4.784 / 24.696 lần chạy) → người dò ▲▼ trên dòng ★ thấy
  lệch; gợi ý nói "the best-ranked correct passage is now a different one"; "Passages shown" khối 08 khi không rerank
  báo 10 mà khối không có dòng nào → "Shown in block 07 …" hoặc ẩn; `MOVED_RULE` "rank in block 07" có thể vượt K (khối
  07 chỉ hiện K) → "block 07’s full list"; "No arrow … may not have moved" sai với before 1 → 1 → "the rank is the same,
  or the ranges overlap"; Method "p: position of passage d in that list" → nêu p_before / p_after; purpose khối 08 "rank
  before" cụt; purpose khối 07 "Block 08 then reranks this list" sai khi none → "can rerank" (cả ux-reviewer); bản đồ
  bước 9 nêu N / K trước khi định nghĩa; nhãn "List sizes (N and K)" (N không phải cỡ danh sách); không rerank + Q10 "The
  list shows what retrieval returns anyway" trỏ danh sách không có ở khối 08; "cut to the top 10" thừa (khối 07 đã cắt
  ở K); "Correct answer rank" (07) / "Final correct answer rank" (08) → "… after retrieval"; Method khối 06 "before
  reranking, block 07 shows" thừa vế; thiếu mục thuật ngữ "Rank before reranking (▲ / ▼)".
- *NIT trình bày (ux-reviewer, máy đo PASS 0 vi phạm)*: khối 08 không danh sách → cột trái trống ~160–189px dưới
  ANSWER (L5) — gợi ý thêm câu "Choose Cross-encoder or Claude Haiku …" (Thy duyệt chữ); thanh K nhảy sang cột phải
  khi bật rerank — ô N tắt kèm lý do "N applies only with reranking" (ux-reviewer khuyên, cùng mẫu
  `UI-0037-free-query-bm25-only`) hay K ở ô cố định (**Thy quyết**); "inside the top 10" / "(outside top 1)" lệch cách
  viết; chú giải ★ hiện ở Q10 (có từ trước, cả khối 07 → `hasAnswer={!typed && question.rule !== "none"}`); ký hiệu "▲▼"
  rộng hơn cột ký hiệu 20px của `Legend`.
- *NIT nhất quán (consistency-auditor, 0 CHẶN)*: dòng `UI-0037-free-query-bm25-only` cột B thiếu neo
  `PostRetrievalControls`; comment trên `PassagesNotes` còn nói "Not reranked không hiện vì K=10<N=20"; dòng 859 ghi
  Terms "nay khối 09" (nay 10); `docs/claude/architecture.md` chưa nhắc khối 08.
- *NIT test (code-reviewer)*: chưa test nối dây `movedOf` / `before={goldRetrieved}` / khối 07 nhận `retrieved` — đột
  biến truyền `gold` thay `goldRetrieved` vẫn xanh → tách `movedOf` thành hàm thuần trong `ragPage.ts` + test fixture.
- **Đề xuất luật (lỗi lặp lần 2)**: (a) code-reviewer — câu nói về một thực thể (unit / đoạn) qua 2 bước phải nhận định
  danh thực thể ở cả 2 bước, không chỉ số chính; test có ca đổi chỗ; (b) ux-reviewer — `ux-shots` chưa bắt chữ nowrap
  tràn ô lưới ở trạng thái tương tác (lần 1: URL tràn 27px commit 1) → phép đo L2 `scrollWidth > clientWidth` / mép
  phải vượt ô kế + trạng thái "rerank Cross-encoder" cho /rag-pipeline + trang mẫu đúng / sai. Cả hai cần Thy duyệt
  phạm vi (luật máy = việc riêng).

*Review vòng 2 commit 2* — 0 CHẶN (code + copy + ux-reviewer, agent mới, chỉ soát phần sửa). code-reviewer chứng minh
nhánh "dưới khối N" của câu 2 unit đúng (khối rerank luôn kết thúc ở ranh giới nhóm hoà; quét 88.200 lần chạy, 558 ca
2 unit dưới khối, 0 sai) và đột biến 4 bản sửa → test đỏ; ux-reviewer đo 10 trạng thái × 4 khổ → 0 dòng tràn, 3 danh
sách 04 / 07 / 08 cùng khung 112px. NIT mới:
- *Chữ*: câu 2 unit lặp "rank" ("moves the correct answer rank up from rank 3 to rank 2") → "improves the correct
  answer rank from 3 to 2" (copy + code); 4 cách gọi một khái niệm ("appears later" / "found later" / "the later one to
  appear" / "The later of the 2") → một cụm "the one found later" như thuật ngữ `answer-rank`; khối 08 tự gọi "(K, set
  in block 08)" cạnh "(N, set in this block)" → `shownNote` nhận khối (copy + ux); "fewer than the 20 the page shows"
  khi danh sách ngắn hơn K → "fewer than K = 20 (…), so all of them are shown"; nhánh dưới khối khi 2 unit cùng một
  nhóm hoà ở đuôi → thêm "(they are tied)" (chưa đo trên data thật).
- *Trình bày (ux)*: "· · not reranked" — ký hiệu chú giải "·" bị nối thêm " · " (`PassageRow`, có từ trước trên `main`,
  nay lộ khi kéo N < K).
- *Test (code-reviewer)*: chú giải "Tied across the cut" nằm trong TSX → nhánh K = 1 / `ordinal(k)` không có test; nên
  có test engine cho bất biến "khối rerank kết thúc ở ranh giới nhóm hoà" (câu "dưới khối giữ hạng" dựa vào nó).
- **Đề xuất luật (code-reviewer, lặp)**: câu có nhánh theo trạng thái (K, N, rerank) phải là hàm thuần trong `lib/`
  để test được.

**Commit 3 — lọc Haiku, lọc gần trùng, MMR trong khối 08.** Thy chọn 2026-12-10 (3 câu hỏi bật ra, đều phương án
khuyên): (1) **cùng khối 08**, theo thứ tự bước Reranking → lọc Haiku → lọc gần trùng → MMR → cắt top-K, mỗi bộ lọc ghi
"Drops X of the Y passages it receives", một danh sách cuối (lý do: đúng thứ tự `UI-0041-step-order`; tách khối mới cho
mỗi bước làm trang dài thêm 3 khối mà mỗi khối chỉ có 1 công tắc); (2) **mỗi bước xếp lại một dấu nhỏ** trên dòng đoạn:
"rerank: 15 ▲ 14", "MMR: 3 ▲ 2" — số là hạng vào bước đó (lý do: một dòng có thể bị 2 bước dời, số "before" chung không
nói bước nào; lọc không có mũi tên vì chỉ bỏ đoạn, ADR-0041); (3) **mỗi thanh kéo ở bước của nó** — N dưới Reranking luôn
hiện, tắt kèm lý do "N applies only with reranking" khi không rerank; ngưỡng dưới lọc gần trùng, λ dưới MMR, cùng mẫu;
K ở dòng "Top-K cut" riêng (lý do: thanh không nhảy cột khi bật / tắt bước — NIT ux-reviewer commit 2; cùng mẫu nút tắt
kèm lý do của `UI-0037-free-query-bm25-only`; `RangeSlider` thêm tuỳ chọn `disabled`). Câu trả lời khối 08 khi có bước
khác ngoài rerank gán thay đổi cho cả chuỗi bước đang bật ("After cross-encoder reranking and MMR, …"), vì lọc đánh số
lại cũng đổi hạng; chỉ rerank thì giữ câu của commit 2.

Số đo 2026-12-10 (script đọc file demo, mọi câu × 7 cách chia = 70 ô, cấu hình mở trang: Hybrid RRF, không biến đổi,
không câu ngữ cảnh), dùng cho chữ trên trang:
- *Lọc Haiku*: bỏ 4.343 / 4.580 đoạn nhận vào (94,8%), như nhau với mọi lựa chọn rerank (lọc chấm cả danh sách theo câu
  hỏi gốc); Q10 rỗng ở cả 7 cách chia (đúng mục đích: không đáp án); 0 ô đáp án đúng bị lọc Haiku loại → ghi chú lọc nói
  "usually drops most passages" chỉ khi hơn nửa số cặp câu hỏi–đoạn có điểm < 2 (đếm trên file đang mở).
- *Lọc gần trùng*: cosine cao nhất mỗi cách chia whole 0,6960, post 0,8010, fixed 300 0,7039, fixed 500 0,7497, fixed
  800 0,8035, recursive 500 0,7436, semantic 0,7456 → ngưỡng 0,95 mặc định bỏ 0 đoạn; 0,80 bỏ 20; 0,70 bỏ 262; 0,60 bỏ
  1.408 (không rerank). Trang tính cosine cao nhất của cách chia đang chọn và nói ngưỡng hiện tại "drops nothing" hay
  "can drop passages" (so `≥` như engine), Limits nói 0,95 không bỏ gì trên mọi cách chia.
- *MMR (λ = 0,5)*: 518 / 700 dòng top 10 bị dời (không rerank); có hoà ở một lượt chọn ở 7 dòng top 10 (không rerank),
  24 (Haiku), 0 (cross-encoder); rerank + MMR: 396 (cross-encoder) / 298 (Haiku) dòng top 10 mang 2 mũi tên → lý do
  phương án (2).

*Tự kiểm trước review* (13 trạng thái × 1440 + 375, đo tràn dòng đoạn ở 375 / 768 / 1024 / 1440): 3 lỗi đã sửa — (1) nút
"Reset the sliders to N = 20, threshold = 0.95, λ = 0.5, K = 10" (`ActionButton` nowrap) rộng hơn khung 375px, trang
cuộn ngang → "Reset the sliders to their defaults" (mặc định đã ghi ở ghi chú từng thanh); (2) Key number "Passages
shown" ghi "Only 3 passages were ranked" / "No passage was ranked" khi lọc Haiku bỏ 62 / 65 đoạn đã xếp hạng →
`shownNote` có nhánh "left after the filters"; (3) chú giải "Keep / drop" + thuật ngữ "Claude Haiku score" nói nhãn
"never removes a passage" — giờ lọc Haiku bỏ đoạn < 2 → nói nhãn tự nó không bỏ, bộ lọc ở khối 08 mới bỏ.

*Review vòng 1 commit 3* (code, copy, ux, consistency-auditor) — 4 CHẶN đã sửa: (1) MMR nhận đúng 1 đoạn (engine trả
nguyên, `mmr.ts` — ADR-0041 "giữ nguyên") nhưng trang gắn "MMR value at its pick" lên điểm bước trước (VD logit
−8.225464; code-reviewer đo 120 / 1.260 cấu hình có MMR, copy 89 / 840) → `mmrPicked` chỉ lấy dòng có `tiedAtPick`
(engine chỉ đặt ở lượt chọn thật), câu MMR trên danh sách chỉ hiện khi có lượt chọn thật (code + copy); (2) chú giải "Not
reranked … keeps its rank" sai khi bộ lọc đánh số lại đuôi (post, Q2, cross-encoder + lọc Haiku: "rank 7", hạng lúc tìm
33; đo 72 / 280 cấu hình) → `notRerankedRule` nói hạng được đếm lại khi bộ lọc đã bỏ đoạn (code); (3) bản đồ bước 9
"judged off-topic" — lọc bỏ cả điểm 1 "same topic but no help" (403 / 4.050 cặp bị bỏ) → "scored below 2 (not even a
partial answer)" (code + copy); (4) Method "no arrow … when d is not reranked" sai khi chỉ bật MMR (mọi dòng đều không
rerank mà vẫn có mũi tên) → "marked “not reranked” (below the top N when reranking is on)" (ux). Test cho (1)–(3), đột
biến đỏ.

**NIT vòng 1 commit 3 (không sửa trong commit này, Thy xem):**
- *Chữ (copy + code)*: câu mục đích + Method "Each passage that reranking or MMR moved shows…" — mọi đoạn qua bước đều
  có dấu, kể cả không đổi chỗ → "goes through … an arrow if it moved"; "two filters" chưa nói lọc gì; nhãn lọc Haiku
  "below 2" khi chưa biết thang (→ "below 2 of 3: not even a partial answer"); ghi chú lọc Haiku dồn 3 bổ ngữ, nên %
  (95%); "Drops none" ngay trên "can drop passages" đọc như mâu thuẫn (→ "the closest pair … when both are in the list");
  nhãn λ vòng (→ "weight on relevance versus variety (1 = relevance only)"); "No post-retrieval step is on" khi Top-K
  luôn chạy; câu trả lời nhiều bước dồn 4 tên bước + lặp "rank … from rank" (→ "With these 4 steps on, …" — **Thy
  quyết**); Key number lọc thiếu "the", ghi chú lặp số khi một bộ lọc ("All by …"); "Passages shown" "fewer than the 10
  the page shows" tự mâu thuẫn khi trang hiện 3 (→ "fewer than K = 10", cả nhánh "were ranked"); chú giải "before and
  after" khác "in and out" của Method; chú giải "Keep / drop" dòng MMR không còn hiện điểm Haiku làm căn cứ + "Haiku
  score" khác thuật ngữ "Claude Haiku score"; Method lọc Haiku "tied passages stay tied" (chỉ khi còn ≥ 2); thêm dòng
  Method "a list of 0 or 1 passage is passed through unchanged"; Limits thêm rủi ro ADR-0041 "2 đoạn hoà lại gần trùng →
  mã chunk quyết định" (**Thy quyết**); `filtersDroppedNote` không nói lọc gần trùng "did not run" khi lọc Haiku làm
  rỗng; dòng MMR sau rerank Haiku vẫn hiện keep/drop; công thức "ranges in and out overlap" với MMR chỉ xét khoảng vào
  (consistency-auditor); dời câu nguồn mặc định (LangChain, "not calibrated") xuống Method để câu trả lời lên gần
  (**Thy quyết**, PR sau).
- *Trình bày (ux-reviewer, máy đo PASS 0 vi phạm)*: thanh tỉ lệ Key number "Passages dropped by filters" co về 0–3px ở
  375 và chữ nowrap tràn ô 5–14px (Q10 cách mép hộp ~6px) → chữ ngắn hơn hoặc sửa `KeyNumbers` (`min-w` thanh + chữ
  xuống dòng) cho mọi số sau này; "rerank: 12 ▲ 7" ngắt "▲ 7" xuống dòng riêng giữa 2 dấu, dễ gán nhầm cho MMR
  (`MovedMark`); Key number lọc chưa có `term`; `Step` trùng `Control`; nhãn kép "Top-K cut (…)" + "K: …"; ký hiệu "▲▼"
  tràn ô chú giải 7px + mục "Tied" hiện khi không dòng nào hoà (có từ commit 2); "0.7" cạnh "0.95" (định dạng chung với
  k1 / b); `gap-6` khối 08 vs `gap-5` khối 03 / 06; **Thy quyết**: khối điều khiển dài ~1.050px (1440) / ~1.900px (375)
  trước "Answer" → nâng 5 nhãn bước lên vai heading thật (h3) để quét?
- *Docs (consistency-auditor)*: bảng bản đồ bước hàng 9 (`ui-contract-audit.md` mục `/rag-pipeline`) còn ghi "Còn: lọc
  gần trùng / Haiku, MMR → commit 3".
- **Đề xuất luật (code-reviewer, lặp lần 2 — "câu cũ đúng ở trạng thái cũ, sai khi bước mới mở trạng thái mới":
  "never removes", "keeps its rank")**: mỗi bước pipeline mới → grep câu chú giải / Method có `keeps`, `never`, `always`,
  `only` quanh đối tượng bước đó chạm, và test tham số hoá cho trạng thái mới; nhánh đặc biệt của engine (≤ 1 dòng, rỗng)
  phải có ca trong test lớp trang. **ux-reviewer**: `ux-shots` thêm phép đo thanh tỉ lệ Key number ≥ 24px + nowrap không
  vượt cha, kèm trang mẫu + 1 trạng thái tương tác. Cả hai cần Thy duyệt phạm vi (luật máy = việc riêng).

*Review vòng 2 commit 3* — 0 CHẶN (code, copy, ux, consistency-auditor; agent mới, chỉ soát 4 bản sửa). code-reviewer
quét engine thật (6.384 lần chạy có MMR: `tiedAtPick` null chỉ khi MMR nhận ≤ 1 đoạn, 780 lần; không lọc thì 0 dòng đuôi
đổi hạng). NIT mới:
- *Chữ*: chú giải đuôi khi có lọc "counted again" vs Method "numbered again" (một khái niệm hai tên) + nên thêm "so it can
  differ from its rank in block 07" (**Thy chọn** a / b); 34% dòng đuôi (2.440 / 7.100) vẫn giữ hạng vì đoạn bị bỏ nằm
  dưới → "may change after the filters drop passages above it"; Method "below the top N" bỏ sót đoạn hoà với đoạn thứ N,
  "when reranking is on" thừa; bản đồ bước 9 một câu ~60 từ, "nearly copy" → "nearly duplicate" (**Thy chọn** tách 2
  câu hay giữ giọng 1 câu như các bước khác); "· · not reranked" (có từ commit 2).
- *Trình bày (ux, máy đo PASS 0 vi phạm, gợi ý không đổi)*: MMR nhận 1 đoạn vẫn hiện mục chú giải "Moved by reranking or
  MMR" (6 dòng ở 375) dù không có mũi tên → chỉ hiện khi có ≥ 1 mũi tên, hoặc không gắn dấu MMR khi MMR nhận ≤ 1 đoạn;
  `MOVED_RULE` chỉ nêu một lý do không mũi tên (khoảng chồng nhau).
- *Test (code-reviewer)*: phần nối `picked` / `filtered` vào component chưa có test (gỡ dây nối vẫn xanh) — giới hạn đã
  biết, cùng NIT test nối dây của commit 1–2.
- **Đề xuất luật (code-reviewer)**: nhãn hiển thị đọc từ trường engine đặt riêng cho bước, không suy từ "có mặt trong
  output" (lỗi `mmrPicked`).

**Commit 4 — PR 4a (thuật ngữ, bản đồ, ảnh README + 5 lựa chọn chữ, 2026-12-10).** Thy chọn 2026-12-10 "làm commit 4
theo đề xuất" — cả 5 phương án Claude khuyên, lý do:
- Câu trả lời khi bật nhiều bước: **giữ kể đủ tên bước** (không "With these 4 steps on") — người đọc mới không phải nhớ
  "4 bước" là bước nào.
- Limits khối 08 **thêm rủi ro ADR-0041**: đoạn chung khoảng hạng đứng theo thứ tự cố định (mã chunk, `rank.ts`), lọc
  gần trùng chỉ so với đoạn đã giữ ở trên → trong 2 đoạn gần trùng nhau, chỉ đoạn đứng sau có thể bị bỏ vì đoạn kia; thứ
  tự đó, không phải nội dung, quyết định (bản cuối sau review vòng 2).
- **5 tên bước khối 08 thành tiêu đề h3 thật** (20px, vai "tiêu đề mục trong khối" như `SubSection`), câu "làm gì" xuống
  dòng ghi chú (`POST_STEPS`) — khối điều khiển dài ~1.050px (1440), cần quét được. `ux-shots` PASS, số gợi ý trang RAG
  không đổi (375: 88, 1440: 3).
- Chú giải đuôi "not reranked" khi có lọc: **thêm vế** "so it can differ from its rank in block 07" (phương án a).
- Bản đồ bước 9: **tách 2 câu**, "nearly copy" → "nearly duplicate".

Phần thẻ mục (4): thuật ngữ — "Hybrid" hết "by rank, not by score" (sai từ commit 1), mục mới "Weighted fusion, DBSF",
"Metadata filter", "Haiku relevance filter", "Near-duplicate filter", "MMR", "Rank going in, arrow (▲ / ▼)"; nhóm 3
"Reranking" → "After retrieval" (mọi bước khối 08). Bản đồ: ghi chú Stage 2 thêm "rerank, filter or reorder". README ×3:
chú thích ảnh kể bước viết lại câu hỏi, lọc metadata, các bước sau khi tìm; dòng AI / LLM bỏ "rewrites are stored for a
later version" (sai từ PR 3a — khối 06 đã tìm bằng câu viết lại); Tech stack "RRF / weighted / DBSF fusion, …, filters,
MMR". Ảnh `docs/screenshots/rag-pipeline.png` chụp lại. `docs/claude/architecture.md` nhắc khối 08; bảng bản đồ bước
hàng 9 ở trên hết "Còn: … → commit 3". Tự kiểm: 13 trạng thái khối 08 × 1440 + 375 (0 lỗi console), tràn dòng đoạn 0
ở 375 / 768 / 1024 / 1440.

*Review vòng 1 commit 4* (code, copy, ux) — 2 CHẶN đã sửa: (1) bản đồ bước 9 "nearly duplicate a passage ranked above
them" sai luật engine — `nearDuplicateFilter` chỉ so với đoạn **đã giữ** (A ~ B, B ~ C, A ≁ C: B bị bỏ, C được giữ) →
"kept above them" (copy; code + ux cùng thấy, xếp NIT); (2) dòng Limits mới "Tied passages are listed in a fixed order
that has nothing to do with the question" sai với hoà ở một lượt chọn MMR (theo thứ tự bước trước, phụ thuộc câu hỏi; λ
= 0 lượt đầu mọi giá trị 0) → hằng `TIED_NEAR_DUPLICATE_LIMIT` chỉ nói đoạn chung khoảng hạng ("3–4", theo vị trí khi
chia), gọi tên "the near-duplicate filter" (code). Test cho cả hai, đỏ khi gỡ. ux-reviewer: máy đo PASS, 0 CHẶN; 5 h3
mới đo 20px w600 ở 3 khổ, thứ bậc h2 → h3 → box-title không nhảy cấp, số gợi ý không đổi.

**NIT vòng 1 commit 4 (không sửa trong commit này, Thy xem):**
- *Chữ (copy + code)*: thuật ngữ Metadata filter "topic, month **or** part … matches" đọc như HOẶC giữa trường — engine
  VÀ giữa trường (`METADATA_RULES` nói đúng) → "matches every field you set"; câu đó cũng nên nói điểm weighted / DBSF
  có thể đổi (chuẩn hoá trên đoạn còn lại); ghi chú Stage 2 "find" thiếu tân ngữ, 2 chữ "then", gợi ý lọc metadata chạy
  sau bước tìm; "below 2" ở bước 9 gõ tay (nên `RERANK_KEEP_MIN_SCORE`, có từ trước); Hybrid lặp "combines" 3 lần;
  DBSF "spread" → "standard deviation", "as Qdrant does" → "with Qdrant’s formula" (tập tính μ, σ khác Qdrant); lead
  nhóm 3 "The steps block 08 can run" đọc vấp; Reranking "a second model" (dense cũng là model) → "a slower model that
  reads the question and each passage together"; `notRerankedRule` một câu 4 ý → tách 2 câu; README chú thích "choose …
  a rewrite" → "a way to rewrite", "two filters" → kể tên; README dòng AI / LLM "instead of the question" — Expand /
  Step-back tìm kèm câu gốc, HyDE là bài giả → "the page can search with".
- *Trình bày (ux)*: `Step` tự dựng phần đầu của `SubSection` (2 nhịp cho cùng vai h3 trong khối 08) → biến thể
  `compact` của `SubSection` (C2); tên nhóm nút (`ToggleGroup label`) trùng tiêu đề h3 → trình đọc màn hình đọc 2 lần
  (cần `aria-labelledby`, sửa `AppBlock.tsx`); ghi chú lọc Haiku 2 câu dồn 2 số → tách 2 dòng.
- *Test (code)*: test thứ tự chỉ kiểm hằng `POST_STEPS`, thứ tự hiển thị viết tay trong JSX (đổi chỗ 2 `<Step>` vẫn
  xanh); câu thuật ngữ mới không có test.
- **Thy quyết**: (a) một tên cho dấu ▲ / ▼ — thuật ngữ "Rank going in, arrow" vs chú giải `MOVED_NAME` "Moved by
  reranking or MMR" (copy khuyên đổi thuật ngữ cho khớp chú giải); (b) λ mặc định ghi "LangChain’s default" thay "a
  design choice"; (c) README "10 fixed questions" chưa nhắc câu tự gõ (từ PR 3b) — để PR chạm README sau; (d) vị trí
  ANSWER khối 08 sau ~1.050px điều khiển (C1; ux khuyên thêm dòng tóm tắt ANSWER dưới câu mục đích, giữ `AnswerRow` sau
  các bước) — PR 4b hoặc PR bố cục riêng.
- **Đề xuất luật (code, lỗi "tied" 2 nghĩa lần 2)**: mọi câu chung về "tied passages" ở khối 08 phải nói loại hoà (chung
  khoảng hạng hay hoà ở lượt chọn MMR) — `[[forbid]]` hoặc rule; cần Thy duyệt phạm vi.

*Review vòng 2 commit 4* (agent mới, chỉ phần vừa sửa) — copy-reviewer 0 CHẶN; code-reviewer 2 CHẶN cùng gốc với chặn
(1) vòng 1, đã sửa: lọc gần trùng chỉ so với đoạn **đã giữ**, nên đoạn xếp trước vẫn có thể bị bỏ (A ~ B, B ~ C, A ≁ C,
B và C hoà: B bị bỏ, C được giữ — test engine `test_near_duplicate_filter_compares_only_with_kept_passages`): (1)
`TIED_NEAR_DUPLICATE_LIMIT` "keeps the one listed first" → "compares a passage only with the passages kept above it, so
… only the one listed second can be dropped because of the other"; (2) thuật ngữ Near-duplicate filter "The passage that
ranks higher is the one kept" → "Of two near-duplicates, only the one listed lower can be dropped because of the other".
Test trang khoá câu mới, cấm "keeps the one listed first".

**NIT vòng 2 commit 4:** bản đồ bước 9 "each passage that reranking or MMR moves shows how far it moved" rộng hơn engine
(không mũi tên khi khoảng hạng chồng nhau — `MOVED_RULE` nói "may not have moved") → "clearly moved" (**Thy chọn**); câu
2 bước 9 dồn 3 ý (MMR, mũi tên, cắt K) → tách 3 câu (**Thy chọn**); vế "drop passages Claude Haiku scored" thiếu "that"
song song với vế sau; test `TIED_NEAR_DUPLICATE_LIMIT` không kiểm hằng nằm trong `postLimits` (hàm ở `.tsx`, driver chỉ
nạp `ragPage.ts` → chuyển `postLimits` sang `ragPage.ts`). **Đề xuất luật (code, lỗi "lọc gần trùng giữ đoạn xếp trên"
lần 2)**: `[[forbid]]` cho "ranks higher is the one kept" / "keeps the one listed first" / "ranked above them" trong
`src/dashboard/**`, kèm câu đúng cùng từ khoá làm ca không chặn nhầm — cần Thy duyệt phạm vi.

*Review vòng 3 commit 4* (agent mới, trần 3 vòng) — copy-reviewer 0 CHẶN (2 câu đúng engine, kể cả chuỗi A ~ B ~ C và
hoà); code-reviewer quét mọi câu hiển thị về lọc gần trùng (`src/dashboard/src` + README ×3): 0 câu sai, nhưng 1 CHẶN ở
**comment code** (không hiện trên trang) trên `TIED_NEAR_DUPLICATE_LIMIT` còn ghi "Lọc gần trùng giữ đoạn đứng trước" —
đã sửa thành "chỉ so với đoạn ĐÃ GIỮ đứng trước…". Theo quy tắc (vòng 3 còn CHẶN → dừng, báo Thy): báo Thy, chưa chạy
vòng 4. **NIT vòng 3:** Limits "listed second" vs thuật ngữ "listed lower" (2 tên; "second" dễ đọc thành hạng 2) +
câu Limits 3 ý, "decides it" mơ hồ → tách câu, "only the lower one … decides which"; ADR-0041 dòng 334 / 359 "lọc gần
trùng giữ đoạn đứng trước" cùng lỗi (ADR đã chốt — đính chính khi PR sau chạm ADR-0041; bảng dòng 216 ghi đúng "đã
giữ"); câu thuật ngữ Near-duplicate trong `.tsx` không có test (luật `[[forbid]]` đề xuất ở vòng 2 sẽ giữ được).

### Landing + trang RAG nói rõ đích đến: knowledge base → chatbot cho follower (thẻ + chữ Thy duyệt 2026-12-11)

Thy hỏi 2026-12-11: từ landing tới các trang, đã thấy rõ mục tiêu chưa (knowledge base cho chatbot gắn vào thương hiệu
cá nhân)? Đo trên landing live cùng ngày: "chatbot" hiện 1 lần trong ~3.500 từ, ở dòng 13px cuối Approach; trang RAG chỉ
có 1 gạch đầu dòng ở Limits khối 01 ("a separate assistant"). **Thy quyết:** chatbot dành cho **follower** (khớp RQ-07
+ bộ câu hỏi follower ở `docs/roadmap.md` E / F), không phải cho nhà tuyển dụng; trang RAG mang một tên, **"demo"** —
cho thấy ngay đây chưa phải sản phẩm cuối (đóng NIT (4) của mục "Landing nói rõ kênh nào").

**Commit 1 — landing:**
- **Hero**: eyebrow "… + RAG PIPELINE DEMO"; đoạn 3 mới của pitch: "Unthreaded is heading toward a knowledge
  base: one searchable collection of the channel's content units and Thy's answers to followers. Once its search passes
  a quality test, a chatbot on Thy's own website will use it to answer followers."
- **Meta description**: "An AI product built on one real Threads channel, @thydilammuon: NLP topic analytics and a RAG
  pipeline demo today, a knowledge base and a chatbot for followers next." (đóng NIT (1) "statistics first" rời).
- **Problem**: câu dẫn thêm "The third matters to followers too: what they want to ask may already be answered in an old
  post, or in a reply under it." — 3 câu hỏi cũ chỉ có góc nhìn người làm kênh.
- **Approach**: dải "Where this leads" thay dòng 13px; câu + link tới demo chuyển từ lớp 03 xuống bước 1 của dải (không
  nói 2 lần). Chatbot mang pill `next` như knowledge base (UI-0001-status-labels chỉ có 3 nhãn; thứ tự nói bằng chữ
  "Built only after the knowledge base passes its test").
- **About**: bio thêm câu cuối "The next step is to make those posts, and her answers to followers, searchable for followers:
  first a knowledge base, then a chatbot."
- **How it works, node Claude API**: "cluster names and descriptions only" sai từ PR #41 (promise-audit 2026-11-12, mục
  2b.1) → kể thêm 4 việc Haiku tính sẵn cho demo.

**Chữ đã loại.** "Test bench" cho trang demo: khối 09 nói demo là minh hoạ, không phải đánh giá. Gọi demo là knowledge
base: demo đóng băng 19 content unit, knowledge base chưa có code (UI-0001-kb-next).

**Đo** (sau khi sửa 5 câu dưới đây). Pitch 3 đoạn, dòng dài nhất 856px ≤ 880px (X8), dòng cuối ngắn nhất 38% dòng dài
nhất của đoạn (1440px, đoạn 3). Nút "View live dashboard" của hero ở 375px bắt đầu ở 1.085px (màn 812px) — trước đây cũng đã nằm dưới màn hình đầu (NIT (2) cùng mục trên).

**Xem lại khi.** Knowledge base hoặc chatbot lên: đổi pill của dải + thì tương lai ở hero, About, meta + trang RAG (câu mở đầu,
Limits khối 01, bảng khối 09).

*Review vòng 1 commit 1* (4 agent) — consistency-auditor, copy-reviewer, ux-reviewer 0 CHẶN; code-reviewer 1 CHẶN đã
sửa: 2 khoảng dòng ở `ui-contract.md` (`#GRID` của UI-0001-dropped-scope, `#href` của UI-L20260903-landing-vs-app-routes)
trỏ ra ngoài đoạn code được nêu — `check` vẫn xanh vì tên neo còn nằm trong khoảng cũ; sửa luôn 6 khoảng lệch 1–3 dòng
cùng loại. Lỗi này lặp lại: thêm bằng chứng cho luật máy (a) ở `docs/status.md` 0a; bản mạnh hơn reviewer đề xuất:
`--fix-refs` dời cả 2 đầu khoảng theo diff so với HEAD, kể cả khi tên neo còn trong khoảng cũ.

**Thy đồng ý sửa 5 câu ngay trong commit này (2026-12-11)**, vì 2 câu đầu làm người đọc tưởng demo lớn lên thành
chatbot: hero "Where it is heading" ("it" đọc thành demo; "retrieval" chưa giải thích); câu dẫn của dải "Three steps from
a search demo to a chatbot"; bước Knowledge base lặp lớp 03 mà không nói hai thứ là một; "brand site" nghe như trang đã
có → "own website"; About "answers" chưa được nhắc trước đó.

**NIT vòng 1 commit 1 (để lại, Thy xem):**
- *Chữ (copy + ux + code)*: Problem "The third" trỏ tới câu chưa đọc; "RAG" chưa viết đủ chữ ở landing; meta 165 ký tự, chữ "next" ở cuối dễ bị
  cắt; node Claude API dồn 4 việc vào 1 câu, khoá "RAG demo" lệch tên "RAG pipeline demo"; 3 cách gọi cùng một điều
  kiện ("quality test" / "its test" / "quality checks").
- *Trình bày (ux)*: `gap-1.5` / `gap-2.5` lệch lưới 4px; ở 1024 tên "Chatbot for followers" xuống 2 dòng, thân chữ lệch
  ~23px so với cột bên (đưa pill lên hàng riêng như `Layer`); pill `live` không viền nên thấp hơn `next` 1px.
- *Tài liệu (auditor, code)*: `UI-0032-landing-layout` chưa nhắc dải; comment hero dài quá bề rộng; tên model Haiku gõ
  tay ở node Claude API.
- *Máy đo (ux)*: `ux-shots` chỉ chụp node mặc định của How it works; `LandingNav` dính che chữ trong ảnh từng khối.

*Review vòng 2 commit 1* (4 agent mới): 0 CHẶN → commit `4d96703`. **NIT vòng 2 (để lại, Thy xem):**
- *Chữ*: About lặp "followers … followers", 2 việc cùng gọi "the next step", câu cuối ở vài khổ rớt một mình "a chatbot.";
  bước Knowledge base của dải không có động từ chính; "questions from the knowledge base" đọc được 2 nghĩa; "Thy's own
  website" có thể nghe như trang đã có; câu dẫn của dải nói demo "shows how search works" cạnh lớp Search còn `next`.
- *Máy đo*: `ux-shots` không cuộn tới ảnh ở About nên ảnh chưa tải lúc chụp.

**Commit 2 — trang RAG:**
- **Một tên**: H1 "RAG pipeline demo" (trước: "RAG pipeline visualization"), eyebrow "Search · Retrieval" (bỏ "demo" lặp);
  route và tab giữ nguyên. Ghi ở ADR-0037 (dòng trạng thái), không viết lại D1.
- **Câu mở đầu** thêm: "This page illustrates the kind of search planned for the channel’s **knowledge base**: one
  searchable collection of its content units and the author’s answers to followers. A future chatbot will use it to answer
  followers." (bản duyệt viết "It illustrates"; đổi vì câu ngay trước nói về "passage").
- **Limits khối 01**: "a separate assistant" → "Answering followers is the job of a future chatbot, built only after the
  knowledge base passes its quality checks."
- **Khối 09**: bảng "From this demo to the chatbot" — 3 cột demo (live) / knowledge base (next) / chatbot (next), 4 dòng
  Content, Questions, Output, Bar to pass. Ghi chú "Only the demo exists today; the knowledge base comes next, then the
  chatbot." (bản duyệt: "Only the first column exists today."; đổi vì ở 375px bảng cuộn ngang, chỉ thấy cột demo). Ngưỡng
  recall@10 ≥ 0.80, nDCG@10 ≥ 0.60 ghi "Provisional" (`docs/roadmap.md` mục F: tạm, chốt sau baseline đầu) kèm
  "and better than keyword search alone" (cùng mục F: cận dưới CI > BM25-only).
- **Khối 10**: nhóm 5 "Measures for the knowledge base" với recall@10, nDCG@10 (công thức + nghĩa ký hiệu, luật N2); nói rõ
  trang không tính hai số này; câu dẫn của khối thêm ngoại lệ "except the two measures of group 5, which no block computes".

*Review vòng 1 commit 2* (4 agent): 0 CHẶN. **Thy đồng ý sửa ngay 6 câu + 2 link (2026-12-11)**, vì ngưỡng thiếu điều kiện
"hơn BM25" (cả 4 reviewer nêu) và bộ câu hỏi follower thiếu điều kiện rà soát quyền riêng tư (landing có nêu) làm người đọc
hiểu cổng dễ hơn thật; "knowledge base" in đậm mà chưa định nghĩa; "Thy" → "the author" (cách gọi của trang này); "them" trỏ
sang cột bị khuất ở 375px; "found" → "in the first 10" (hạng 11 không được tính). 2 link trong bảng dùng `TermMore` (C2).

**NIT vòng 1 commit 2 (để lại, Thy xem):**
- *Chữ*: câu dẫn khối 09 chưa nhắc bảng mới; "(real examples below)" nay cách ví dụ một bảng; câu dẫn khối 10 dài, chưa nói
  công thức của nhóm 5 nằm ngay đó; "To be defined: does each answer…?" trộn trạng thái với câu hỏi; eyebrow "Search ·
  Retrieval" gần trùng nghĩa; "is kept to ranked passages" cứng.
- *Công thức*: `log2` và `rel_i` trong chú giải chưa hiện chỉ số dưới; công thức là của một câu hỏi, phần lấy trung bình chỉ
  nằm ở câu chữ; "correct source" chưa nối với "correct answer (★)" của nhóm 4.
- *Code + tài liệu*: comment trên `DataTable` còn ghi 3 bảng (nay 4); comment `invariants.toml` còn tên trang cũ; nhóm 5 của
  khối 10 cũng phải sửa khi knowledge base lên (thêm vào "Xem lại khi"); bảng mới chưa có test.
- *Ngoài phạm vi PR*: README ×3 còn viết "Q&A assistant" (EN / FR / VI) thay vì chatbot cho follower.

*Review vòng 2 commit 2* (4 agent mới): 0 CHẶN → commit `120f9b1`. **NIT vòng 2 (để lại, Thy xem):**
- *Trình bày (ux)*: câu mở đầu trang nay 4 câu trong một đoạn căn giữa (trang app khác ngắn hơn nhiều) → tách 2 câu cuối
  thành đoạn riêng, cần `PageHeader` nhận 2 đoạn (ux-reviewer khuyên làm ở PR sau chạm trang này); ở 1024px ô ngưỡng xuống
  dòng giữa "nDCG@10" và "≥ 0.60"; ở 375px công thức `log2(i + 1)` gãy trong ngoặc.
- *Chữ (copy + code + ux)*: "planned for the channel’s knowledge base" có thể đọc thành knowledge base đã có → "future
  knowledge base"; "better than keyword search alone" chưa nói tiêu chuẩn (roadmap F: cận dưới CI > BM25-only) và ô chỉ nêu
  phần tìm kiếm của cổng; "those passages" vẫn trỏ sang cột bên → "the ranked passages"; "followers … followers" lặp ở câu
  mở đầu; khối 10 chưa có mục "Knowledge base".

**Commit 3 — ảnh README + status**: chụp lại `docs/screenshots/landing.png` và `docs/screenshots/rag-pipeline.png`
(`npm run screenshots -- landing rag-pipeline`, đã mở xem); chữ README ×3 không đổi.

### Sau `ml-review`: các lần gom cụm lại đã chạy một lần (RQ-01) — PR A (Thy duyệt chữ 2026-12-12)

Lý do: RQ-01 đã chạy 2026-11-04 nhưng 8 câu ở `/topics` + landing vẫn nói "have not been done yet" / "not measured yet".
Không ghi ADR (Thy chọn): chỉ báo lại sự thật lịch sử, chưa áp luật cho cách chia hằng ngày (ADR sau RQ-01).
`copy-reviewer` 1 lượt trên bản nháp (3 lỗi chặn: luật mô tả thiếu "tìm lại + ▲/▼", "in more than 9" bắt đảo nghĩa,
hợp đồng UI-0036 còn chữ cũ — đã sửa). Thy chọn không thêm số "4 / 11 topic tìm lại ≥ 75 / 100" (để ADR sau RQ-01).

- Limits khối 01 `/topics`: "Another UMAP seed can draw the topics differently. This was measured once, not on the current
  topics (see the stability block below)."
- Khối Stability, câu trả lời: "A topic that stands out on this page is at most a lead, not a finding: the current topics
  have not been rerun with other random seeds. The one check so far, on the topics of Nov 4, 2026, produced no finding."
- Khối Stability, 2 gạch đầu dòng (thay 1): "The rule a lead must pass is **fixed in advance**: it must stand out again, in
  the same direction, in at least 75 of 100 reruns with other random seeds and 3% of content units left out at random." ·
  "On the topics of Nov 4, 2026, no topic stood out to begin with. Across the reruns, the most often any topic stood out
  the same way (same rate, same direction) was 9 of 100, far below 75."
- Hàng "Stability across random seeds": nhãn tròn "not measured yet" → "not on this run"; câu dưới thêm "The reruns were
  done once, on the topics of Nov 4, 2026, not on this run."
- Khối Stability, Limits: "…The planned reruns separate them: … They have not been done yet." → "…Reruns separate them:
  … They were run once, not on the current topics." (khung xem trước Thy duyệt lược phần giữa; chữ "planned" bỏ theo bản
  nháp đã qua `copy-reviewer`, báo Thy sau khi áp)
- Landing panel Proof, Limits: "A result becomes a finding only after it passes **a stability rule across random seeds**,
  fixed in advance. The rule was applied once, to the topics of Nov 4, 2026: no topic stood out that day, so none passed.
  It has not been applied to the current topics."
- Bảng công thức, "Random seed" (đuôi): "Another UMAP seed can draw the topics differently. How much they change
  (stability across seeds) was measured once, on the topics of Nov 4, 2026, not on the current ones."
- Bảng công thức, "Lead vs finding" (đuôi): "The rule was applied once, to the topics of Nov 4, 2026: that day no result was
  a lead, so none passed. The current topics have not been rerun, so a result here is at most a lead."
- README ×3 (cùng PR): velocity / longevity không còn ghi "Live" — "Four are live: popularity, engagement, share rate and
  conversation. Velocity has tested scoring functions that no endpoint or page uses yet; longevity is specified only."

### `/rag-pipeline` PR 4b — So A/B (thẻ Thy duyệt 2026-12-12)

Phạm vi + 2 lựa chọn của Thy (khác cách chia → không phán; giữ A bằng nút): `docs/status.md` mục Next 0a, ADR-0042.
Khối mới là khối 09; About this demo → 10, Terms → 11. Các mục cũ ở trên ghi "khối 09" / "khối 10" theo số lúc đó
(About / Terms) — giữ nguyên vì là lịch sử.

**Commit 2 (`24d4b46`) — ADR-0042 + luật 5 của `compareAB`.** Review: consistency-auditor 1 chặn (bảng
`docs/decisions/README.md` thiếu ô Ngày, đã sửa), code-reviewer 0 chặn. NIT: comment `overlaps` trong `rank.ts` còn ghi
"A/B bước 5" (nay là luật 6); luật `[[forbid]]` `ADR0042-five-ab-rules` có 2 nhánh ("A/B 5 bước" / "đủ 5 bước A/B")
chưa có ca khớp; thân ADR-0041 (dòng ~259) "bước 4–5" — chấp nhận, ADR đã chốt không sửa.

**Commit 3 (`d6f9e74`) — khối 09 "Compare two settings (A/B)"** (bản phác Thy duyệt 2026-12-12, chỉ component có sẵn):
nút "Keep current settings as A" / "Clear A" (`ActionButton`); A = mọi lựa chọn trừ câu hỏi (đổi câu hỏi → A chạy lại
trên câu mới), B = trang như hiện tại; phán quyết trong `AnswerRow` trải đủ bề rộng; bảng A | B (`DataTable`, tách ra
`RagDataTable.tsx`) chỉ hiện dòng cài đặt khác nhau + cách chia luôn hiện + hạng đáp án, số đoạn trước top-K, đoạn đầu;
Method 8 bước (giữ A, thứ được so, 6 luật theo đúng thứ tự `compareAB`) + Limits 5 gạch; thuật ngữ "A/B comparison, no clear winner".

**Chữ Thy duyệt 2026-12-13** (popup, cả 4 theo lời khuyên):
1. Khác cách chia: "No clear winner: A and B use different chunking methods (65 passages against 19), so a rank does not
   mean the same on both sides. Each side’s rank is in the table." Thay câu nháp ADR-0042 ("cut the posts differently,
   so their ranks count different units"): "units" lẫn với "content unit", "No chunking" không cắt gì; số đoạn đọc từ
   file cho người đọc thấy vì sao hai hạng không so được.
2. "used BM25 only" (khớp chữ của hợp đồng UI-0038), không "ranked by BM25 only".
3. Dòng Context giữ lại, ô ghi "not used with No chunking": bảng không giấu một cài đặt người đọc vừa đổi, và nói luôn vì
   sao nó không tác động.
4. Hoà / khoảng hạng chồng nhau có chữ "rank" + hạng chung: "No clear winner: both sides rank the correct answer at rank
   1, a tie." · "…A ranks the correct answer at rank 3–4 and B at rank 4–5, so both could be at rank 4." · "B wins: it
   ranks the correct answer at rank 1, higher than A’s rank 6–7." Số trần "3–4" không nói là hạng; hạng chung cho thấy
   vì sao không bên nào thắng.

**Số đo trong Limits (Expand so với No rewrite)** — đo 2026-12-13 trên `demo.json` sha256 `2b7c46f4e064`, script
`data/rag_demo/measure/expand_ab.mjs` ở thư mục chính (gitignored; tham số: URL thư mục `ragDemo/` + đường dẫn
`demo.json`): 63 ca, Expand thắng 12 (cả 7 ca của Q6), No rewrite thắng 7 (5 ca của Q1), 44 không phân thắng
thua. Số tĩnh — đổi file demo thì đo lại.

**Review commit 3.** Vòng 1: 3 chặn, đã sửa — (1) thuật ngữ A/B chỉ kể 3 / 5 lý do "no clear winner" (code + ux); (2)
câu khoảng chồng "either side could be higher" sai khi hai khoảng chỉ chung một đầu (copy); (3) câu BM25 only chỉ nêu 1
trong 2 nguyên nhân + chữ "also" (copy). Vòng 2 (agent mới): 0 chặn, `ux-shots` PASS. Vòng 3 (sau chữ Thy duyệt): code /
copy 0 chặn, ux PASS, 0 vi phạm máy đo.

**NIT commit 3 (không sửa trong PR này; Thy xem, sửa ở PR chạm file sau):**
- *Chữ khối 09*: câu khi chưa có A lặp câu mục đích, "blocks 03 to 08" tính cả khối câu hỏi; ghi chú dưới nút trùng ý;
  câu tự gõ chưa nói cả hai bên bị ép dùng BM25; "in progress" là chữ nội bộ; câu "unranked" có thể trỏ tới bảng; "B
  (this page now)" → "current page"; ghi chú của mục con còn cụt; "Passages before the top-K cut" → "Passages kept…";
  "First passage" → "Top passage (rank 1)"; thuật ngữ nên "at least one side has no rank yet"; câu mục đích gọn hơn;
  khoảng hạng giống hệt nhau đọc "rank 3–4, a tie" (chưa chắc là hoà); "filtered out at:" có dấu hai chấm giữa câu.
- *Method and limits*: "both filters" mơ hồ; "decide… decides"; luật 1 ghi cứng "Q10", Limits ghi cứng "9 questions" /
  "all 10" (nên đếm câu có `rule != none`); luật 3 lời khuyên lệch nhẹ với câu trả lời; luật 4 "does not depend on how
  passages are counted"; luật 5 chữ "cut" không hợp với No chunking, chưa nói ca 2 cách chia cùng số đoạn; luật 6 "lower
  rank" / "including one end"; Limits gạch 2 + 3 nên tách lại; chưa nói hệ quả của việc phụ thuộc Haiku / MMR.
- *Code / test*: không có test nối `pinnedView` / `effectiveSettings` (gỡ đi có thể làm crash trang mà test vẫn xanh);
  `abAnswer` chưa có nhánh `never` (kiểm đủ mọi lý do lúc biên dịch); không có test thuật ngữ phủ mọi `NoWinnerReason`;
  test nối dây cho mọi cách chia cùng 3 đoạn nên không phân biệt số đoạn của A và B (cắt "whole" còn 1 đoạn → assert
  `{a: 1, b: 3}`); Fusion / α vẫn hiện khi Hybrid rơi về BM25 (chỉ file định dạng 2); hạng từng bài của Q3 / Q7 chưa hiện
  trong A/B; "tied at this pick" thiếu "with N others".
- *Trình bày*: ô "First passage" cao 6 dòng ở 375px; `ux-shots` chưa chụp các trạng thái A/B (Claude chụp tay 8 trạng
  thái × 1440 / 375).
- **Thy quyết**: (a) 2 cách chia cùng số đoạn (Fixed 300 và Semantic, cùng 102) ra "102 passages against 102" — đúng kỹ
  thuật (ranh giới khác) nhưng dễ hiểu lầm; gợi ý "(both 102 passages, cut at different places)"; (b) ADR-0042 dòng
  62–63 vẫn ghi câu nháp — thêm 1 dòng "chữ đã duyệt: xem UI-0042" ở dòng Trạng thái (như ADR-0038) hay để nguyên;
  (c) README ×3 chưa nhắc khối A/B.
- **Đề xuất luật máy** (lỗi reviewer bắt lần 2 → máy): (1) câu giải thích một điều kiện "hoặc" phải kể đủ mọi nhánh —
  test thuật ngữ phủ mọi `NoWinnerReason` + `never` trong `abAnswer` (lỗi thuật ngữ thiếu lý do bị code + ux cùng bắt);
  (2) test nối dây A/B dùng 2 cách chia có số đoạn khác nhau (cùng họ "passage ≠ id fixture"); (3) mỗi hàng bảng
  `docs/decisions/README.md` đủ ô + ngày khớp ngày trong ADR (commit 2).

### Sửa 4 câu kỹ thuật sai trên trang live (Thy duyệt chữ 2026-12-14)

Lý do: audit biên tập + `ml-review` 2026-12-14 (báo cáo riêng tư `data/audits/content-edit/2026-12-14/SUMMARY.md`
mục 3); Claude chạy lại xác nhận từng lỗi. Không ghi ADR: sửa câu sai sự thật, không đổi quyết định. Vòng 1:
`copy-reviewer`, `code-reviewer`, `ux-reviewer` 0 lỗi chặn; `code-reviewer` bắt thêm định nghĩa median thứ 4 (bảng
thuật ngữ `/topics`) — sửa cùng commit. Thy chọn 3 câu qua câu hỏi (bản ngắn / nói rõ views / ghi rõ thư viện).

- Định nghĩa median (Method `/overview` mục "Median and middle half", Method `/analytics` khối 01, Method khối "one
  content unit vs the channel" trên `/analytics` + panel hero landing): "The median is the rate of the middle content
  unit once they are sorted by that rate." (sai khi n chẵn: `statistics.median` lấy trung bình 2 bài giữa) → "Half the
  content units have a rate at or below the median, half at or above it."
- Bảng thuật ngữ `/topics` "Median, IQR, n": "The median is the middle rate of a group: half its content units are
  above, half below." (sai khi n lẻ: bài giữa không trên, không dưới) → "Half a group's content units have a rate at or
  below the median, half at or above it."
- `/overview` khối 01, gạch cuối: "…not a pooled total, so one breakout content unit cannot move it much." (sai khi n
  nhỏ: cửa sổ mặc định n = 3, thay bài giữa bằng 1 bài bứt phá → median +49 %) → "…not a pooled total, so each content
  unit counts once, whatever its views."
- `/overview` Limits: "…so numbers can be up to a day old; …" (khoảng hở lớn nhất giữa 2 lần đọc: 51.9 h trong 30 ngày,
  111.6 h từ 31/8) → "…so numbers are usually less than a day old; …" (câu chuẩn của luật `ADR0035-old-refresh-limit`;
  thời gian số liệu mới nhất đã cũ > 24 h: 6.9 % của 30 ngày, 9.9 % từ 31/8).
- Bảng thuật ngữ `/topics` "HDBSCAN", công thức: "core(x) = distance from x to its k-th nearest neighbour (x itself
  counts as the first)" → "… (not counting x itself, as in the hdbscan library)". Thư viện `hdbscan` 0.8.44 truy vấn
  `k = min_samples + 1` gồm cả x rồi lấy láng giềng cuối; bài báo gốc (Campello 2013) và scikit-learn đếm cả x — nêu
  tên thư viện để người đọc chuyên môn không tưởng trang sai.
- **NIT (không sửa trong PR này):** thuật ngữ `/topics` "Medians resist outliers: one breakout content unit moves a
  mean a lot and a median very little." (đúng kiểu sách giáo khoa, n ≥ 4 mỗi topic; cùng họ câu vừa sửa — Thy xem ở
  Lượt 2) · Limits `/overview` gọi đúng tên chip "data as of" thay "the time at the top of the page" · công thức mono
  xuống dòng không thụt lề ở 375 px (đuôi dòng `core(x)` trông như dòng riêng) · "re-read" gãy "re- / read" ở 375 px ·
  "neighbor" (`LandingTechStack.tsx`) vs "neighbour" (`TopicMethods.tsx`, `RagPipelineView.tsx`) · content unit
  `18117744790996401` không được đọc lại từ 2026-10-12 (có thể bài đã xoá — số đứng yên vẫn vào median; kiểm ở PR khác).
- **Đề xuất luật máy:** `[[forbid]]` câu định nghĩa median "middle rate / rate of the middle content unit" (lỗi gặp ở 4
  chỗ), kèm test câu đúng không bị bắt.

### PR gọn chữ toàn site — ADR-0043 (Thy duyệt thẻ phạm vi 2026-12-15)

Commit 1 `d7b7456` (cơ chế): bỏ câu meta dưới mọi hộp "Method and limits" (24 chỗ); hộp Method đóng sẵn chỉ trên
`/rag-pipeline`, dòng tóm tắt "Covers: <tên mục>" (Thy chọn; "Steps:" bị bỏ vì có hộp liệt kê luật, không phải bước);
bảng Terms `/topics` + `/rag-pipeline` đóng sẵn, nút "Show all N terms" / "Hide all terms"; bản gọn khối Proof trên
landing (`landingKeep`, `landingNumbers`); máy đếm từ lớp mặc định W1 trong `ux-shots` + `copy-budget.json`. 2 vòng
review: vòng 1 bắt 5 lỗi chặn (link `#term-` chết khi bấm lại sau Hide; crash với "#%"; landing mất câu loại trừ
`UI-0011` + cảnh báo seed ARI; fixture không thử ngưỡng 30 %) — đã sửa; vòng 2 sạch.

- **NIT (không sửa trong commit 1, sửa ở commit chạm file đó sau):** luật `ADR0043-method-meta-note` trong
  `invariants.toml` mục `fix` còn ghi "Steps:" (đã đổi thành "Covers:") · "Covers:" không nhắc phần limits; "Covers:
  Reference" / "Dots" mơ hồ · landing Proof khối 03 hở ~250 px dưới cột trái · `landingKeep` chọn theo chỉ số dễ gãy khi
  thêm / bớt gạch → thêm test DOM kiểm landing Proof còn đủ câu hợp đồng · so ngân sách W1 chưa có fixture riêng, mép
  30 % chưa ghim · `ragPage.ts` `BM25_SLIDER_NOTE` "the limits below" giờ nằm trong hộp đóng · chữ `sr-only` bị đếm vào
  W1 · thiếu `aria-controls` trên nút mở bảng Terms · bảng thuật ngữ không cuộn lại khi `anchorKey` đổi lúc đang mở.
- **Đề xuất luật máy (lỗi bắt lần 2 — luật Thy 2026-11-12):** link `#term-` bấm lại sau "Hide all terms" bị cả
  `code-reviewer` và `ux-reviewer` bắt → thêm test hành vi (Playwright: mở → Hide → bấm lại link → mục hiện + cuộn tới).

Commit 2 (cắt chữ landing + `/overview` + `/analytics` + `/topics`; `/rag-pipeline` ở commit 3). Bảng câu cũ → mới
từng trang: báo cáo riêng tư `data/audits/content-edit/2026-12-15/commit2-*.md`. Số từ lớp mặc định (ux-shots
2026-12-15-17-50): / 2675 → 2231 · /overview 1460 → 1202 · /analytics 1591 → 1290 · /topics 3960 → 2939.

- **Thy chọn 2026-12-15** (qua câu hỏi lựa chọn): tiêu đề Problem "Threads can't say what N content units and M answers
  to followers add up to." (16 → 15 từ; bản 13 từ bỏ "to followers" bị 3 reviewer nói "answers" mơ hồ) · câu hỏi đầu
  `/analytics` "How do rates vary across content units and posting times?" ("differ" gợi khác biệt đã xác lập) · bước
  "Rates" Method `/overview` khối 01 trỏ sang khối 03 (ngoại lệ W2 ghi ở `design-system.md`) · sửa `UI-0023-views-floor`
  (sàn views nói một lần ở What to know, số ở Key numbers) · khối 02 `/analytics` ẩn 2 câu lặp qua prop `keyNumbers`
  (hero landing giữ) · landing đưa lại dòng Holm (họ N phép so; ngày 2026-12-15: 33 = 11 topic × 3 rate) + "test results have appeared and disappeared" (sửa
  `UI-0043-landing-compact`; commit 1 lỡ ẩn dòng Holm khi có topic nổi bật) · bước "Unclustered share" chuyển từ Method
  khối Stability sang Method khối 02 `/topics` (cạnh số) · sửa ngay trong commit các NIT vòng 1 do chính việc cắt tạo ra
  (mảnh câu, "n" trần, 2 bản "middle half", "no better or worse period", danh sách dính chữ).
- **Câu sai audit bỏ sót** (đã sửa): "the seed is fixed so the page always shows the same numbers" (bảng so topic) +
  thuật ngữ "Random seed" "the tests always give the same p-values" → "the same data give the same …". Lần thứ 3 gặp →
  luật máy `ADR0043-seed-always-same`.
- **NIT (không sửa trong commit 2):** luật `ADR0043-seed-always-same` bắt nhầm câu đúng "the same inputs always give the
  same topics" và lọt câu viết hoa "Seed…" / câu JSX nhiều dòng (thêm `(?i)` + nới vế miễn) · ADR-0043 mục "Hệ quả" chưa
  nhắc luật mới · hộp Key numbers cao hơn cột chữ sau khi cắt (L5: `/topics` khối 04 ~215 px, `/overview` khối 01
  ~165 px) · 2 link `#stability` tự viết class (class link này lặp ở 11 chỗ; nên có component link chung) · nhánh test cũ / chưa chạy
  của khối 03 `/topics` không có dòng excluded (`UI-0011-excluded`) · cảnh báo seed ARI coi "không có bài mới" là "dữ
  liệu không đổi" (bài bị xoá / sửa chữ lọt) · `UI-0023-stale-tests`: landing không còn mốc "Tests ran …" khi test còn
  mới (có từ commit 1) · `UI-0023`: số bài dưới sàn views không còn là số riêng (suy ra từ "R ranked of P") ·
  `TopicComparisonTable` 2 câu chỉ nói ngưỡng n của topic, chưa nói "cả hai phía" · câu hỏi đầu `/overview`, `/topics`
  hai vế dài, lệch kiểu `/analytics` (PR sau) · ngoại lệ W2 nói riêng `/overview`, `/analytics` khối 03 cũng trỏ về khối
  01 · bước "Kept separate" `/overview` khối 03 lặp câu mục đích.
- **Đề xuất luật máy (lỗi bắt lần 2):** `landingKeep` chọn câu theo chỉ số — lần 2 phải soát tay (commit 1 + 2) → test
  DOM landing Proof ở 4 trạng thái (có test + topic nổi bật / không / test cũ / chưa chạy) kiểm đủ câu của
  `UI-0043-landing-compact`.

Commit 3 (`/rag-pipeline` + 2 việc nhỏ). Bảng câu cũ → mới: báo cáo riêng tư
`data/audits/content-edit/2026-12-15/commit3-rag.md` (+ nhật ký áp `commit3-applied-rag.md`, `ml-review-commit3.md`).
Số từ lớp mặc định (ux-shots 2026-12-15-21-19, sau review vòng 1): /rag-pipeline 6426 → 4903; /topics đo lại 2938 (commit 2 ghi 2939, câu
"Each result in the answer…" ngắn hơn 1 từ).

- **Thy chọn 2026-12-15** (qua câu hỏi lựa chọn): nhãn dịch "English (machine translation by Claude Haiku 5.5, prompt
  version …)" GIỮ ở từng đoạn (không gộp 1 lần mỗi khối) · bản dịch đoạn dài hiện 25 từ đầu + "…" và nút "Show full
  translation" (vòng 1 đổi từ "Show full passage": nút chỉ mở bản dịch) (`passagePreview`, `TranslationPreview`): khối 04 cả 6 đoạn, khối 07 + danh sách cuối khối 08 từ hạng 2
  (đoạn ★ correct answer và hạng 1 luôn đủ); chữ gốc tiếng Việt luôn đủ (từ BM25 khớp tô trong đó); cắt theo số từ
  chứ không CSS để máy đo W1 đếm đúng phần thấy (CSS `line-clamp` giữ chữ trong DOM) · giữ "the author" (người vào
  thẳng `/rag-pipeline` không biết "Thy") · thêm giới hạn "English text is machine translation, one passage at a time,
  so overlapping passages can read differently." · sơ đồ "How it works" landing "machine" → "laptop" (cùng chữ với
  Method, About, "laptop GPU").
- **Claude tự quyết theo audit (đã báo Thy):** `UI-0037-explain-every-step` ghi chỗ chính từng loại giải thích (Method
  của khối = công thức + giới hạn; Terms = 1 câu định nghĩa; bản đồ khối 01 = 1 dòng mỗi bước) · chatbot nhắc 2 chỗ
  thay 3 (bỏ ở Limits khối 01; `UI-0001-kb-next`) · `UI-0043-terms-collapsed` sửa cho khớp (câu dẫn chỉ khi trang có;
  mục là định nghĩa ngắn).
- **ml-review sau khi cắt** bắt 1 câu sai có từ trước: Terms "A/B comparison" "one side used BM25 only" → "one side's
  Hybrid fell back to BM25 only" (`compareAB` chỉ báo "no clear winner" khi Hybrid rơi về BM25, `retrieve.ts`
  `status: "bm25-only"`).
- **Review vòng 1 (4 agent độc lập):** code-reviewer 0 chặn · consistency-auditor (ADR-0043 / 0032 / 0037 / 0017 /
  0001) 0 chặn · ux-reviewer 0 chặn (máy PASS; tự quét 10 câu × 3 cách tìm × 3 rerank: hạng 1 / ★ không bao giờ có nút) ·
  copy-reviewer 1 chặn do commit này tạo: khối 07 "Block 08 then reranks it" sai khi mặc định `rerank: "none"` → "can
  then rerank it". Thy chọn sửa thêm 6 NIT ngay (2026-12-15): nút "Show full translation" · câu About "the knowledge
  base comes next and must pass its test before the chatbot" ("it" cũ đọc như chatbot) · bản đồ bước 9 "drop passages
  Claude Haiku rated unhelpful, then near-duplicates" ("below 2" chưa có thang ở khối 01; giữ thứ tự `pipeline.ts`, nên
  khác câu reviewer đề xuất) · khối 08 "…and how many passages the final list shows (K)" · Embedding "…into a vector in
  advance" (bỏ "before publishing") · Method khối 02 "laptop is awake".
- **NIT vòng 1 để lại (sửa ở PR chạm file đó):** *chữ* — "context sentence" ở bản đồ bước 2 chưa nghĩa · "read … reads"
  khối 02 · thứ tự vế "Original wording" khối 05 · "none is marked ★" thiếu chủ ngữ · "overlapping passages" mơ hồ
  (gợi ý "the same text can read differently in two passages") · "except group 5" ở Terms · Terms: "query" mất định
  nghĩa, HyDE "made-up passage" → "post", "after … reranking and MMR" đọc như thời gian và mất vế "only if already
  tied" (cần ml-review), ★ định nghĩa content unit chứ không phải đoạn, "the threshold", A/B không nói A / B là gì ·
  README ×3 dòng 13 "laptop is on" (landing / app ghi "awake"). *code* — test `passagePreview` không ghim
  `PASSAGE_PREVIEW_SLACK` · luật "hạng 1 / ★ / hoà 1–2 luôn đủ" (`PassageRow`) và 2 nhánh `haikuRoles` nằm trong TSX,
  không test giữ (nên tách hàm thuần sang `ragPage.ts`) · Terms "Near-duplicate filter" không test giữ "already kept
  above it" · nhiều nút cùng nhãn, thiếu `aria-label` phân biệt. *UI* — đóng bản dịch ở 375 px đẩy nút ra khỏi màn
  hình khi nút gần mép trên (cần `scrollIntoView`; ux-shots chưa đo trạng thái này) · "comments from other people" ở 2
  chỗ khối 02 (W2) · bước "Claude Haiku's roles" Method khối 10 mang câu 4,012 cặp · câu giới hạn dịch khối 10 in đậm
  cả câu (T7) · nút "Show method and limits" lúc bên phải tiêu đề lúc xuống dòng (có từ trước). *docs* — hàng
  `UI-0043-method-closed-rag` còn số 6 426 (commit 1) · mục "Xem lại khi" chatbot 2026-12-11 còn trỏ "Limits khối 01,
  bảng khối 09" · dòng trạng thái ADR-0043 chưa nhắc tinh chỉnh ADR-0037 D12.
- **Đề xuất luật máy:** luật hiển thị có điều kiện phải là hàm thuần trong `src/dashboard/src/lib/` có test (lỗi
  "test không giữ luật" lặp ở `PassageRow` + `haikuRoles`) · ux-shots: bấm mọi `aria-expanded` 2 lần rồi kiểm nút
  đang focus còn trong khung nhìn.
- **Review vòng 2 (agent mới, chỉ phần vừa sửa):** code-reviewer, consistency-auditor, copy-reviewer, ux-reviewer đều 0
  chặn (ux-shots 2026-12-15-21-19 PASS; nút "Show full translation" 186×44 px ở 375 / 1024 / 1440, không xuống dòng).
  NIT để lại: khối 07 "can then rerank it" hẹp hơn khối 08 (lọc + MMR + cắt; gợi ý "can then refine it") · khối 04 mất
  ý "nghĩa gần thì vector cùng hướng" ở gạch Cosine (định nghĩa còn ở Terms) · About "before the chatbot" hơi cụt ·
  mục đích khối 07 lệch nhãn nút ("question rewriting", "the metadata filter") · "cut to the top K" chưa nhắc hoà vắt
  qua mốc K (có từ trước, `TOP_K_LABEL`) · test "rated unhelpful" không ghim `RERANK_KEEP_MIN_SCORE == 2` (chữ mô tả
  ngưỡng bằng lời nên có test ghim hằng số ngưỡng).
