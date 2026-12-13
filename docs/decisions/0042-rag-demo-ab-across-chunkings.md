# ADR-0042: A/B của demo RAG không phán quyết khi hai bên khác cách chia đoạn

- **Trạng thái**: Accepted
- **Ngày**: 2026-12-12
- **Người quyết**: Thy — chọn qua câu hỏi 2026-12-12 (phương án "không phán" và vị trí luật ngay trước luật so khoảng
  hạng); đề xuất bởi Claude sau quét `ml-review` cùng ngày

## Bối cảnh

- ADR-0041 mục "Hạng của đáp án", đoạn "So A/B": 5 luật xét theo thứ tự; luật cuối so khoảng hạng của số chính hai
  bên. Hạng là vị trí trong danh sách **chunk** của cách chia đang chọn (ADR-0038 D8: hạng một bài = chunk trúng tốt
  nhất của bài, đếm trên danh sách đoạn).
- Quét `ml-review` 2026-12-12 (3 agent đọc tài liệu phương pháp + đối chiếu code; Claude chạy lại xác nhận):
  `compareAB` (`src/dashboard/src/lib/ragDemo/answer.ts:128#compareAB`) so hạng hai bên mà không xét cách chia.
- Đo trên file demo 2026-12-12 (`data/rag_demo/demo.json`, lần ghép 2026-11-27, script đếm `ways` + `gold_chunks`):
  số chunk mỗi cách chia — whole 19, post 63, fixed_300 102, fixed_500 64, fixed_800 43, recursive_500 65, semantic
  102; số chunk trúng của câu 1 từ 1 (whole) tới 9 (semantic). Thang hạng là 1–19 ở "không chia" nhưng 1–102 ở
  fixed_300, và một bài có thể chiếm nhiều vị trí đầu danh sách đoạn: "hạng 3" ở cách chia này và "hạng 2" ở cách chia
  kia không đo cùng một thứ. Cùng số chunk cũng không cùng thước (fixed_300 và semantic đều 102 đoạn nhưng ranh giới
  đoạn khác nhau).
- Vì sao bây giờ: `compareAB` chưa nối lên trang; RAG PR 4b nối nó vào khối A/B — phải sửa luật trước khi phán quyết
  hiện cho người xem.

## Quyết định

Thay một phần ADR-0041 mục "Hạng của đáp án", đoạn "So A/B": chèn một luật **ngay trước luật so khoảng hạng** — hai
bên dùng **cách chia khác nhau** (trường `way` của cấu hình, 7 cách của ADR-0039) → **"no clear winner"**, kèm lý do
(hạng đếm theo đơn vị khác nhau), mỗi bên vẫn hiện hạng của mình. Chuỗi thành 6 luật, xét theo thứ tự, dừng ở luật đầu
tiên áp được: 1–4 giữ nguyên (câu không có đáp án; một bên "in progress"; "hybrid rơi về BM25" so với dense thật; có
hạng thắng không hạng, cả hai không hạng → "no clear winner"); **5 (mới)** khác cách chia → "no clear winner"; 6 so cả
khoảng (luật 5 cũ).

Luật 4 vẫn áp khi khác cách chia: tìm thấy hay không (not found / filtered out) không phụ thuộc đơn vị đếm. Các lựa
chọn khác (câu ngữ cảnh, lọc metadata, bộ tìm, trộn, rerank, lọc, MMR, K) không đổi đơn vị đếm nên không thuộc luật này.

## Phương án đã cân nhắc

| Phương án | Ưu | Nhược | Vì sao không chọn |
|---|---|---|---|
| **Khác cách chia → không phán** | Thêm 1 luật, không công thức mới; không bao giờ phán sai thước | So 2 cách chia không có phán quyết theo hạng | Thy chọn |
| Luôn so hạng theo **bài** (mỗi bài đếm một lần, ở lần xuất hiện đầu) | Cùng thước 19 bài cho mọi cách chia | Cần công thức khoảng hạng mới khi hoà; câu 5 / 8 đòi chunk chạm ý nên "hạng bài" phải định nghĩa lại; khái niệm mới phải giải thích trên trang; ADR dài (ADR-0041 từng 25 vòng auditor) | Đắt hơn nhiều so với lợi ích ở PR này |
| Cùng chia → hạng đoạn, khác chia → hạng bài | Đúng thước từng trường hợp | Một khối hai thước tuỳ tình huống, khó đọc với người không chuyên; tốn như phương án trên cộng thêm | Như trên |
| Đặt luật mới **lên đầu** chuỗi | Đơn giản | Mất phán quyết đúng "bên tìm thấy thắng bên không tìm thấy" khi khác cách chia | Thy chọn đặt ngay trước luật so khoảng |

## Hệ quả

- `compareAB`: mỗi bên mang thêm cách chia; lý do mới cho "no clear winner"; test trong
  `tests/rag_demo/test_rag_pipeline.py` thêm ca: khác cách chia + hạng không chồng nhau → "no clear winner"; khác cách
  chia + một bên not found → bên có hạng thắng (luật 4 đứng trước); khác cách chia + "in progress" → lý do "in
  progress"; cùng cách chia → so như cũ.
- Docs: đoạn A/B của `docs/claude/data-model.md`; dòng trạng thái ADR-0041 ghi phần bị thay; bảng
  `docs/decisions/README.md`.
- Luật nhất quán `ADR0042-five-ab-rules`: cấm cụm cũ đếm 5 luật A/B ("5 điều của ADR-0041", "A/B 5 bước") ngoài ADR và
  sổ audit lịch sử; ca miss là câu đúng đếm 6 luật (`tests/scripts/test_consistency.py`).
- Rủi ro chấp nhận: người xem so 2 cách chia chỉ thấy hai hạng cạnh nhau, không có phán quyết.
- Xem lại khi: cần phán quyết giữa 2 cách chia (Thy hoặc người xem hỏi "cách chia nào tìm ra đáp án sớm hơn") →
  phương án hạng theo bài, ADR mới; hoặc khi demo thêm chỉ số gộp theo bài (VD recall@k trên 9 câu có đáp án), vốn tự
  cùng thước giữa các cách chia.

### Hệ quả UI

- Thêm `UI-0042-ab-different-chunking`: trang ghi lý do ("the two sides cut the posts differently, so their ranks
  count different units" — chữ nháp, Thy duyệt) cạnh hạng của mỗi bên; bảng A / B ghi tên cách chia của mỗi bên.
- Sửa `UI-0038-gold-definition`: chuỗi A/B liệt kê thêm luật khác cách chia, đặt trước luật so khoảng.
- Nâng mốc "Cập nhật tới" lên ADR-0042.
