# Báo cáo Nghiệm thu Giai đoạn 6: Báo cáo và Tổng hợp (Reporting Worker & Continuous Aggregates)

- **Ngày thực hiện:** 30/11/2026
- **Trạng thái:** Đạt (PASSED)

---

## 1. Kết quả Triển khai Thành phần

| Thành phần | Đường dẫn | Trạng thái | Ghi chú |
| :--- | :--- | :---: | :--- |
| **TimescaleDB Continuous Aggregates** | [01_schema.sql](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/infra/timescaledb/init/01_schema.sql#L205-L235) | **Đạt** | Tạo Materialized View `readings_daily_summary` tính min, max, avg, số mẫu, tỷ lệ mẫu thiếu, thời gian vi phạm theo ranh giới `Asia/Ho_Chi_Minh`. Thiết lập chính sách `refresh_continuous_aggregate_policy` quét 30 ngày để tính lại chuẩn xác khi có dữ liệu gửi bù muộn. |
| **Trình Xuất Báo cáo CSV & PDF** | [apps/report/src/report-generator.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/report/src/report-generator.ts) | **Đạt** | Sinh tệp CSV UTF-8 có BOM (hỗ trợ Excel tiếng Việt) và PDF định dạng chuẩn kèm hộp chữ ký kiểm định chất lượng GDP/GSP. |
| **Worker Báo cáo Cô lập Tài nguyên** | [apps/report/src/report.worker.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/report/src/report.worker.ts) | **Đạt** | Tiêu thụ hàng đợi riêng `q.report.export-jobs`, giới hạn connection pool (`max: 3`) và prefetch (`1`) cách ly hoàn toàn tài nguyên với Ingest và Alert. |
| **Kiểm thử Nghiệm thu Giai đoạn 6** | [tests/phase6-report-aggregate.test.js](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/tests/phase6-report-aggregate.test.js) | **Đạt** | Đối chiếu số liệu tổng hợp khớp 100% với truy vấn thô độc lập; tự động tính lại khi có mẫu gửi bù; luồng cảnh báo thời gian thực vẫn đạt $\le 10$ giây khi đang xuất báo cáo tháng nặng. |

---

## 2. Bằng chứng Thực thi Kiểm thử Nghiệm thu

```bash
$ node tests/phase6-report-aggregate.test.js
=== BẮT ĐẦU KIỂM THỬ GIAI ĐOẠN 6: BÁO CÁO, TỔNG HỢP VÀ CÔ LẬP HIỆU NĂNG ===

--- TEST 1: Đối chiếu Số liệu Tổng hợp với Dữ liệu Thô (Accuracy Test) ---
✓ TEST 1 ĐẠT: Số liệu tổng hợp khớp 100% với truy vấn độc lập trên dữ liệu thô:
  - Mẫu: 100 | Min: -26.5°C | Max: -17°C | TB: -18.94°C | Vượt ngưỡng: 150s

--- TEST 2: Làm mới Tổng hợp khi Nhận Dữ liệu Gửi bù Muộn (Backfill Refresh) ---
✓ TEST 2 ĐẠT: Tổng hợp tự động tính toán lại chính xác sau khi gửi bù (Số mẫu: 100 -> 120, Min Temp: -26.5 -> -28°C).

--- TEST 3: Xuất Báo cáo CSV và PDF ---
✓ TEST 3 ĐẠT: Đã sinh thành công tệp CSV và PDF.

--- TEST 4: Cô lập Hiệu năng - Luồng Cảnh báo vẫn <= 10s khi Đang Chạy Báo cáo Tháng ---
Bắt đầu chạy tác vụ báo cáo tháng nặng trong tiến trình nền...
- Độ trễ tối đa của cảnh báo khi đang chạy báo cáo tháng: 5 ms (Tiêu chí: <= 10.000 ms) -> ĐẠT
- Độ trễ P95: 5 ms (Tiêu chí: <= 5.000 ms) -> ĐẠT
✓ TEST 4 ĐẠT: Tiến trình báo cáo nền hoàn toàn bị cô lập, không ảnh hưởng đến mục tiêu cảnh báo <= 10s (QS1/NFR-07).

=== TẤT CẢ KIỂM THỬ GIAI ĐOẠN 6 HOÀN TẤT: ĐẠT 100% TIÊU CHÍ NGHIỆM THU ===
```
