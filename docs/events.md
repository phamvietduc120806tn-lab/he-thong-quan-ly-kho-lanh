# Tài liệu Đặc tả Giao thức Thông điệp và Sự kiện (Events & Messaging Specification)

Hệ thống kết hợp hai tầng truyền thông điệp:
1. **Tầng Thiết bị (Device Level - MQTT QoS 1):** Mosquitto Broker kết nối Gateway với `apps/ingest`.
2. **Tầng Dịch vụ (Service Level - AMQP 0-9-1):** RabbitMQ Topic Exchange điều phối sự kiện giữa các dịch vụ backend (`ingest`, `alert`, `notify`, `api`, `report`).

---

## 1. Tầng Thiết bị: Giao thức MQTT (Mosquitto)

### 1.1 Danh mục Chủ đề (Topics)

| Hướng bản tin | Topic Pattern | QoS | Mục đích |
| :--- | :--- | :---: | :--- |
| **Gateway $\rightarrow$ Máy chủ** | `sensors/{sensorId}/data` | 1 | Gửi mẫu đo nhiệt độ và độ ẩm thời gian thực hoặc gửi bù. |
| **Gateway $\rightarrow$ Máy chủ** | `gateways/{gatewayId}/heartbeat` | 1 | Bản tin nhịp tim (Keepalive) của Gateway. |
| **Máy chủ $\rightarrow$ Gateway** | `sensors/{sensorId}/ack` | 1 | Phản hồi xác nhận ứng dụng (Application ACK) sau khi CSDL đã ghi bền. |
| **Máy chủ $\rightarrow$ Gateway** | `sensors/{sensorId}/command` | 1 | Lệnh đồng bộ cấu hình chu kỳ đo hoặc yêu cầu hiệu chuẩn. |

### 1.2 Nhóm Shared Subscription cho Thu thập (Scalability)
Để mở rộng nhiều bản sao của `apps/ingest` mà không bị nhận trùng thông điệp, các worker ingest sử dụng tính năng **Shared Subscription** của MQTT v5 (hỗ trợ bởi Mosquitto):
- Định dạng Subscribe: `$share/ingest_workers/sensors/+/data`
- Cơ chế: Mosquitto tự động phân phối bản tin xoay vòng (Round-Robin) tới các instance `apps/ingest` đang kết nối.

### 1.3 Schema Bản tin MQTT: Dữ liệu Mẫu đo (`sensors/{sensorId}/data`)

```json
{
  "messageId": "msg-8f12b6a0-4321-4d1a-b333-112233445566",
  "gatewayId": "gw-kho-a-01",
  "sensorId": "b1b2b3b4-1111-2222-3333-444455556666",
  "measuredAt": "2026-11-30T08:29:30.125Z",
  "temperature": -21.45,
  "humidity": 65.20,
  "isBackfill": false,
  "batteryLevel": 98.5
}
```

---

## 2. Tầng Dịch vụ: Sự kiện RabbitMQ

### 2.1 Cấu hình RabbitMQ Topology
- **Exchange chính:** `coldchain.events` (Loại: `topic`, Durable: `true`)
- **Dead-Letter Exchange (DLX):** `coldchain.dlx` (Loại: `topic`, Durable: `true`)
- **Quorum Queues:** Áp dụng cho các hàng đợi quan trọng nhằm chống mất mát dữ liệu (`x-queue-type: quorum`).
- **DLQ Policy:** Thiết lập `x-dead-letter-exchange: coldchain.dlx` và `x-message-ttl` khi vượt quá số lần thử lại (Backoff Retries $\ge 3$).

### 2.2 Danh mục Hàng đợi và Khóa Định tuyến (Routing Keys)

| Tên Hàng đợi (Queue) | Binding Routing Key | Consumer | Mục đích |
| :--- | :--- | :--- | :--- |
| `q.alert.reading-received` | `reading.received` | `apps/alert` | Tiếp nhận số đo mới để đánh giá vi phạm ngưỡng. |
| `q.notify.email` | `alert.raised`, `alert.escalated` | `apps/notify` | Xử lý gửi thư cảnh báo qua SMTP / MailHog. |
| `q.notify.telegram` | `alert.raised`, `alert.escalated` | `apps/notify` | Xử lý gửi cảnh báo qua Telegram Bot API. |
| `q.notify.web` | `alert.*`, `threshold.*` | `apps/notify` | Phát sự kiện qua WebSocket tới Dashboard người dùng. |
| `q.alert.threshold-updated` | `threshold.updated` | `apps/alert` | Tải lại cấu hình ngưỡng vào bộ nhớ làm việc ngay lập tức. |
| `q.report.export-jobs` | `report.export.requested` | `apps/report` | Tiến trình xuất báo cáo nền nặng (PDF, CSV). |
| `q.coldchain.dlq` | `dlx.#` | Hệ thống quản trị | Giám sát và tái xử lý các bản tin lỗi vượt quá số lần retry. |

---

## 3. Định nghĩa Chi tiết Schema Sự kiện (Event Payloads)

### 3.1 Sự kiện: `reading.received`
- **Routing Key:** `reading.received`
- **Nguồn phát:** `apps/ingest`
- **Mục đích:** Báo hiệu số đo đã được ghi bền vững vào TimescaleDB.
- **Payload:**
```json
{
  "eventId": "evt-77112233-4455-6677-8899-aabbccddeeff",
  "eventType": "reading.received",
  "timestamp": "2026-11-30T08:29:30.250Z",
  "data": {
    "sensorId": "b1b2b3b4-1111-2222-3333-444455556666",
    "gatewayId": "gw-kho-a-01",
    "measuredAt": "2026-11-30T08:29:30.125Z",
    "receivedAt": "2026-11-30T08:29:30.245Z",
    "temperature": -21.45,
    "humidity": 65.20,
    "isBackfill": false
  }
}
```

### 3.2 Sự kiện: `alert.raised`
- **Routing Key:** `alert.raised`
- **Nguồn phát:** `apps/alert`
- **Mục đích:** Phát hiện cảm biến vi phạm ngưỡng an toàn hoặc mất tín hiệu.
- **Payload:**
```json
{
  "eventId": "evt-88223344-5566-7788-99aa-bbccddeeff00",
  "eventType": "alert.raised",
  "timestamp": "2026-11-30T08:29:31.000Z",
  "data": {
    "alertId": "alt-11112222-3333-4444-5555-666677778888",
    "sensorId": "b1b2b3b4-1111-2222-3333-444455556666",
    "sensorCode": "SENSOR-KHO-A1-01",
    "alertType": "TEMP_HIGH",
    "severity": "CRITICAL",
    "status": "OPEN",
    "triggerValue": -17.2,
    "thresholdValue": -18.0,
    "measuredAt": "2026-11-30T08:29:30.125Z",
    "receivedAt": "2026-11-30T08:29:30.245Z",
    "raisedAt": "2026-11-30T08:29:30.850Z"
  }
}
```

### 3.3 Sự kiện: `alert.escalated`
- **Routing Key:** `alert.escalated`
- **Nguồn phát:** `apps/alert`
- **Mục đích:** Cảnh báo ở trạng thái OPEN quá thời gian quy định ($N$ phút) mà chưa có nhân viên xác nhận.
- **Payload:**
```json
{
  "eventId": "evt-99334455-6677-8899-aabb-ccddeeff0011",
  "eventType": "alert.escalated",
  "timestamp": "2026-11-30T08:44:31.000Z",
  "data": {
    "alertId": "alt-11112222-3333-4444-5555-666677778888",
    "sensorId": "b1b2b3b4-1111-2222-3333-444455556666",
    "escalationLevel": 1,
    "unacknowledgedMinutes": 15,
    "notifiedRole": "MANAGER"
  }
}
```

### 3.4 Sự kiện: `threshold.updated`
- **Routing Key:** `threshold.updated`
- **Nguồn phát:** `apps/api`
- **Mục đích:** Thông báo cấu hình ngưỡng vừa được sửa đổi, yêu cầu `apps/alert` cập nhật bộ nhớ đệm kiểm tra.
- **Payload:**
```json
{
  "eventId": "evt-aa445566-7788-99aa-bbcc-ddeeff001122",
  "eventType": "threshold.updated",
  "timestamp": "2026-11-30T08:35:00.000Z",
  "data": {
    "sensorId": "b1b2b3b4-1111-2222-3333-444455556666",
    "version": 4,
    "tempMin": -25.0,
    "tempMax": -18.0,
    "humidityMin": 50.0,
    "humidityMax": 80.0,
    "gracePeriodSeconds": 60,
    "hysteresis": 0.5,
    "updatedBy": "user-a3b8e9c1"
  }
}
```

---

## 4. Nguyên tắc Idempotency và Quản lý Hàng đợi Chết (DLQ)

1. **Consumer Idempotency:**
   - Mọi bản tin tiêu thụ đều mang mã định danh duy nhất (`messageId` hoặc `eventId`).
   - Consumer lưu cache hoặc kiểm tra trạng thái CSDL trước khi xử lý lại để triệt tiêu bản tin trùng lặp sinh ra do cơ chế Retry mạng.
2. **Xác nhận Bền vững (Ack):**
   - Chỉ phát lệnh `basic.ack` sau khi dữ liệu đã được lưu trữ bền vững (commit transaction vào CSDL).
3. **Cơ chế Retry và Dead-Letter Queue:**
   - Khi xảy ra lỗi tạm thời (ví dụ mạng bên thứ 3 gián đoạn), consumer thực hiện `basic.nack(requeue=false)` sau khi đã retry tối đa 3 lần với cơ chế exponential backoff (1s, 2s, 4s).
   - Bản tin được chuyển thẳng vào `coldchain.dlx` $\rightarrow$ `q.coldchain.dlq` để bảo toàn dữ liệu phục vụ điều tra lỗi.
