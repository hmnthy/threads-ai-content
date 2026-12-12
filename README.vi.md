# Unthreaded

**Ngôn ngữ:** [English](README.md) · Tiếng Việt · [Français](README.fr.md)

[![CI](https://github.com/hmnthy/threads-ai-content/actions/workflows/ci.yml/badge.svg)](https://github.com/hmnthy/threads-ai-content/actions/workflows/ci.yml)
![Status](https://img.shields.io/badge/status-in%20progress-orange)
![Tests](https://img.shields.io/badge/tests-1653%20passing-brightgreen)
![License](https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey)

> The algorithm, read back to you.
> (Thuật toán, được đọc ngược lại cho bạn.)

**Trang chạy thật:** [unthreaded-analytics.vercel.app](https://unthreaded-analytics.vercel.app) — cập
nhật 4 giờ một lần khi laptop của tác giả đang mở; lúc laptop tắt, trang giữ lần cập nhật cuối, có ghi
ngày trên trang.

Threads không cho creator biết vì sao bài này "nổ" còn bài kia thì không.
Dự án này chọn đúng 1 kênh Threads thật, **[@thydilammuon](https://www.threads.net/@thydilammuon)**
(một người Việt đang sống tại Pháp), làm case study thật: mọi con số trên dashboard đều được tính
từ một công thức đã ghi chép rõ ràng, có nguồn tham khảo — không bao giờ là một điểm số "hộp đen".

**Tóm tắt nhanh**

- **NLP:** sentence embedding đa ngôn ngữ → chủ đề tìm bằng UMAP + HDBSCAN, được Claude đặt nhãn
  tiếng Anh; Code-Mixing Index đo các bài trộn tiếng Việt, tiếng Pháp và tiếng Anh.
- **Thống kê:** mỗi nhóm bài hiện median, IQR và n; chủ đề được so bằng phép kiểm hoán vị
  Brunner-Munzel, Cliff's delta kèm khoảng tin cậy 95%, và hiệu chỉnh Holm.
- **Demo truy xuất (RAG):** trên 19 thread đóng băng (mỗi thread = bài mở đầu + các bài tác giả viết
  tiếp, nếu có) và 10 câu hỏi thử có đáp án đúng chốt trước (một câu không có đáp án trong các thread này,
  để bắt khớp nhầm), so sánh truy xuất BM25, dense và hybrid, có
  thể rerank thêm bằng cross-encoder hoặc LLM. Demo xếp hạng đoạn nguồn; không viết câu trả lời.
- **Kỹ thuật:** quyết định được ghi thành ADR (Architecture Decision Record — biên bản quyết định
  kiến trúc), phần lớn có luật máy kiểm đi kèm; CI chạy ở mọi pull request; và commit do AI làm mà
  chạm logic phải qua một cổng review bắt buộc ([cách làm](#repo-này-được-xây-dựng-thế-nào)).
- **Hướng tới:** một knowledge base tra cứu được, gồm các bài của kênh và câu trả lời của tác giả cho
  câu hỏi của follower; trợ lý hỏi đáp chỉ làm khi knowledge base đó qua được ngưỡng chất lượng truy
  xuất.

---

## Ảnh chụp màn hình

Sản phẩm qua 5 bước — từ tuyên ngôn tới các chủ đề khám phá được, cách mỗi chủ đề so với phần còn lại của kênh, và một demo truy xuất trên chính các bài của kênh.

<p align="center">
  <img src="docs/screenshots/landing.png" alt="Landing page: one content unit placed against its channel, the three layers, three dashboard panels, the pipeline diagram" width="820"><br>
  <sub><b>1. Landing</b> — một content unit thật đặt cạnh chính kênh của nó (median, độ phân tán, n), 3 tầng (statistics → NLP → knowledge base) theo dấu content unit đó, 3 panel Topics của dashboard trên dữ liệu thật, và pipeline từ Threads API tới trang, mỗi bước ghi đúng trạng thái thật.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/overview.png" alt="Overview tab: Timeline Brush, hero band and Key numbers" width="820"><br>
  <sub><b>2. Overview</b> — biểu đồ views theo ngày với Timeline Brush kéo-để-tính-lại, rồi median engagement rate của cửa sổ trong dải hero kèm hộp Key numbers, và danh sách content unit hiệu suất cao nhất trong cửa sổ đã chọn.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/analytics.png" alt="Analytics tab: top content units, one content unit against the channel, and posting-time breakdown" width="820"><br>
  <sub><b>3. Analytics</b> — top content unit theo engagement/share rate/conversation, đặt một content unit bất kỳ cạnh cả kênh hoặc cạnh topic của nó, và hiệu suất theo giờ đăng tách riêng 2 múi giờ Europe/Paris và Asia/Ho_Chi_Minh.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/topics.png" alt="Topic Explorer: topics found from the text alone on a colour-coded 3D map, with each topic's keywords and most typical posts" width="820"><br>
  <sub><b>4. Topic Explorer</b> — chủ đề khám phá chỉ từ văn bản (UMAP 3D + HDBSCAN), mỗi chủ đề so với phần còn lại của kênh trên 3 tỉ lệ, hiện đủ mọi phép so, effect size và p đã hiệu chỉnh Holm.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/rag-pipeline.png" alt="RAG pipeline: a map of the nine pipeline steps with what this page covers, then how the content units are loaded" width="820"><br>
  <sub><b>5. RAG pipeline</b> — bản đầu của demo truy xuất trên 19 content unit đóng băng và 10 câu hỏi cố định: bản đồ 9 bước của một pipeline RAG chuẩn cho biết trang làm bước nào; xem mỗi content unit được nạp từ thread Threads thế nào, rồi chọn cách chia đoạn, cách viết lại câu hỏi, cách tìm BM25 / dense / hybrid kèm bộ lọc metadata tuỳ chọn, và các bước sau khi tìm (xếp lại bằng cross-encoder hoặc Claude Haiku, hai bộ lọc, MMR), rồi xem đáp án đúng đứng hạng mấy. Trang chỉ xếp hạng đoạn nguồn, không viết câu trả lời.</sub>
</p>

---

## Mục lục

- [Vấn đề](#vấn-đề)
- [Giải pháp](#giải-pháp)
- [Tech stack](#tech-stack)
- [Kiến trúc](#kiến-trúc)
- [Điểm nhấn về methodology](#điểm-nhấn-về-methodology)
- [Repo này được xây dựng thế nào](#repo-này-được-xây-dựng-thế-nào)
- [Trạng thái dự án](#trạng-thái-dự-án)
- [Chạy thử ở local](#chạy-thử-ở-local)
- [Về kênh](#về-kênh)
- [Giấy phép](#giấy-phép)

---

## Vấn đề

Threads chỉ cho creator đủ data để đưa ra quyết định *nghe có vẻ chắc chắn* nhưng thực ra không có
căn cứ.

- **Không có analytics đủ sâu.** Insights của Threads chỉ có `views`, `likes`, `replies`,
  `reposts`, `quotes` — không có impressions, không có reach, không có breakdown theo múi giờ.
  Creator chỉ còn cách đoán.
- **Không có insight ở cấp độ chủ đề.** Mỗi bài đăng được đánh giá độc lập. Không có cách nào sẵn
  có để thấy chủ đề nào, kể theo cách nào, thực sự hiệu quả hơn xuyên suốt lịch sử thật của kênh.
- **Báo cáo số liệu không trung thực về mặt thống kê.** 1 bài đột biến kéo mean lệch hẳn khỏi mức 1
  bài "bình thường" trông như thế nào, và 1 bucket "giờ đăng tốt nhất" chỉ có 2 bài lại được báo
  cáo với độ tự tin y hệt 1 bucket có 50 bài.

## Giải pháp

3 tầng, xây đúng theo thứ tự đó — mỗi tầng đều bám vào methodology có trích dẫn, không
phải cảm tính.

| Tầng | Trạng thái | Làm gì |
|---|---|---|
| **Statistics layer** | Đã có | 6 index được đặc tả và tách biệt, không bao giờ gộp lại thành 1 điểm số duy nhất. 4 index đã có: popularity, engagement, share rate và conversation. Velocity có hàm tính điểm kèm test nhưng chưa endpoint hay trang nào dùng; longevity mới chỉ có đặc tả. Longevity cần số liệu đọc đúng lúc 24h và 72h sau khi đăng, velocity cần các lần đọc sát nhau; số liệu chỉ được đọc lại khi laptop thu thập đang thức, nên khoảng trống qua đêm chưa cho phép cả hai. Mỗi nhóm bài (1 topic, 1 khung giờ, 1 cửa sổ thời gian) hiện median, IQR (khoảng tứ phân vị: khoảng giá trị chứa 50% bài ở giữa) và số bài (n), kèm cờ khi n quá nhỏ để diễn giải. Tầng reach (qua API) đo so với mức gần đây của kênh (median của tối đa 20 bài trước), không theo 1 ngưỡng cố định tùy tiện. So sánh nhóm dùng kiểm định Brunner-Munzel hoán vị (kiểm định theo thứ hạng, không giả định 2 nhóm phân tán như nhau) và báo Cliff's delta, P(A > B) − P(A < B), kèm khoảng tin cậy 95%; p được hiệu chỉnh Holm trên từng họ phép so (với topic: mọi topic × engagement, share rate và conversation), khoảng tin cậy thì không. Job hằng ngày so mỗi topic với phần còn lại của kênh sau mỗi lần gom cụm; trang landing hiện kết quả engagement, còn trang Topics hiện mọi phép so kèm effect size, khoảng tin cậy và p đã hiệu chỉnh, cùng bảng định nghĩa mọi thuật ngữ trang dùng. Bảng top bài chỉ xếp bài có views ít nhất bằng phân vị 25% của kênh, vì tỉ lệ đo trên ít views dao động quá mạnh để so. |
| **NLP layer** | Đã có | Embedding đa ngôn ngữ (content trộn tự nhiên VI/FR/EN nên không dùng tokenizer riêng cho 1 ngôn ngữ trước khi embed; từ khoá topic dùng bộ tách từ tiếng Việt) đưa vào UMAP + HDBSCAN để tự động khám phá chủ đề (unsupervised), sau đó Claude gán tên tiếng Anh cho từng cluster tìm được. Code-Mixing Index — một điểm số liên tục, không phải cờ boolean — đo mức độ 1 bài thực sự chuyển đổi ngôn ngữ. |
| **Knowledge base** | Tiếp theo | Bài đăng của kênh và câu trả lời của tác giả cho câu hỏi của follower, biến thành cơ sở tri thức tra cứu được: tìm kiếm hybrid (từ khoá BM25 + ngữ nghĩa) kèm reranker, được đo trên câu hỏi thật của follower (recall@k, MRR, nDCG) trước khi xây bất cứ thứ gì — như trợ lý hỏi đáp — lên trên. Một demo đóng băng của các bước truy xuất này đã chạy thật ở tab RAG pipeline; demo chỉ xếp hạng đoạn nguồn, không viết câu trả lời, và không phải knowledge base. |

## Tech stack

Liệt kê đúng trạng thái thật của code hiện tại — không hứa hẹn tính năng chưa tồn tại.

| Layer | Công nghệ | Trạng thái |
|---|---|---|
| Backend / API | FastAPI | Đã có |
| Package manager | uv (`pyproject.toml` + `uv.lock`) | Đã có |
| Threads API client | httpx (async) | Đã có |
| Validation | Pydantic v2 | Đã có |
| AI / LLM | Claude API (`claude-sonnet-5-5`, gán tên cluster; `claude-haiku-5-5` cho demo RAG, tính sẵn: bản dịch tiếng Anh của mọi đoạn, câu ngữ cảnh cho mọi đoạn không phải cả content unit (BM25 tìm kèm được), điểm liên quan 0–3 cho mọi cặp câu hỏi–đoạn, và các câu hỏi viết lại mà trang có thể tìm thay câu hỏi gốc) | Đã có |
| Dashboard | Next.js 16 + Tailwind v4, chart HTML/CSS tự dựng (SVG cho biểu đồ views theo ngày) + Plotly (bản đồ topic 3D) | Đã có |
| Database | SQLite — 1 file, 1 tiến trình ghi; knowledge base cũng sẽ nằm trong đó | Đã có |
| Metric scoring | Kiến trúc 6 index: popularity/engagement/share rate/conversation đã có; velocity/longevity chưa có | Đã có (4 / 6) |
| Language ID | lingua-py + Code-Mixing Index | Đã có |
| NLP feature extraction | sentence-transformers, đa ngôn ngữ (bge-m3 / multilingual-e5-large) | Đã có |
| Topic discovery | UMAP + HDBSCAN (clustering không giám sát) | Đã có |
| Code quality | ruff (lint+format), mypy (strict), pytest, pre-commit | Đã có |
| Fixed-category classification | SVM-RBF + Logistic Regression (bậc thang baseline so với cluster không giám sát) | Nghiên cứu, chưa bắt đầu |
| Demo RAG pipeline | Tính sẵn một lần: độ tương đồng OpenAI `text-embedding-3-small` (qua API OpenAI), điểm cross-encoder `bge-reranker-v2-m3` (GPU laptop), output Claude Haiku (qua API Anthropic); xếp hạng trong trình duyệt (BM25, trộn RRF / weighted / DBSF, thứ tự rerank, bộ lọc, MMR) bằng TypeScript; file dữ liệu trên Vercel Blob riêng tư | Đã có (bản đầu) |
| Knowledge base retrieval | SQLite FTS5 (BM25) + dense embedding + cross-encoder reranker | Tiếp theo |

## Kiến trúc

```
threads-ai-content/
├── src/
│   ├── api/            Client Threads Graph API (auth, pagination, caching) — đã có
│   ├── models/          Domain model ContentUnit / InsightSnapshot — đã có
│   ├── processing/       Ghép lại thread (root + chuỗi self-reply), làm sạch text — đã có
│   ├── analysis/         Metric (4 / 6 index đã có) + thống kê theo cửa sổ thời gian (median/IQR/n) — đã có
│   ├── nlp/              Language ID, embedding đa ngôn ngữ, clustering UMAP+HDBSCAN — đã có
│   ├── db/                Schema SQLite (posts, content_units, insights_snapshots, topics, embeddings, cluster_runs) — đã có
│   ├── pipeline/           Ingest, cron snapshot 4h, cầu nối clustering Windows↔WSL2 — đã có
│   ├── rag_demo/           Dựng demo RAG: content unit đóng băng, 7 cách chia đoạn, 10 câu hỏi, điểm tính sẵn — đã có
│   ├── main.py             Entry point FastAPI — đã có
│   └── dashboard/          App Next.js: landing page + Overview/Analytics/Topic Explorer/RAG pipeline — đã có
├── scripts/              job và báo cáo; rag_demo_build.py kiểm, ghép và publish file demo — đã có
└── tests/                bộ test pytest, ruff + mypy strict sạch
```

Luồng dữ liệu, từ đầu tới cuối:

```
Threads Graph API  ──(cron 4h)──>  SQLite  ──>  FastAPI  ──>  Dashboard Next.js
        │                              │
        └── posts, replies,            └── Pipeline NLP (WSL2: embedding, UMAP, HDBSCAN)
            views theo ngày                cluster lại mỗi ngày, Claude gán tên cluster

Demo RAG: content unit đóng băng ──(laptop, chạy tay)──> một file demo trên Blob riêng tư
          ──> FastAPI GET /rag-demo/common ──> /rag-pipeline xếp hạng trong trình duyệt
```

Pipeline ML batch (embedding, clustering) chạy như 1 job riêng, ghi kết quả vào SQLite — FastAPI
chỉ đọc kết quả đã tính sẵn, không bao giờ load model transformer mỗi request.

## Điểm nhấn về methodology

Một vài quyết định dự án coi là nền tảng, mỗi quyết định ghi thành 1 file tại
[`docs/decisions/`](docs/decisions/) và
[`docs/claude/data-model.md`](docs/claude/data-model.md):

- **Median làm số liệu chính — không tỉ lệ pooled, không hiện mean.** Một tỉ lệ Σinteractions/Σviews
  gộp cho cả cửa sổ bị chi phối bởi bài có views cao nhất, còn mean bị vài bài đột biến kéo lên. Mọi
  tỉ lệ đều mở đầu bằng median giữa các bài, kèm IQR và cỡ mẫu (`n`); API vẫn trả mean để phân
  tích.
- **6 index riêng biệt, không bao giờ gộp thành 1 điểm.** Popularity, engagement, share rate,
  conversation, velocity, longevity trả lời những câu hỏi khác nhau và không bao giờ bị trung bình
  hoá lại thành 1 "điểm số" duy nhất.
- **Mọi hằng số heuristic đều được suy ra từ data thật, hoặc ghi rõ là giả thuyết chưa calibrate**
  — không có con số "ma thuật" nào không ghi chú nguồn gốc.
- **Không gian clustering được chọn bằng thực nghiệm, không phải lý thuyết suông.** HDBSCAN được
  thử cả trên không gian embedding gốc 1024 chiều lẫn không gian đã giảm chiều bằng UMAP —
  embedding gốc bị suy biến (1 cluster chiếm 82% dữ liệu), không gian UMAP cho cluster ổn định và
  cân đối hơn — kết quả thực nghiệm ghi đè lên giả định thiết kế ban đầu. Số liệu đầy đủ tại
  `data-model.md`.
- **Code-mixing là 1 điểm số liên tục, không phải boolean.** Theo đúng literature NLP về
  code-switching, language ID ở cấp document trên văn bản ngắn không đáng tin cậy và không nên
  dùng để "gate" các bước xử lý phía sau — Code-Mixing Index đo *mức độ* 1 bài trộn ngôn ngữ thay
  vì phân loại nhị phân.

## Repo này được xây dựng thế nào

Xây dựng cùng Claude Code như một AI pair programmer (lập trình viên đi cặp). Các agent đề xuất,
review và test; tác giả ra mọi quyết định. Mọi thay đổi qua đúng các cổng mà một team sẽ đặt.

- **Quyết định được ghi lại.** Từ 2026-09-30, mỗi quyết định về kiến trúc, methodology hay metric
  là một ADR trong [`docs/decisions/`](docs/decisions/) (viết bằng tiếng Việt): bối cảnh, các
  phương án đã cân nhắc, lý do, và khi nào xem lại. Các quyết định trước đó nằm trong một
  [nhật ký cũ](docs/decisions/legacy-log.md).
- **Quyết định thành luật máy kiểm.** Phần lớn ADR thêm luật vào một sổ luật
  ([`invariants.toml`](docs/decisions/invariants.toml)): ví dụ một cụm chữ mà quyết định đã bỏ, hay
  một ảnh chụp màn hình chưa chụp lại từ khi quyết định đổi trang nó minh hoạ. Một checker quét toàn
  repo ở mọi commit và trong CI; một vi phạm là chặn commit hoặc làm CI đỏ.
- **Cổng trước mọi commit.** pre-commit chạy ruff, mypy (strict), checker sổ luật và bộ pytest
  nhanh, thêm ESLint và kiểm TypeScript khi dashboard đổi. CI chạy lại các cổng đó trên máy sạch ở
  mọi pull request, gồm cả một lần `next build` đầy đủ.
- **Một nhánh, một pull request.** Mỗi thay đổi nằm trên nhánh riêng trong một git worktree riêng,
  chỉ được merge sau khi CI xanh (quy ước làm việc; GitHub chưa bật branch protection), và vào
  `main` bằng merge commit. Thư mục chính luôn ở `main` vì các job
  định kỳ chạy từ đó.
- **AI agent sau một cổng review.** Các subagent chuyên trách (code-reviewer, consistency-auditor,
  qa-tester, ux-reviewer với ảnh chụp thật ở nhiều khổ màn hình và kiểm tra accessibility,
  copy-reviewer, researcher, promise-auditor), skill cho các quy trình lặp lại (`/checkpoint`,
  `/record-decision`, `/decision-sweep`, `/git-flow`), và MCP server để tìm nguồn có trích dẫn
  (Hugging Face Hub, tài liệu thư viện Context7). Một git hook chặn mọi commit do agent tạo có chạm
  logic, trừ khi code-reviewer đã review đúng nội dung đó
  ([`review_gate.py`](scripts/review_gate.py), ADR-0015). Bản thân cấu hình agent được giữ riêng
  tư (ADR-0027).
- **Luật chốt trước khi có kết quả.** Câu hỏi nghiên cứu RQ-01 hỏi: các kết luận "chủ đề cao hơn
  hoặc thấp hơn phần còn lại của kênh" có còn đứng vững khi gom cụm lại với seed và thứ tự thread khác
  không: 100 lần trên đủ 165 thread, 100 lần bỏ bớt 3% (5 thread). Luật qua (giữ được ở ít nhất 75
  trong 100 lần bỏ thread) được chốt trước khi chạy. Không kết luận nào qua: ngay ở lần chạy gốc đã không kết luận nào có ý nghĩa thống kê, và kết
  quả được báo cáo đúng như vậy
  ([`RQ-01`](docs/rq/RQ-01-seed-stability.md)).

## Trạng thái dự án

**Đã có:** client Threads API, pipeline NLP khám phá chủ đề, 4 / 6 index metric, thống kê
theo cửa sổ thời gian, dashboard 4 tab (Overview, Analytics, Topic Explorer, và RAG pipeline — bản đầu
của demo truy xuất, chỉ xếp hạng đoạn nguồn, không viết câu trả lời) cộng landing page này —
tất cả chạy thật trên data production (toàn bộ test pass, ruff + mypy strict sạch).

**Tiếp theo — phạm vi hẹp có chủ đích ("less is more"):**
1. Phân tích NLP sâu hơn, viết thành các câu hỏi nghiên cứu rõ ràng (độ ổn định cluster, so sánh
   model embedding, code-mixing vs engagement, bậc thang baseline cho bộ phân loại có giám sát).
2. Một cơ sở tri thức cập nhật liên tục, có đo chất lượng truy xuất.
3. Chỉ khi cơ sở tri thức đạt cổng chất lượng: trợ lý hỏi đáp dựa trên nó, cùng landing page
   thương hiệu cho kênh.

<!-- consistency: allow ADR0001-generation ADR0001-carousel ADR0001-image-gen -->
Generate bài theo giọng văn tác giả và generate ảnh carousel đã được cân nhắc và chủ động loại bỏ để
dự án giữ đúng trọng tâm.

## Chạy thử ở local

```bash
# Backend (Python 3.12 qua uv)
pip install --user uv
uv sync
uv run pre-commit install          # cổng chặn commit: lint, kiểu, nhất quán, test nhanh
cp .env.example .env               # điền THREADS_* và ANTHROPIC_API_KEY
uv run pytest -q                   # toàn bộ test (vài phút)
uv run uvicorn src.main:app --reload --port 8000

# Dashboard (Next.js)
cd src/dashboard
npm install
npm run dev                        # http://localhost:3000
```

Khi chạy local, dashboard đọc data thật từ backend FastAPI ở trên, nên cần chạy cả 2 cùng lúc. Bản
công khai chạy cùng API (chỉ đọc) trên Vercel, đọc từ bản sao cơ sở dữ liệu mà laptop của tác giả tải
lên sau mỗi job định kỳ (thu thập 4 giờ một lần, NLP hằng ngày).

## Về kênh

Xây dựng bởi Thy ([@thydilammuon](https://www.threads.net/@thydilammuon)), một người Việt đang
sống và làm việc tại Pháp, chia sẻ về alternance, xin việc, và cuộc sống thường ngày của người Việt
xa xứ. Dự án bắt đầu như một cách để thực sự hiểu chính kênh của mình — không phải vanity metrics,
mà là một cái nhìn nghiêm túc về việc bài đăng thật của mình đang hoạt động ra sao — và phát triển
thành case study thống kê + NLP đầy đủ như mô tả ở trên.

## Giấy phép

Repo công khai chỉ để xem. Bảo lưu mọi quyền: không được dùng, sao chép, sửa đổi, phân phối lại hay
bán bất kỳ phần nào khi chưa có sự cho phép trước bằng văn bản của tác giả. Điều khoản đầy đủ, cùng
các thành phần bên thứ ba giữ giấy phép riêng, nằm trong [LICENSE](LICENSE). Đây không phải phần
mềm mã nguồn mở và không nhận đóng góp từ bên ngoài. Liên hệ cấp phép: thydilammuon@gmail.com.

Được xây dựng làm sản phẩm portfolio, thể hiện năng lực kỹ thuật NLP/ML áp dụng thật trên data
production.

Không liên kết với Meta. Threads là nhãn hiệu của Meta Platforms, Inc. Repo vẫn giữ tên kỹ thuật
`threads-ai-content`.
