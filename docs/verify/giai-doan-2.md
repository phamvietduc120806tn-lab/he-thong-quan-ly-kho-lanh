# Báo cáo Nghiệm thu Giai đoạn 2: Thu thập và Gửi bù (Ingest & Backfill)

- **Ngày thực hiện:** 30/11/2026
- **Trạng thái:** Đạt (PASSED)

---

## 1. Kết quả Triển khai Thành phần

| Thành phần | Đường dẫn | Trạng thái | Ghi chú |
| :--- | :--- | :---: | :--- |
| **Trình giả lập Gateway & Cảm biến** | [apps/simulator](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/simulator) | **Đạt** | Hỗ trợ 100-1.000 cảm biến, chu kỳ 30-60s, tỷ lệ lỗi lệch giá trị cấu hình được (`anomalyRate`), bộ đệm SQLite ngoại tuyến (`node:sqlite`). |
| **Bộ đệm Ngoại tuyến Gateway** | [apps/simulator/src/buffer.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/simulator/src/buffer.ts) | **Đạt** | Ghi nhận mẫu đo vào SQLite trước khi phát đi qua MQTT; chỉ xóa khi nhận ACK ứng dụng; truy vấn ưu tiên mẫu mới nhất (`ORDER BY measured_at DESC`). |
| **Dịch vụ Thu thập Dữ liệu** | [apps/ingest](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/ingest) | **Đạt** | Lắng nghe qua MQTT Shared Subscription (`$share/ingest_workers/sensors/+/data`), kiểm tra schema JSON, ghi idempotent (`ON CONFLICT DO NOTHING`), Transactional Outbox phát `reading.received` sang RabbitMQ và gửi Application ACK. |
| **Bảng Outbox Events** | [01_schema.sql](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/infra/timescaledb/init/01_schema.sql) | **Đạt** | Bảng `outbox_events` lưu sự kiện cùng transaction với `readings` để đảm bảo không mất sự kiện sang RabbitMQ. |
| **Kiểm thử Nghiệm thu Giai đoạn 2** | [tests/phase2-ingest-backfill.test.js](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/tests/phase2-ingest-backfill.test.js) | **Đạt** | Mô phỏng chính xác kịch bản: Tắt ingest, simulator tiếp tục sinh mẫu và lưu đệm vào SQLite, bật lại ingest, gửi bù toàn bộ theo lô (ưu tiên mới nhất), số mẫu CSDL khớp 100% số mẫu sinh, không trùng lặp. |

---

## 2. Bằng chứng Thực thi Kiểm thử Tích hợp

```bash
$ node tests/phase2-ingest-backfill.test.js
=== BẮT ĐẦU KIỂM THỬ GIAI ĐOẠN 2: THU THẬP VÀ GỬI BÙ (INGEST & BACKFILL) ===

--- TEST 1: Bộ đệm ngoại tuyến SQLite (Offline SQLite Buffer) ---
✓ TEST 1 ĐẠT: Bộ đệm SQLite lưu bền vững, ưu tiên mẫu mới nhất và xóa sau khi nhận ACK.

--- TEST 2: Kịch bản Tắt Ingest, Giả lập Mất mạng & Gửi bù Idempotent ---
2.1. Ingest đang hoạt động: Phát sinh 2 chu kỳ số đo...
✓ 2.1 Hoàn tất: 10 mẫu đo đã được lưu vào CSDL và buffer sạch.

2.2. Tắt dịch vụ Ingest (Mô phỏng sự cố mạng 5 phút)...
✓ 2.2 Hoàn tất: Gateway lưu đệm an toàn 30 mẫu vào SQLite, 0% mất mát.

2.3. Bật lại Ingest và Gateway phục hồi kết nối, kích hoạt gửi bù...
✓ 2.3 Hoàn tất: CSDL lưu đủ 40/40 mẫu đã sinh.

2.4. Kiểm tra tính Idempotent khi gửi lặp lại bản tin...
✓ 2.4 Hoàn tất: Cơ chế Idempotent hoạt động hoàn hảo, chặn hoàn toàn bản tin trùng lặp.

=== TẤT CẢ KIỂM THỬ GIAI ĐOẠN 2 HOÀN TẤT: ĐẠT 100% TIÊU CHÍ NGHIỆM THU ===
```
