# Tài liệu Đặc tả REST API (REST API Specification)

Tài liệu này quy định toàn bộ giao diện lập trình ứng dụng RESTful của máy chủ `apps/api`. Mọi API tuân thủ chuẩn JSON over HTTP, xác thực thông qua JWT Bearer Token, hỗ trợ phân quyền vai trò (Role-Based Access Control - RBAC).

---

## 1. Chuẩn Chung và Mã Trả Về

- **Header Xác thực:** `Authorization: Bearer <JWT_TOKEN>`
- **Định dạng dữ liệu:** `Content-Type: application/json`
- **Thời gian:** Chuẩn ISO 8601 UTC (Ví dụ: `2026-11-30T08:00:00.000Z`)

### Cấu trúc Phản hồi Chuẩn
```json
// Thành công:
{
  "success": true,
  "data": { ... },
  "message": "Thông báo nếu có"
}

// Thất bại:
{
  "success": false,
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Mô tả chi tiết lỗi",
  "timestamp": "2026-11-30T08:00:00.000Z"
}
```

---

## 2. Nhóm API Xác thực & Tài khoản (`/api/v1/auth`)

### 2.1 Đăng nhập Hệ thống
- **Endpoint:** `POST /api/v1/auth/login`
- **Quyền:** Public
- **Request Body:**
  ```json
  {
    "email": "admin@coldchain.local",
    "password": "Password123!"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "accessToken": "eyJhbGciOi...",
      "expiresIn": 86400,
      "user": {
        "id": "a3b8e9c1-4567-4890-a123-b1c2d3e4f5a6",
        "email": "admin@coldchain.local",
        "fullName": "Quản trị viên Hệ thống",
        "role": "ADMIN"
      }
    }
  }
  ```

### 2.2 Lấy thông tin tài khoản hiện hành
- **Endpoint:** `GET /api/v1/auth/me`
- **Quyền:** Authenticated (`ADMIN`, `MANAGER`, `TECHNICIAN`)

---

## 3. Nhóm API Cảm biến & Thiết bị (`/api/v1/sensors`)

### 3.1 Danh sách Cảm biến (Kèm trạng thái mới nhất)
- **Endpoint:** `GET /api/v1/sensors`
- **Quyền:** Authenticated
- **Query Params:**
  - `gatewayId` (optional): Lọc theo Gateway
  - `status` (optional): `ACTIVE`, `INACTIVE`, `LOST_SIGNAL`
  - `page` (default 1), `limit` (default 50)
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "items": [
        {
          "id": "b1b2b3b4-1111-2222-3333-444455556666",
          "code": "SENSOR-KHO-A1-01",
          "name": "Cảm biến Buồng Đông A1",
          "type": "COMBO",
          "status": "ACTIVE",
          "calibrationDueDate": "2027-05-15T00:00:00.000Z",
          "lastReadingAt": "2026-11-30T08:29:30.000Z",
          "latestTemperature": -21.4,
          "latestHumidity": 65.2,
          "activeThreshold": {
            "tempMin": -25.0,
            "tempMax": -18.0,
            "humidityMin": 50.0,
            "humidityMax": 80.0
          }
        }
      ],
      "total": 100,
      "page": 1,
      "limit": 50
    }
  }
  ```

### 3.2 Lịch sử Chuỗi Thời gian của Cảm biến (Time-Series Readings)
- **Endpoint:** `GET /api/v1/sensors/:id/readings`
- **Quyền:** Authenticated
- **Query Params:**
  - `from` (required): ISO8601 UTC
  - `to` (required): ISO8601 UTC
  - `resolution` (optional): `raw`, `1m`, `5m`, `1h`, `1d`
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": [
      {
        "time": "2026-11-30T08:29:00.000Z",
        "temperature": -21.5,
        "humidity": 65.0,
        "isBackfill": false
      }
    ]
  }
  ```

---

## 4. Nhóm API Cấu hình Ngưỡng (`/api/v1/thresholds`)

### 4.1 Cập nhật Ngưỡng Giám sát Cảm biến
- **Endpoint:** `PUT /api/v1/sensors/:sensorId/threshold`
- **Quyền:** `ADMIN`, `MANAGER`
- **Ghi chú Nghiệp vụ:** Hệ thống tự động tạo phiên bản mới (`version + 1`), cập nhật trạng thái `is_active=true` cho bản ghi mới, phát sự kiện `threshold.updated` tới RabbitMQ để dịch vụ Alert cập nhật tức thời, đồng thời ghi lại một bản ghi vào `audit_log` trong cùng Database Transaction.
- **Request Body:**
  ```json
  {
    "tempMin": -24.0,
    "tempMax": -18.0,
    "humidityMin": 50.0,
    "humidityMax": 75.0,
    "gracePeriodSeconds": 60,
    "hysteresis": 0.5,
    "reason": "Điều chỉnh quy chuẩn bảo quản thực phẩm đông lạnh theo tiêu chuẩn HACCP"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "id": "t1t2t3t4-9999-8888-7777-666655554444",
      "sensorId": "b1b2b3b4-1111-2222-3333-444455556666",
      "version": 3,
      "tempMin": -24.0,
      "tempMax": -18.0,
      "gracePeriodSeconds": 60,
      "hysteresis": 0.5,
      "effectiveFrom": "2026-11-30T08:30:00.000Z"
    },
    "message": "Cập nhật cấu hình ngưỡng thành công và đã ghi nhật ký kiểm toán"
  }
  ```

---

## 5. Nhóm API Quản lý Cảnh báo (`/api/v1/alerts`)

### 5.1 Danh sách Cảnh báo
- **Endpoint:** `GET /api/v1/alerts`
- **Quyền:** Authenticated
- **Query Params:**
  - `status`: `OPEN`, `ACKNOWLEDGED`, `RESOLVED` (comma-separated)
  - `severity`: `WARNING`, `CRITICAL`
  - `from`, `to`: khoảng thời gian phát sinh

### 5.2 Xác nhận Cảnh báo (Acknowledge Alert)
- **Endpoint:** `POST /api/v1/alerts/:id/acknowledge`
- **Quyền:** `ADMIN`, `MANAGER`, `TECHNICIAN`
- **Request Body:**
  ```json
  {
    "note": "Đã tiếp nhận sự cố buồng đông A1, kỹ thuật viên đang đến kiểm tra máy nén."
  }
  ```
- **Ghi chú Nghiệp vụ:** Chuyển trạng thái từ `OPEN` $\rightarrow$ `ACKNOWLEDGED`, ghi nhận `acknowledged_at`, `acknowledged_by`, lưu hành động vào `alert_actions` và ghi `audit_log`.

### 5.3 Giải quyết / Đóng Cảnh báo (Resolve Alert)
- **Endpoint:** `POST /api/v1/alerts/:id/resolve`
- **Quyền:** `ADMIN`, `MANAGER`, `TECHNICIAN`
- **Request Body:**
  ```json
  {
    "note": "Đã đóng kín cửa kho lạnh và nhiệt độ đã hạ về mức -21 độ C an toàn."
  }
  ```

---

## 6. Nhóm API Kiểm toán (`/api/v1/audit-logs`)

### 6.1 Truy vấn Nhật ký Kiểm toán
- **Endpoint:** `GET /api/v1/audit-logs`
- **Quyền:** `ADMIN`, `MANAGER`
- **Query Params:**
  - `action`: `UPDATE_THRESHOLD`, `ACKNOWLEDGE_ALERT`, `RESOLVE_ALERT`
  - `entityName`: Tên bảng bị tác động (e.g. `thresholds`, `alerts`)
  - `userId`: Lọc theo người dùng thực hiện
  - `from`, `to`, `page`, `limit`
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "items": [
        {
          "id": 1054,
          "action": "UPDATE_THRESHOLD",
          "entityName": "thresholds",
          "entityId": "b1b2b3b4-1111-2222-3333-444455556666",
          "user": {
            "id": "a3b8e9c1-4567-4890-a123-b1c2d3e4f5a6",
            "fullName": "Trần Văn Quản Lý"
          },
          "oldValues": { "tempMax": -20.0 },
          "newValues": { "tempMax": -18.0 },
          "ipAddress": "192.168.1.105",
          "createdAt": "2026-11-30T08:30:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 20
    }
  }
  ```

---

## 7. Nhóm API Báo cáo (`/api/v1/reports`)

### 7.1 Lập yêu cầu xuất báo cáo (CSV/PDF)
- **Endpoint:** `POST /api/v1/reports/export`
- **Quyền:** `ADMIN`, `MANAGER`
- **Request Body:**
  ```json
  {
    "type": "MONTHLY_SUMMARY",
    "format": "PDF",
    "month": 11,
    "year": 2026,
    "sensorIds": [] // Trống biểu thị toàn bộ cảm biến
  }
  ```
- **Response (202 Accepted):**
  ```json
  {
    "success": true,
    "data": {
      "jobId": "job-rep-987654",
      "status": "QUEUED",
      "message": "Yêu cầu xuất báo cáo đã được đưa vào hàng đợi xử lý nền."
    }
  }
  ```

### 7.2 Kiểm tra trạng thái và tải báo cáo
- **Endpoint:** `GET /api/v1/reports/jobs/:jobId`
- **Endpoint tải tệp:** `GET /api/v1/reports/download/:fileId`
