# Đề bài: Hệ thống Giám sát Nhiệt độ & Độ ẩm Kho lạnh Thực phẩm (Cold Chain Monitoring System)

## 1. Giới thiệu tổng quan
Hệ thống giám sát nhiệt độ và độ ẩm kho lạnh thời gian thực phục vụ chuỗi cung ứng lạnh thực phẩm (cold chain), đảm bảo các mặt hàng thực phẩm tươi sống, thực phẩm mát, thủy hải sản và thực phẩm đông lạnh luôn được bảo quản ở điều kiện nhiệt độ và độ ẩm đạt chuẩn an toàn vệ sinh thực phẩm (HACCP / ISO 22000).

Hệ thống kết nối với mạng lưới cảm biến thông qua các gateway tại kho, thu thập số đo, lưu trữ lịch sử lâu dài, phát hiện tức thì các sai lệch ngưỡng, gửi cảnh báo đa kênh (Email, Telegram, Web Realtime), quản lý quy trình xử lý sự cố, và lập báo cáo định kỳ phục vụ kiểm toán chất lượng.

---

## 2. Quy mô và Đặc tính kỹ thuật
- **Số lượng cảm biến**: Hỗ trợ mở rộng từ 100 đến 1.000 cảm biến.
- **Chu kỳ đo**: 30 – 60 giây / lần đo.
- **Tải đỉnh**: 1.000 cảm biến ÷ 30 giây ≈ 33 bản tin/giây.
- **Dung lượng phát sinh**:
  - Mỗi ngày: ~2,88 triệu bản ghi.
  - 2 năm (730 ngày): ~2,1 tỷ bản ghi.
  - Dung lượng thô ước tính: ~210 GB (giả định ~100 bytes/bản ghi thô chưa nén và chỉ mục).
- **Chịu lỗi mạng**: Gateway phục vụ đến 1.000 cảm biến khi mất mạng 1 giờ phải có khả năng lưu đệm ngoại tuyến (SQLite) và gửi bù ~120.000 bản ghi sau khi kết nối phục hồi mà không mất mát hoặc tạo bản ghi trùng lặp.

---

## 3. Yêu cầu chức năng (FR)
1. **Thu thập dữ liệu cảm biến**:
   - Nhận dữ liệu nhiệt độ, độ ẩm qua giao thức MQTT (QoS 1).
   - Kiểm tra tính hợp lệ của dữ liệu (schema validation) và xác thực thiết bị.
   - Ghi nhận thời điểm đo (`measured_at`) và thời điểm hệ thống nhận (`received_at`) theo chuẩn UTC.
   - Cơ chế lưu đệm tại gateway (SQLite) và gửi bù tự động theo lô khi có mạng trở lại, ưu tiên các mẫu mới nhất.
   - Đảm bảo tính Idempotent khi ghi dữ liệu.

2. **Quản lý Ngưỡng & Cảnh báo (Alerting & Escalation)**:
   - Cấu hình ngưỡng nhiệt độ (min/max), độ ẩm (min/max) theo từng cảm biến hoặc nhóm cảm biến, có phiên bản quản lý.
   - Hỗ trợ độ trễ cấu hình được (grace period) và độ trễ trễ (hysteresis) để chống cảnh báo dao động (flapping).
   - Phát hiện mất tín hiệu cảm biến (heartbeat/keepalive timeout sau 3 chu kỳ đo không nhận được tin).
   - Quản lý vòng đời cảnh báo: `OPEN` -> `ACKNOWLEDGED` -> `RESOLVED`.
   - Một sự cố đang mở chỉ duy trì một cảnh báo duy nhất (không spam cảnh báo cho cùng một đợt vượt ngưỡng).
   - Cơ chế leo thang cảnh báo (Escalation): Nếu cảnh báo chưa được xác nhận sau N phút, tự động thông báo tới cấp quản lý cao hơn.
   - Dữ liệu gửi bù muộn (late-arriving data) phải được gắn nhãn dữ liệu trễ và không ghi đè trạng thái hiện tại.

3. **Thông báo đa kênh (Notification)**:
   - Phát thông báo qua nhiều kênh độc lập: Email (SMTP / MailHog trong dev), Telegram Bot, Web Realtime (WebSocket).
   - Cách ly lỗi giữa các kênh: Kênh Telegram lỗi không được chặn kênh Email hay Web.
   - Retry với exponential backoff và chuyển vào Dead-Letter Queue (DLQ) khi thất bại quá số lần quy định.

4. **Xác thực, Phân quyền & Nhật ký kiểm toán (Audit Log)**:
   - Đăng nhập xác thực bằng JWT.
   - Phân quyền theo vai trò (RBAC): `Admin`, `Manager`, `Technician`.
   - Quản lý vòng đời cảm biến, gateway, cấu hình hiệu chuẩn (ngày đến hạn, cảnh báo hiệu chuẩn).
   - Quy trình xác nhận và ghi chú xử lý cảnh báo.
   - Mọi thay đổi cấu hình ngưỡng, xác nhận, xử lý sự cố phải ghi lại nhật ký kiểm toán `audit_log` (người thực hiện, thời điểm UTC, giá trị cũ/mới) trong cùng database transaction.
   - Bảng `audit_log` là append-only (chặn toàn bộ quyền `UPDATE` và `DELETE` bằng database role và trigger).

5. **Giao diện Giám sát (Dashboard)**:
   - Giao diện web Responsive (hỗ trợ Desktop và Mobile), ngôn ngữ Tiếng Việt.
   - Hiển thị trực quan trạng thái kho: Bình thường, Cảnh báo, Mất tín hiệu.
   - Biểu đồ nhiệt độ/độ ẩm thời gian thực.
   - Bảng theo dõi và tiếp nhận cảnh báo thời gian thực, cho phép xác nhận và ghi chú xử lý.
   - Quản lý cấu hình ngưỡng, xem lịch hiệu chuẩn và xem nhật ký kiểm toán.

6. **Báo cáo và Tổng hợp (Reporting)**:
   - Sử dụng Continuous Aggregates (TimescaleDB) tổng hợp số liệu theo ngày và tháng: min, max, avg, số mẫu, tỷ lệ mẫu thiếu, tổng thời gian vượt ngưỡng.
   - Tự động cập nhật lại tổng hợp khi nhận dữ liệu gửi bù muộn.
   - Xuất báo cáo định kỳ dạng PDF và CSV thông qua hàng đợi tác vụ nền riêng biệt.
   - Cách ly tài nguyên (CPU, DB connection pool) để tác vụ xuất báo cáo nặng không làm ảnh hưởng đến luồng cảnh báo thời gian thực (QS1).

---

## 4. Yêu cầu phi chức năng (NFR)
- **NFR-01 (Hiệu năng)**: Thời gian từ khi máy chủ nhận mẫu vượt ngưỡng (`received_at`) đến khi gửi thông báo tới các kênh: $\le 10$ giây (95% $\le 5$ giây).
- **NFR-02 (Độ tin cậy)**: Không mất mẫu đã ghi vào bộ đệm gateway; gửi trùng không tạo bản ghi trùng (Zero data loss, Idempotency).
- **NFR-03 (Độ sẵn sàng)**: Đạt 99,9% cho luồng thu thập và cảnh báo.
- **NFR-04 (Khả năng mở rộng)**: Mở rộng từ 100 đến 1.000 cảm biến mà không cần sửa mã nguồn, chỉ cần cấu hình scale bản sao dịch vụ.
- **NFR-05 (Kiểm toán)**: Mọi thao tác đổi ngưỡng, xác nhận, giải quyết sự cố đều có nhật ký chỉ thêm (append-only), lưu trữ vĩnh viễn.
- **NFR-06 (Thời gian lưu trữ)**: Dữ liệu số đo gốc lưu trữ tối thiểu 2 năm với chính sách nén (compression policy) sau 7 ngày.
- **NFR-07 (Cách ly báo cáo)**: Tiến trình xuất báo cáo lớn không làm suy giảm thời gian đáp ứng cảnh báo $\le 10$ giây.
