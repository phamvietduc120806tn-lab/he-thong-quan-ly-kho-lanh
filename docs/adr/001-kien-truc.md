# Báo cáo Quyết định Kiến trúc (ADR) 001: Lựa chọn Kiến trúc Hệ thống Giám sát Kho lạnh

- **Trạng thái:** Đã chấp thuận (Accepted)
- **Ngày:** 30/11/2026
- **Tác giả:** Đội ngũ Kỹ thuật Hệ thống Quản lý Kho lạnh

---

## 1. Bối cảnh và Đặt vấn đề (Context)
Hệ thống giám sát chuỗi cung ứng lạnh cần xử lý dữ liệu thời gian thực từ 100 đến 1.000 cảm biến nhiệt độ và độ ẩm, với chu kỳ đo 30–60 giây (tải đỉnh khoảng 33 bản tin/giây). Dữ liệu phát sinh hàng ngày đạt khoảng 2,88 triệu bản ghi và cần lưu trữ tối thiểu 2 năm (~2,1 tỷ bản ghi, ~210 GB thô).

Các thách thức then chốt:
1. **Cảnh báo khẩn cấp trong $\le 10$ giây**: Khi phát hiện vượt ngưỡng, cảnh báo phải tới người nhận qua nhiều kênh (Web, Email, Telegram) song song.
2. **Cô lập báo cáo**: Các tác vụ báo cáo nặng (phân tích tháng, xuất PDF) không được làm nghẽn hoặc suy giảm tốc độ cảnh báo.
3. **Chịu lỗi và gửi bù**: Không mất mẫu khi rớt mạng; hỗ trợ gửi bù hàng trăm ngàn bản ghi mà không sinh trùng lặp.
4. **Chi phí và độ phức tạp vận hành**: Cần cân đối giữa khả năng mở rộng, độ phức tạp triển khai và chi phí hạ tầng.

---

## 2. So sánh các Phương án Kiến trúc (Architecture Options)

| Tiêu chí | Phương án A: Phân lớp Nguyên khối (Layered Monolith) | Phương án B: Hướng sự kiện, Ít dịch vụ (Event-Driven Service-Based) | Phương án C: Microservices Đầy đủ (Full Microservices) |
| :--- | :--- | :--- | :--- |
| **Chi phí xây dựng & triển khai** | **Thấp nhất**: 1 repository, 1 tiến trình chạy duy nhất, 1 CSDL. | **Trung bình**: Monorepo, 5–6 dịch vụ theo chức năng cụ thể, 1 Message Broker (RabbitMQ), 1 CSDL TimescaleDB. | **Rất cao**: Nhiều repo hoặc đa CSDL phân tán, Service Mesh, Distributed Tracing, API Gateway phức tạp. |
| **Gửi cảnh báo đa kênh song song** | Ghép chặt; nếu gọi gửi Email/Telegram đồng bộ hoặc chạy chung pool sẽ nghẽn luồng tiếp nhận số đo. | Tách biệt qua các hàng đợi RabbitMQ riêng biệt; thêm bớt kênh thông báo chỉ cần bind thêm queue mà không sửa luồng alert. | Rất tốt, mỗi kênh có thể là 1 microservice riêng. |
| **Cô lập tác vụ báo cáo** | **Kém**: Báo cáo tháng quét hàng triệu dòng CPU/RAM cao dễ làm sập hoặc nghẽn luồng web và ingest. | **Rất tốt**: Dịch vụ `apps/report` là tiến trình riêng, có connection pool riêng và đọc từ Continuous Aggregates của TimescaleDB. | Rất tốt, báo cáo tách hẳn CSDL replica hoặc OLAP riêng. |
| **Khả năng mở rộng (Scale)** | Phải nhân bản toàn bộ khối nguyên khối, gây lãng phí bộ nhớ và kết nối CSDL. | Nhân bản độc lập dịch vụ cần scale (ví dụ: scale `apps/ingest` theo MQTT shared subscription). | Nhân bản cực kỳ chi tiết cho từng domain nhỏ. |
| **Độ chịu lỗi từng phần (Fault Isolation)** | Kém: Lỗi rò bộ nhớ hoặc crash ở tiến trình báo cáo sẽ kéo theo sập cả hệ thống cảnh báo. | Tốt: Broker lưu giữ sự kiện; một worker chết thì bản tin nằm trong queue chờ worker khác hoặc khởi động lại. | Rất tốt: Cách ly hoàn toàn lỗi giữa các domain. |
| **Tính nhất quán dữ liệu** | Nhất quán mạnh (ACID) tức thì trên 1 CSDL. | Nhất quán cuối cùng (Eventual Consistency) cho các sự kiện hạ nguồn; dữ liệu gốc lưu bền vững trước khi ack. | Nhất quán cuối cùng, cần Saga / 2PC phức tạp giữa các dịch vụ. |
| **Độ phức tạp kiểm thử và gỡ lỗi** | Đơn giản, dễ debug cục bộ. | Trung bình: Dễ kiểm thử tự động với Docker Compose mô phỏng toàn bộ môi trường. | Rất phức tạp: Cần môi trường Kubernetes, hợp đồng API liên tục thay đổi. |

---

## 3. Quyết định (Decision)

**Chọn Phương án B: Kiến trúc Hướng sự kiện với Ít dịch vụ (Service-Based, Event-Driven Architecture) trong Monorepo.**

Cấu trúc phân rã dịch vụ:
1. `apps/simulator`: Trình giả lập Gateway và cảm biến, có SQLite đệm ngoại tuyến.
2. `apps/ingest`: Dịch vụ tiếp nhận MQTT (Mosquitto), kiểm tra schema, ghi số đo vào TimescaleDB, phát sự kiện `reading.received` qua Outbox/RabbitMQ.
3. `apps/alert`: Dịch vụ đánh giá ngưỡng, trễ, hysteresis, quản lý trạng thái cảnh báo và leo thang (escalation).
4. `apps/notify`: Dịch vụ điều hướng và gửi thông báo đa kênh (Email, Telegram, Web Realtime).
5. `apps/api`: REST API quản trị, xác thực JWT, RBAC, phân quyền, cấu hình thiết bị/ngưỡng, và ghi nhật ký kiểm toán `audit_log`.
6. `apps/report`: Dịch vụ tổng hợp số liệu, xuất báo cáo CSV/PDF định kỳ qua hàng đợi bất đồng bộ.
7. `apps/web`: Ứng dụng giao diện người dùng React + Vite.

Hạ tầng nền tảng:
- **Broker thông điệp**: Mosquitto (MQTT QoS 1 cho thiết bị) + RabbitMQ (Topic Exchange, Quorum Queues, Dead-Letter Queues cho giao tiếp giữa các dịch vụ backend).
- **Cơ sở dữ liệu**: PostgreSQL kết hợp phần mở rộng **TimescaleDB** (Hypertable tối ưu chuỗi thời gian, Continuous Aggregate và Nén dữ liệu).
- **Quản lý mã nguồn**: Monorepo với `packages/shared` chứa toàn bộ Data Transfer Objects (DTO), enum, giao diện sự kiện dùng chung.

---

## 4. Đánh đổi và Giải pháp Giảm thiểu Rủi ro (Trade-offs & Mitigations)

1. **Đánh đổi: Nhất quán cuối cùng (Eventual Consistency)**
   - *Rủi ro*: Sau khi nhận số đo, cảnh báo xuất hiện sau vài mili-giây tới vài giây chứ không lập tức tức thì trên cùng 1 transaction CSDL.
   - *Giải pháp*: Với yêu cầu nghiệp vụ $\le 10$ giây, độ trễ vài trăm mili-giây qua RabbitMQ là hoàn toàn nằm trong giới hạn cho phép. Sử dụng Outbox Pattern hoặc commit CSDL trước khi phát sự kiện đảm bảo không bao giờ phát sự kiện rác.

2. **Đánh đổi: Xử lý thông điệp trùng lặp (Message Duplication)**
   - *Rủi ro*: Giao thức MQTT QoS 1 và cơ chế Retry của RabbitMQ đảm bảo "At-least-once delivery", có khả năng gửi trùng bản tin khi có sự cố mạng.
   - *Giải pháp*: Tất cả các consumer đều thiết kế theo nguyên tắc **Idempotent**. Khóa duy nhất composite `(sensor_id, measured_at)` trên bảng `readings` chặn hoàn toàn việc ghi trùng số đo. Trạng thái cảnh báo kiểm tra trạng thái mở hiện hành trước khi sinh bản ghi mới.

3. **Đánh đổi: Độ tin cậy của Message Broker**
   - *Rủi ro*: Nếu RabbitMQ bị lỗi, các dịch vụ không thể trao đổi sự kiện cảnh báo.
   - *Giải pháp*: Sử dụng Persistent Messages và Quorum Queues trong RabbitMQ. Cấu hình Docker Compose với volume lưu trữ bền vững và cơ chế tự khởi động lại `restart: unless-stopped`.
