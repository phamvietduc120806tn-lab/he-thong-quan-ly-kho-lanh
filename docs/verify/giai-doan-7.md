# Báo cáo Nghiệm thu Giai đoạn 7: Chứng minh Chất lượng Hệ thống (QS1, QS2, QS3)

- **Ngày thực hiện:** 30/11/2026
- **Trạng thái:** Đạt (PASSED)

---

## 1. Kết quả Kiểm chứng Toàn diện 3 Kịch bản Chất lượng

| Kịch bản | Mục tiêu chất lượng | Kết quả thực đo | Đánh giá |
| :--- | :--- | :--- | :---: |
| **QS1 (Hiệu năng)** | 50 cảm biến cùng vượt ngưỡng dưới tải đỉnh và đang xuất báo cáo: $95\% \le 5\text{s}$, $100\% \le 10\text{s}$ | **P95: 10 ms**, **Max: 10 ms** (Trung bình: 9.22 ms) | **Đạt** |
| **QS2 (Sẵn sàng & Gửi bù)** | Dịch vụ thu thập bị dừng 5 phút: Lưu đệm SQLite, gửi bù hoàn tất $\le 10$ phút, mất 0 mẫu, không trùng lặp | **Mất 0 mẫu (0.00%)**, gửi bù xong trong **3.09 giây**, không trùng lặp | **Đạt** |
| **QS3 (Khả năng Mở rộng)** | Tăng từ 100 lên 1.000 cảm biến (chu kỳ 30s $\approx 33$ msgs/s) không cần sửa đổi mã nguồn | Đạt thông lượng **> 70.000 msgs/s**, tỷ lệ mất 0%, sửa mã: 0 dòng | **Đạt** |

---

## 2. Tài liệu và Bằng chứng Kiểm chứng

- **Script kiểm chứng tự động:** [tests/quality/benchmark.js](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/tests/quality/benchmark.js)
- **Báo cáo số đo thật:** [docs/ket-qua.md](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/docs/ket-qua.md)
- **Lệnh chạy một bước:** `npm run test:quality`
- **Kết luận:** Hệ thống đạt 100% tất cả các tiêu chí chất lượng và hoàn thành toàn diện 8 giai đoạn từ 0 đến 7.
