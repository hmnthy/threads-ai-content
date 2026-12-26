# ADR-0044: Chốt cách chấm tìm kiếm của knowledge base trước khi có kết quả

- **Trạng thái**: Accepted
- **Ngày**: 2026-12-26
- **Người quyết**: Thy — chọn D1–D4, duyệt D5–D13 và các chỗ sửa sau review vòng 1, đều ngày 2026-12-26; đề xuất bởi Claude

## Bối cảnh

- `docs/roadmap.md` Phase F đòi hybrid + rerank đạt recall@10 ≥ 0,80, nDCG@10 ≥ 0,60 và hơn BM25, nhưng để ngưỡng "tạm" tới
  sau lần đo đầu. Roadmap chưa tách tập để chỉnh khỏi tập để chấm, chưa có chỉ số cho câu không có đáp án. Chọn ngưỡng
  sau khi đã thấy điểm trên chính tập chấm là chọn luật theo kết quả.
- Phase F còn đòi "không regression 2 tuần". Chạy lại tập chấm mỗi ngày trong 2 tuần thì tập đó không còn là tập chấm một lần.
- Demo `/rag-pipeline` không thay được đánh giá. Đo 2026-12-26 bằng engine của trang (19 bài, 9 câu có đáp án, chia đoạn
  recursive 500; script riêng tư): recall@10 = 1,00 ở cả BM25 lẫn hybrid + cross-encoder (chạm trần); hiệu MRR hybrid +
  cross-encoder − BM25 = 0,00, CI 95 % bootstrap [−0,28; 0,29], n = 9 → không kết luận được.
- Một câu gõ không dấu tụt từ hạng 1 (hybrid) xuống hạng 6 sau cross-encoder. Mới là 1 câu, nhưng follower hay gõ không
  dấu là khả năng phải đo.
- Vì sao bây giờ: bộ câu hỏi và code chấm đều dựa vào các luật này, và chưa có kết quả nào của knowledge base để chọn theo.

## Quyết định

Phép so chính, duy nhất: hiệu nDCG@10 theo cặp câu hỏi giữa **cấu hình hybrid + rerank chọn trên dev** và **BM25 một mình**, trên
tập test chỉ mở một lần, sau khi mọi lựa chọn và ngưỡng đã khoá.

**Chỉ số và cỡ mẫu**

- **D1.** Chỉ số chính là **nDCG@10**; recall@10 là chỉ số cổng; MRR@10 và recall@5 chỉ mô tả.
- **D2.** Khoảng 100 câu có đáp án: **dev 30, test 70**. Cỡ này dựa trên giả định độ lệch chuẩn của hiệu nDCG@10 là 0,30: để thấy
  hiệu 0,10 với độ mạnh 80 % (kiểm định t theo cặp, α = 0,05 hai phía) cần 73 câu; 70 câu cho độ mạnh 79 %. Độ lệch chuẩn 0,40 thì
  cần 128 câu. Đo lại độ lệch chuẩn trên dev, chốt cỡ test **trước khi mở test**.
- **D3.** Ngưỡng recall@10 ≥ 0,80 và nDCG@10 ≥ 0,60 **được sửa sau dev, khoá trước khi mở test**.
- **D4.** Luật nằm ở ADR này; `docs/roadmap.md` Phase E và F trỏ về đây.

**Câu hỏi và nhãn**

- **D5.** Mỗi nguồn được chấm **0** (không liên quan), **1** (trả lời một phần) hoặc **2** (trả lời trực tiếp). nDCG@10 dùng cả ba mức
  (gain = điểm mức). Recall@10 = số nguồn mức 2 trong 10 kết quả đầu ÷ tổng số nguồn mức 2 đã biết của câu.
  Câu **có đáp án** = còn ít nhất một nguồn mức 2 trong index sau khi loại cặp hỏi–đáp gốc (D10); cặp bị loại không tính vào mẫu số
  của recall@10 hay thứ tự lý tưởng của nDCG@10.
- **D6.** Thy chấm lại 20 % số câu của mỗi tập sau ít nhất 2 tuần; báo Cohen's κ trọng số bậc hai (quadratic) kèm n. Trên **dev**: κ < 0,60 thì
  sửa hướng dẫn chấm rồi chấm lại dev; hướng dẫn khoá trước khi mở test. Trên **test**: κ chỉ được báo như một giới hạn, không đổi
  nhãn đã dùng để tính điểm. Chỉ một người chấm: ghi rõ là giới hạn.
- **D7.** Mọi câu tiếng Việt, kể cả câu không có đáp án, có sẵn một bản **bỏ dấu** chạy cùng lượt với bản gốc. Phép so theo cặp (trước và
  sau rerank) chỉ gồm câu thuộc nhóm có đáp án sau bước chuyển nhóm của D11. Câu
  gốc vốn đã không dấu thì không vào phép so này (hiệu luôn bằng 0, kéo mức tụt về 0); báo n số cặp. Bản bỏ dấu không cộng vào n
  của phép so chính.
- **D8.** **40 câu không có đáp án** trong knowledge base: dev 12, test 28. Báo cùng lúc tỉ lệ trả lời nhầm (trên các câu này) và tỉ lệ
  từ chối nhầm (trên câu có đáp án). Test không sai câu nào (0 / 28) thì cận trên CI 95 % Wilson vẫn là 12 %.
- **D9.** Theo dõi 2 tuần của Phase F chạy trên **dev**, không chạy lại test.

**Chống lộ và chống chọn theo kết quả**

- **D10. Đơn vị và nhóm.** Nguồn là content unit hoặc cặp hỏi–đáp, không phải chunk, để so được giữa các cách chia (ADR-0042); một nguồn tính
  một lần, ở chunk hạng cao nhất. Câu gần giống nhau, câu cùng nguồn đáp án và các bản có dấu / bỏ dấu ở cùng một phía dev / test. Câu
  lấy từ follower: loại chính cặp hỏi–đáp đó khỏi index khi chấm. Câu tự soạn: Thy viết mà không mở lại bài, vì chép chữ của bài
  làm lợi cho BM25.
- **D11. Thứ tự.** (1) Chọn cấu hình, luật từ chối và mọi ngưỡng trên dev. (2) Ghi cấu hình, ngưỡng, hướng dẫn chấm, cỡ test và hash của danh sách câu
  test vào file RQ-09, commit. (3) Mở test: chạy mọi cấu hình đã khoá **một lần**. (4) Gộp top 10 của mọi cấu hình, kể cả của bản bỏ dấu, cùng
  các nguồn đáp án đã biết trước (trừ cặp hỏi–đáp bị loại theo D10), xáo trộn, ẩn tên
  cấu hình, Thy chấm. (5) Tính điểm. "Mở test" là lúc cấu hình đầu tiên chạy trên câu test. Sau đó còn chỉnh hệ thống thì
  test này thành dev, lần kết luận sau cần câu mới. Nhãn của dev cũng chấm theo cách ở bước 4. Chuyển nhóm theo cả hai chiều, trước khi tính điểm: câu "không có đáp án" mà lộ ra nguồn mức 2, và câu "có đáp án" mà chấm xong
  không có nguồn mức 2; báo số câu chuyển và n cuối của cả hai nhóm. Câu có nguồn mức 2 mà không cấu hình nào tìm ra thì **ở lại** nhóm có
  đáp án, với recall@10 = 0.
- **D12. Thống kê.** CI 95 % bootstrap theo cặp, lấy mẫu lại theo nhóm câu, ≥ 10.000 lần, seed cố định; luôn kèm n và hiệu.
  Báo kết quả chung và tách câu follower / câu tự soạn. Mốc so sánh: BM25, dense, hybrid không rerank, chọn ngẫu nhiên. So
  từng thành phần (RQ-09) là phép so phụ, hiệu chỉnh Holm.
- **D13. Nhãn không do máy chấm.** Điểm của Claude Haiku không làm đáp án chuẩn, vì Haiku cũng là một cách rerank có thể bị chấm.

**Cổng tìm kiếm** — đạt khi cả bốn đúng trên test; không đạt thì ghi kết quả thật và không mở chatbot:

1. recall@10 và nDCG@10 (ước lượng điểm) đạt ngưỡng đã khoá theo D3.
2. Cận dưới CI 95 % của hiệu nDCG@10 (hybrid + rerank − BM25) > 0.
3. Mức tụt nDCG@10 của bản bỏ dấu không vượt ngưỡng chốt sau dev, trước test.
4. Tỉ lệ trả lời nhầm và từ chối nhầm không vượt ngưỡng chốt sau dev, trước test.

**Chưa chốt:** tỉ lệ câu follower / câu tự soạn (chưa biết có bao nhiêu câu follower dùng được trước ADR-0007); mức tụt nào trên dev
bị coi là regression (chốt cùng các ngưỡng ở bước 1 của D11).

## Phương án đã cân nhắc

| Phương án | Ưu | Nhược | Vì sao không chọn |
|---|---|---|---|
| Recall@10 làm chỉ số chính | Dễ giải thích | Không phân biệt hạng 1 với hạng 10, không dùng mức "một phần"; đã chạm trần ở demo | Giữ làm chỉ số cổng |
| Khoảng 50 câu có đáp án | Ít công chấm | Dồn hết vào test cũng chỉ đạt độ mạnh gần 80 % khi độ lệch chuẩn là 0,25 | Dễ không kết luận được |
| Khoá 0,80 / 0,60 ngay bây giờ | Không ai sửa được ngưỡng | Hai số là mức tạm, chưa dựa trên lần đo nào | Khoá sau dev vẫn chặn chọn theo kết quả test |
| Chỉ sửa roadmap | Nhanh | Mất lý do và phương án; roadmap sửa được bất cứ lúc nào | Đổi methodology thì ghi ADR |
| Bỏ dấu một phần câu | Ít câu phải chạy | n nhỏ hơn mà không đỡ công: máy bỏ dấu, dùng lại phần lớn nhãn | Bỏ dấu mọi câu |
| 20 câu không có đáp án ở test | Ít công | Không sai câu nào thì cận trên vẫn 16 % | 28 câu |
| Theo dõi 2 tuần trên test | Đúng tập của cổng | Mở test nhiều lần | Dùng dev |

## Hệ quả

- Sửa `docs/roadmap.md` Phase E (dòng Eval) và Phase F (điều kiện 3); mục "Knowledge base + RAG" của
  `docs/claude/data-model.md`; bảng `docs/decisions/README.md`.
- Luật nhất quán `ADR0044-old-eval-plan` chặn hai cụm cũ của roadmap: lúc chốt ngưỡng và cỡ bộ câu tự soạn.
- File RQ-09 (tạo bằng `/new-rq`, ở PR sau) ghi cấu hình, ngưỡng và hash. Nội dung câu hỏi follower không vào repo.
- Phụ thuộc: câu follower cần ADR-0007 trước; câu tự soạn và câu không có đáp án soạn được ngay.
- Rủi ro chấp nhận: một người chấm; recall tính trên nguồn đã biết (top 10 gộp + nguồn biết trước), nguồn đúng mà không cấu hình
  nào tìm ra thì bị bỏ sót; khi theo dõi trên dev, bài mới chưa chấm tính là 0 và phải báo số lượng.
- Xem lại khi: độ lệch chuẩn đo trên dev > 0,30 (tăng cỡ test trước khi mở); κ trên dev vẫn < 0,60 sau khi đã sửa hướng dẫn và chấm lại
  (mức "substantial" của Landis & Koch bắt đầu từ 0,61; 0,60 là ngưỡng Thy duyệt); câu follower dùng được quá ít để báo riêng.

### Hệ quả UI

- Thêm `UI-0044-gate-provisional`: hai ngưỡng trên landing và `/rag-pipeline` giữ nhãn "provisional" tới khi khoá theo D3. Hai
  ngưỡng đang hiện vẫn đúng. Landing và README mới nói bộ test gồm câu hỏi follower thật, chưa nhắc câu tự soạn: sửa ở PR chữ sau.
- Nâng mốc "Cập nhật tới" lên ADR-0044.
