---
name: verify-phase
description: Dùng khi kết thúc một giai đoạn để kiểm tra build, test và tiêu chí nghiệm thu.
---

1. Chạy docker compose up -d và chờ mọi dịch vụ healthy.
2. Chạy lint, build, test; ghi lại kết quả thật.
3. Đối chiếu từng tiêu chí nghiệm thu: Đạt / Không đạt, kèm bằng chứng.
4. Ghi báo cáo vào docs/verify/giai-doan-N.md. Chưa sửa gì khi chưa được đồng ý.
