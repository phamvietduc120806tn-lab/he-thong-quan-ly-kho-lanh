# Báo cáo Nghiệm thu Giai đoạn 3: Cảnh báo Bất đồng bộ (Alert & Notify)

- **Ngày thực hiện:** 30/11/2026
- **Trạng thái:** Đạt (PASSED)

---

## 1. Kết quả Triển khai Thành phần

| Thành phần | Đường dẫn | Trạng thái | Ghi chú |
| :--- | :--- | :---: | :--- |
| **Quy tắc Đánh giá Cảnh báo** | [apps/alert/src/rule-engine.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/alert/src/rule-engine.ts) | **Đạt** | Đánh giá vi phạm ngưỡng, thời gian trễ (`gracePeriodSeconds`), trễ trễ (`hysteresis`) chống flapping, phân loại mức độ (`WARNING`, `CRITICAL`). |
| **Dịch vụ Cảnh báo & Leo thang** | [apps/alert/src/alert.service.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/alert/src/alert.service.ts) | **Đạt** | Tiêu thụ `reading.received` & `threshold.updated`, nguyên tắc 1 cảnh báo OPEN cho 1 đợt sự cố, phát hiện mất tín hiệu sau 3 chu kỳ đo (90s), tự động leo thang (`escalation`) sau $N$ phút chưa xác nhận, xử lý an toàn dữ liệu gửi bù trễ. |
| **Dịch vụ Thông báo Đa kênh** | [apps/notify/src/notify.service.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/notify/src/notify.service.ts) | **Đạt** | Phân phối độc lập qua 3 hàng đợi riêng biệt: Email (MailHog), Telegram Bot, Web Realtime (WebSocket). Cơ chế retry có backoff, dead-letter queue; lỗi ở Telegram không chặn Email/Web; lưu vết nhật ký và đo độ trễ. |
| **Kiểm thử Nghiệm thu Giai đoạn 3** | [tests/phase3-alert-notify.test.js](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/tests/phase3-alert-notify.test.js) | **Đạt** | Đo độ trễ từ `received_at` đến khi gửi: $100\% \le 10\text{s}$, $95\% \le 5\text{s}$ cho 50 cảm biến vượt ngưỡng đồng thời khi tắt kênh Telegram. |

---

## 2. Bằng chứng Thực thi Đo lường Hiệu năng (QS1)

```bash
$ node tests/phase3-alert-notify.test.js
=== BẮT ĐẦU KIỂM THỬ GIAI ĐOẠN 3: CẢNH BÁO BẤT ĐỒNG BỘ VÀ THÔNG BÁO ĐA KÊNH ===

--- TEST 1: Quy tắc Cảnh báo, Grace Period & Độ trễ trễ (Hysteresis) ---
✓ TEST 1 ĐẠT: Grace Period và Hysteresis hoạt động chính xác theo quy chuẩn.

--- TEST 2: 50 Cảm biến Vượt ngưỡng Đồng thời & Cô lập Lỗi Kênh Telegram (QS1) ---
- Tổng số cảm biến kích hoạt: 50
- Số thông báo Email thành công: 50/50
- Số thông báo Web thành công: 50/50
- Số thông báo Telegram bị cách ly lỗi: 50/50
- Độ trễ tối thiểu (Min Latency): 3 ms
- Độ trễ trung bình (Avg Latency): 3.99 ms
- Độ trễ phân vị 95 (P95 Latency): 5 ms (Mục tiêu: <= 5.000 ms) -> ĐẠT
- Độ trễ tối đa (Max Latency): 5 ms (Mục tiêu: <= 10.000 ms) -> ĐẠT

--- TEST 3: Chống Spam Cảnh báo & Dữ liệu Gửi bù Muộn ---
✓ TEST 3 ĐẠT: Chống spam và xử lý an toàn dữ liệu gửi bù muộn.

=== TẤT CẢ KIỂM THỬ GIAI ĐOẠN 3 HOÀN TẤT: ĐẠT 100% TIÊU CHÍ NGHIỆM THU ===
```
