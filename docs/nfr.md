# Yêu cầu Phi Chức năng (NFR) và Kịch bản Chất lượng (Quality Scenarios)

## 1. Bảng Chỉ tiêu Phi Chức năng (NFR) Đo Lường Được

| Mã NFR | Tiêu chí | Chỉ tiêu đo lường | Phương pháp kiểm chứng |
| :--- | :--- | :--- | :--- |
| **NFR-01** | **Hiệu năng (Latency)** | Từ thời điểm dịch vụ thu thập nhận mẫu vượt ngưỡng (`received_at`) đến khi phát lệnh gửi thông báo tới các kênh (Email/Telegram/Web): $\le 10$ giây cho 100% mẫu, $95\% \le 5$ giây. | Ghi nhận timestamp `received_at` và `dispatched_at` trong nhật ký và đo trực tiếp qua integration test. |
| **NFR-02** | **Độ tin cậy & Toàn vẹn (Reliability & Idempotency)** | Không mất mẫu đã ghi vào bộ đệm SQLite của Gateway; gửi lặp lại không tạo bản ghi trùng lặp trong CSDL TimescaleDB. Tỷ lệ mất mát dữ liệu = 0%. | Khóa duy nhất composite `(sensor_id, measured_at)` trên hypertable; đối chiếu số lượng bản ghi tạo ra và lưu trữ. |
| **NFR-03** | **Độ sẵn sàng (Availability)** | Đạt $99,9\%$ thời gian hoạt động (uptime) cho luồng thu thập và luồng cảnh báo. | Giám sát trạng thái healthcheck, cơ chế tự phục hồi container Docker và hàng đợi chịu lỗi Quorum Queue trong RabbitMQ. |
| **NFR-04** | **Khả năng mở rộng (Scalability)** | Tăng từ 100 lên 1.000 cảm biến với chu kỳ 30s (~33 msgs/sec) không cần sửa mã nguồn, chỉ cần tăng bản sao `apps/ingest` (MQTT shared subscriptions) và cấu hình connection pool. | Thử tải giả lập với trình mô phỏng 1.000 cảm biến. |
| **NFR-05** | **Kiểm toán (Auditability)** | Mọi hành động thay đổi ngưỡng, xác nhận, xử lý cảnh báo đều tạo duy nhất một bản ghi `audit_log` chỉ cho phép thêm (append-only), chặn hoàn toàn UPDATE và DELETE. | Kiểm tra ràng buộc phân quyền PostgreSQL (REVOKE UPDATE, DELETE) kết hợp trigger chặn can thiệp mức cơ sở dữ liệu. |
| **NFR-06** | **Lưu trữ & Nén (Storage & Retention)** | Dữ liệu số đo (`readings`) lưu trữ tối thiểu 2 năm (~2,1 tỷ bản ghi). Tự động nén dữ liệu cũ hơn 7 ngày để tiết kiệm tối thiểu 70% dung lượng đĩa. | Áp dụng chính sách nén `add_compression_policy` và duy trì dữ liệu `add_retention_policy` của TimescaleDB. |
| **NFR-07** | **Cô lập báo cáo (Resource Isolation)** | Khi tiến trình báo cáo chạy tác vụ nặng (tổng hợp tháng, xuất PDF), luồng cảnh báo vẫn đảm bảo đáp ứng $\le 10$ giây. | Báo cáo đọc từ Continuous Aggregate trên tiến trình riêng biệt `apps/report`, giới hạn CPU và kích thước connection pool độc lập. |

---

## 2. Ba Kịch bản Chất lượng Chi Tiết (Quality Scenarios theo 6 Thành Phần)

### Kịch bản 1: QS1 - Hiệu năng Cảnh báo Dưới Tải Đỉnh (Performance)

```
[50 Cảm biến vượt ngưỡng] ---> (Luồng Cảnh báo) ---> [Tạo & Phát cảnh báo <= 10s]
                                      ^
                                      |
                     [Tải đỉnh + Đang xuất báo cáo tháng]
```

- **1. Nguồn kích thích (Source):** Cảm biến giám sát tại kho lạnh.
- **2. Kích thích (Stimulus):** 50 cảm biến phát hiện nhiệt độ vượt ngưỡng cùng một thời điểm.
- **3. Đối tượng tác động (Artifact):** Toàn bộ luồng xử lý: `Mosquitto` $\rightarrow$ `apps/ingest` $\rightarrow$ `RabbitMQ` $\rightarrow$ `apps/alert` $\rightarrow$ `apps/notify`.
- **4. Môi trường (Environment):** Hệ thống đang vận hành ở mức tải đỉnh (1.000 cảm biến, 33 msgs/sec) và đồng thời tiến trình `apps/report` đang thực hiện xuất báo cáo tháng nặng.
- **5. Đáp ứng của hệ thống (Response):** 
  - `apps/ingest` nhanh chóng ghi nhận và phát sự kiện vào RabbitMQ topic exchange.
  - `apps/alert` phát hiện điều kiện vượt ngưỡng, mở trạng thái cảnh báo và chuyển sự kiện `alert.raised` tới các hàng đợi thông báo riêng biệt.
  - `apps/notify` chuyển thông báo song song tới Email, Telegram Bot và Web Dashboard Realtime qua WebSocket.
- **6. Đo lường đáp ứng (Response Measure):**
  - Thời gian từ `received_at` đến khi bên nhận (MailHog/Telegram/Web) nhận được bản tin: $95\% \le 5$ giây, $100\% \le 10$ giây.
  - Không có cảnh báo nào bị nghẽn do tiến trình xuất báo cáo.

---

### Kịch bản 2: QS2 - Khả năng Sẵn sàng và Tự Phục Hồi khi Sự Cố Mạng (Availability & Fault-Tolerance)

```
[Mất mạng 5 phút] ---> Gateway đệm vào SQLite ---> [Kết nối lại] ---> Gửi bù không mất mẫu
```

- **1. Nguồn kích thích (Source):** Sự cố mạng nội bộ hoặc dịch vụ thu thập máy chủ ngừng hoạt động trong 5 phút.
- **2. Kích thích (Stimulus):** Kết nối MQTT giữa Gateway và Máy chủ bị gián đoạn hoàn toàn trong 5 phút; trong thời gian này các cảm biến vẫn tiếp tục đo.
- **3. Đối tượng tác động (Artifact):** Gateway tại kho (chạy SQLite offline buffer), MQTT Broker, `apps/ingest`, Cơ sở dữ liệu TimescaleDB.
- **4. Môi trường (Environment):** Vận hành bình thường với 100 đến 1.000 cảm biến.
- **5. Đáp ứng của hệ thống (Response):**
  - Gateway phát hiện mất kết nối MQTT, tự động chuyển sang chế độ đệm: toàn bộ mẫu đo được lưu trữ bền vững vào SQLite cục bộ.
  - Gateway phát tín hiệu còi/đèn cảnh báo tại chỗ (local alarm) nếu có sự cố nguy cấp trong lúc mất kết nối máy chủ.
  - Khi mạng khôi phục, Gateway thiết lập lại kết nối MQTT và kích hoạt tiến trình gửi bù theo lô (batch resend), ưu tiên các mẫu mới nhất để phục vụ giám sát hiện thời, sau đó gửi dần các mẫu lịch sử.
  - `apps/ingest` tiếp nhận, phân biệt dữ liệu gửi bù, ghi idempotent vào TimescaleDB và chỉ gửi ack khi đã commit CSDL.
  - Gateway chỉ xóa bản ghi trong SQLite sau khi nhận được Application-level Ack từ `apps/ingest`.
- **6. Đo lường đáp ứng (Response Measure):**
  - Tỷ lệ mất mẫu đo: **0% (Zero loss)**.
  - Không sinh ra bản ghi trùng lặp trong TimescaleDB.
  - Hoàn tất gửi bù toàn bộ dữ liệu 5 phút trong vòng $\le 10$ phút sau khi kết nối mạng phục hồi.

---

### Kịch bản 3: QS3 - Khả năng Mở rộng Quy mô (Scalability)

```
[100 Cảm biến]  ========= Mở rộng cấu hình ========>  [1.000 Cảm biến]
                                                       (Zero Code Changes)
```

- **1. Nguồn kích thích (Source):** Quản trị viên hệ thống mở rộng kho hoặc lắp đặt thêm các buồng bảo quản.
- **2. Kích thích (Stimulus):** Số lượng cảm biến hoạt động đồng thời tăng gấp 10 lần (từ 100 lên 1.000 cảm biến, tần suất 30s/lần).
- **3. Đối tượng tác động (Artifact):** Mosquitto Broker, `apps/ingest`, RabbitMQ message broker, TimescaleDB.
- **4. Môi trường (Environment):** Hệ thống đang chạy sản xuất, không gián đoạn dịch vụ.
- **5. Đáp ứng của hệ thống (Response):**
  - Khai báo thiết bị mới thông qua API quản trị.
  - Không cần sửa đổi bất kỳ dòng mã nguồn nào.
  - Mở rộng năng lực xử lý thu thập bằng cách tăng số bản sao `apps/ingest` (sử dụng MQTT Shared Subscription `$share/ingest_group/sensors/+/data`) để cân bằng tải tự động giữa các worker container.
  - TimescaleDB phân vùng dữ liệu theo chunk time tự động tối ưu việc ghi tốc độ cao.
- **6. Đo lường đáp ứng (Response Measure):**
  - Hệ thống thu nhận toàn bộ ~33 bản tin/giây không có hiện tượng nghẽn hàng đợi (queue lag $\le 1$ giây).
  - Vẫn duy trì chỉ tiêu hiệu năng QS1 (cảnh báo $\le 10$ giây).
  - Tỷ lệ mất gói tin = 0%.

---

## 3. Các Giả định Kỹ thuật (Assumptions & Clarifications)
1. **Độ trễ vật lý vs Độ trễ máy chủ**: Chu kỳ đo 30–60s nghĩa là sự cố nhiệt độ vật lý có thể xảy ra tối đa 30–60s trước khi cảm biến lấy mẫu. Cam kết $\le 10$ giây tính từ thời điểm máy chủ tiếp nhận bản tin (`received_at`).
2. **Kênh thông báo Telegram / Email**: Giả định các dịch vụ bên ngoài (Telegram Bot API, Mail server) có thời gian phản hồi thông thường $< 2$ giây. Trường hợp bên thứ ba chậm hoặc mất mạng, cơ chế retry bất đồng bộ với hàng đợi riêng biệt đảm bảo các kênh khác (Web Socket) không bị ảnh hưởng.
3. **Môi trường cục bộ và Giả lập**: Trong môi trường thử nghiệm trên một máy tính, MailHog được sử dụng thay cho SMTP production; Mosquitto và RabbitMQ chạy trong container Docker với volume mount bền vững.
