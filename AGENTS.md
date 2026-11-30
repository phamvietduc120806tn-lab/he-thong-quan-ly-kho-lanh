# Dự án: Giám sát nhiệt độ kho lạnh

- Đề bài: docs/de-bai.md. Trả lời và viết tài liệu bằng tiếng Việt; tên mã bằng tiếng Anh.
- Stack: TypeScript, NestJS, Mosquitto, RabbitMQ, TimescaleDB, React + Vite, Docker Compose. Không đổi nếu chưa hỏi.
- Kiến trúc: hướng sự kiện. Dịch vụ giao tiếp qua sự kiện, kiểu sự kiện khai báo trong packages/shared.
- Mọi consumer phải idempotent, ack sau khi đã ghi bền, lỗi quá số lần thử thì vào dead-letter queue.
- Thời gian lưu UTC; phân biệt measured_at và received_at.
- audit_log chỉ được INSERT.
- Bí mật để trong .env, không commit.
- Mỗi thay đổi logic phải có test. Không sửa hoặc bỏ test để cho qua; nếu test sai, giải thích trước.
- Chỉ làm đúng giai đoạn được giao. Xong thì báo lệnh đã chạy, kết quả và phần chưa đạt.
