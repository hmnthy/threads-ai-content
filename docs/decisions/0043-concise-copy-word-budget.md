# ADR-0043: Giữ chữ trên trang cô đọng — một chỗ chính mỗi giải thích, ngân sách chữ có máy đo

- **Trạng thái**: Accepted — thay một phần ADR-0031 quyết định 1 ("Method and limits" mở sẵn: nay trừ `/rag-pipeline`) và
  bổ sung ADR-0032 quyết định 1 (Proof dùng lại khối /topics: nay ở bản gọn X9)
- **Ngày**: 2026-12-15
- **Người quyết**: Thy (chọn D1–D6 qua câu hỏi 2026-12-14, chọn "1 PR ~3 commit + quy tắc đổi chữ qua content-editor rồi
  ml-review" 2026-12-15); cách làm do Claude đề xuất

## Bối cảnh

- Thy 2026-12-14: các trang dài dòng, nhiều chữ chưa rõ mục đích. Audit biên tập 2026-12-14 (agent `content-editor`
  mới + `ml-review` trên cả 5 trang; báo cáo riêng tư `data/audits/content-edit/2026-12-14/SUMMARY.md`) tìm 5 nguyên nhân
  chung: câu ghi chú "How the numbers in this block are computed, and what they cannot tell." lặp 24 lần (312 từ);
  "Method and limits" mở sẵn trên mọi trang app; một ý giải thích lại 3–7 chỗ trên cùng trang; Proof của landing chép
  96 % nguyên văn /topics (59 % chữ lớp mặc định của landing); vài hàng hợp đồng UI buộc chữ mà không nói đặt ở đâu.
- Gốc: mọi luật trình bày đều **thêm** chữ (giải thích mọi số, Method mở sẵn, nâng ruột theo promise-audit); không luật
  nào **bớt**, reviewer chấm theo diff nên lặp ý giữa các khối không ai thấy, và "dài" chỉ là NIT (lỗi nhỏ) nên không
  sửa. Reviewer AI không tất định → cần một phép đo đếm được.
- Đo lớp mặc định (trang như lúc mở, khổ 1440, chưa bấm mở gì; `copyWords` trong `ux-shots.mjs`) trên live `2e46e06`:
  landing 2 884 từ, /overview 1 499, /analytics 1 630, /topics 6 399, /rag-pipeline 12 400. Riêng /rag-pipeline: hộp
  Method chiếm gần nửa trang; trên /overview và /analytics hộp Method ngắn.
- Cắt chữ làm rơi điều kiện thành câu sai: audit tìm 3 câu viết lại như vậy, đều do `ml-review` chạy **sau** khi cắt bắt.

## Quyết định

1. **"Method and limits" thu gọn sẵn chỉ trên `/rag-pipeline`** (`MethodClosed`); trang app khác giữ mở. Khi đóng, dòng
   ghi chú dưới tiêu đề hộp là tên các mục ("Covers: … · …") trên mọi trang có hộp đóng — biết trong hộp có gì mà không
   thêm câu mới.
2. **Bỏ câu ghi chú chung của hộp Method** ở cả 24 chỗ: tiêu đề hộp đã đủ nghĩa (luật W3: không câu meta).
3. **Landing bản gọn (X9)**: trong `LandingBlocks`, khối dùng chung không hộp Key numbers cạnh câu trả lời (trừ khối mà ghi chú hộp mang câu
   bắt buộc — `landingNumbers`, VD cảnh báo seed của 2 ARI) và "What to know" chỉ giữ các gạch khối chọn
   (`landingKeep`) — mọi câu bắt buộc ở lớp chính theo hợp đồng UI nằm trong đó; đủ bộ ở /topics.
4. **Bảng thuật ngữ của /topics và /rag-pipeline thu gọn sẵn**, nút "Show all N terms" luôn hiện; link `#term-<id>` tự mở
   bảng và cuộn tới mục.
5. **Nhóm luật W trong sổ luật §3b** (phía bớt): W1 [máy] ngân sách chữ lớp mặc định mỗi trang
   (`src/dashboard/scripts/copy-budget.json`, dung sai 5 % — ngưỡng biên tập cho chữ sinh từ data; mốc chỉ hạ, nâng cần
   Thy duyệt); W2 một chỗ chính mỗi giải thích; W3 không câu meta; W4 câu viết lại không dài hơn trừ khi câu cũ sai.
   Đổi chữ hiển thị → `@agent-content-editor` → `ml-review` sau khi cắt → `@agent-copy-reviewer` (quy tắc harness).
6. **Câu mục đích của trang** (thước đo để cắt, Thy duyệt 2026-12-14): landing là bìa — câu trả lời + một giới hạn +
   bằng chứng + đường sang chiều sâu; /topics mang về: các topic tìm từ chữ thuần, topic nổi lên chỉ là gợi ý (lead),
   chưa là kết luận (finding); /rag-pipeline viết cho recruiter + tech lead NLP/MLE (follower không phải người đọc —
   chatbot mới dành cho follower), minh hoạ cơ chế, không phải đánh giá.

## Phương án đã cân nhắc

| Phương án | Ưu | Nhược | Vì sao không chọn |
|---|---|---|---|
| Method thu gọn trên mọi trang app | Gọn nhất | Tech lead phải bấm mới thấy công thức trên mọi trang; /overview, /analytics chỉ bớt ~600–1 350 từ | Thy chọn chỉ /rag-pipeline (D1) |
| Giữ Method mở mọi trang, chỉ cắt câu | Không đổi quyết định cũ | /rag-pipeline vẫn ~12 000 từ | Không giải quyết trang dài nhất |
| Câu ghi chú ngắn 5 từ thay vì bỏ | Còn dòng dẫn | Vẫn lặp 24 lần, tiêu đề đã nói | Thy chọn bỏ (D2) |
| Landing giữ chép nguyên /topics | Một nguồn chữ | Proof = 59 % chữ của bìa | Thy chọn bản gọn (D3) |
| Ngân sách chữ chỉ cảnh báo | Nhẹ | Cảnh báo thành NIT, không ai sửa (đúng gốc của vấn đề) | Thy chọn máy chặn (D5) |
| Chia 4 PR (luật / cơ chế / 2 đợt cắt chữ) | Mỗi review nhỏ | 4 lần push / merge, dài | Thy chọn 1 PR ~3 commit |

## Hệ quả

- Commit 1 (cơ chế): `AppBlock.tsx` (`MethodClosed`, `compact`, `landingKeep`, bỏ câu ghi chú), `TermGlossary.tsx`,
  trang `/rag-pipeline`, `TopicsView.tsx` + `LandingProof.tsx` (`landingKeep`), `ux-shots.mjs` (`copyWords`, W1) +
  `copy-budget.json` + trang mẫu W1; `design-system.md` §3b W + X9; hợp đồng UI.
- Commit 2–3: cắt chữ 5 trang theo báo cáo audit, `ml-review` sau khi cắt; mỗi commit hạ mốc `copy-budget.json` về số đo
  mới; sửa các hàng hợp đồng buộc chữ lặp (`UI-0036-rule-set-not-run`, `UI-0037-static-precomputed`,
  `UI-0001-kb-next`, `UI-0035-ari-n`, `UI-0023-views-floor`, `UI-0037-explain-every-step`) trong commit chạm chữ đó.
- Rủi ro: chữ sinh từ data (tên topic, số) làm số từ dao động — dung sai 5 %; nếu cổng đỏ vì data chứ không vì chữ mới,
  nâng mốc kèm lý do trong commit (Thy duyệt). W1 chỉ chạy trong `ux-shots` (cần server), không trong CI.
- Luật nhất quán: `ADR0043-method-meta-note` (câu ghi chú cũ), `ADR0043-rag-method-open` (ghi chú cũ nói hộp Method của
  /rag-pipeline mở sẵn).
- Xem lại khi: một trang app khác vẫn vượt ngân sách sau đợt cắt (hỏi Thy có thu gọn Method trang đó không); hoặc
  người đọc thật (recruiter, tech lead) báo không tìm thấy công thức trên /rag-pipeline.

### Hệ quả UI

- Thêm: `UI-0043-method-closed-rag`, `UI-0043-no-meta-note`, `UI-0043-terms-collapsed`, `UI-0043-landing-compact`,
  `UI-0043-word-budget`. Sửa: `UI-0031-page-shape` (Method mở sẵn trừ /rag-pipeline), `UI-0032-landing-shared-blocks`
  (bản gọn X9). Mốc "Cập nhật tới" → ADR-0043.
