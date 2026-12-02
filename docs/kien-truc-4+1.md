# Tài liệu Thiết kế Kiến trúc 4+1 (Architecture 4+1 View Model)

Tài liệu này mô tả toàn diện hệ thống giám sát kho lạnh theo mô hình 4+1 góc nhìn của Philippe Kruchten, phản ánh đầy đủ khía cạnh logic, tiến trình xử lý, cấu trúc mã nguồn phát triển, mô hình triển khai vật lý và các kịch bản ca sử dụng cốt lõi (+1).

---

## 1. Góc nhìn Logic (Logical View)

Góc nhìn logic mô tả các thực thể nghiệp vụ, mối quan hệ cấu trúc dữ liệu và mô hình lớp đối tượng.

### 1.1 Sơ đồ Thực thể Liên kết (Entity Relationship Diagram - ERD)

```mermaid
erDiagram
    GATEWAYS ||--o{ SENSORS : "kết nối"
    SENSORS ||--o{ READINGS : "thu thập"
    SENSORS ||--o{ THRESHOLDS : "áp dụng"
    SENSORS ||--o{ ALERTS : "kích hoạt"
    ALERTS ||--o{ ALERT_ACTIONS : "lịch sử xử lý"
    ALERTS ||--o{ NOTIFICATIONS : "phát sinh"
    USERS ||--o{ ALERT_ACTIONS : "thực hiện"
    USERS ||--o{ AUDIT_LOG : "tác nhân"

    GATEWAYS {
        uuid id PK
        string code UK
        string name
        string location
        string ip_address
        string status
        timestamptz last_heartbeat
        timestamptz created_at
    }

    SENSORS {
        uuid id PK
        uuid gateway_id FK
        string code UK
        string name
        string type "TEMPERATURE, HUMIDITY, COMBO"
        string status "ACTIVE, INACTIVE, LOST_SIGNAL"
        timestamptz calibration_due_date
        timestamptz last_reading_at
        timestamptz created_at
    }

    READINGS {
        uuid sensor_id PK, FK
        timestamptz measured_at PK
        float temperature
        float humidity
        timestamptz received_at
        boolean is_backfill
    }

    THRESHOLDS {
        uuid id PK
        uuid sensor_id FK
        integer version
        float temp_min
        float temp_max
        float humidity_min
        float humidity_max
        integer grace_period_seconds
        float hysteresis
        boolean is_active
        timestamptz effective_from
        uuid created_by FK
    }

    ALERTS {
        uuid id PK
        uuid sensor_id FK
        string alert_type "TEMP_HIGH, TEMP_LOW, HUMIDITY_HIGH, HUMIDITY_LOW, SIGNAL_LOST"
        string severity "WARNING, CRITICAL"
        string status "OPEN, ACKNOWLEDGED, RESOLVED"
        float trigger_value
        float threshold_value
        timestamptz raised_at
        timestamptz acknowledged_at
        uuid acknowledged_by FK
        timestamptz resolved_at
        uuid resolved_by FK
        boolean is_escalated
        timestamptz escalated_at
    }

    ALERT_ACTIONS {
        uuid id PK
        uuid alert_id FK
        uuid user_id FK
        string action "ACKNOWLEDGE, RESOLVE, ESCALATE, ADD_NOTE"
        string note
        timestamptz created_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid alert_id FK
        string channel "EMAIL, TELEGRAM, WEB"
        string recipient
        string status "PENDING, SENT, FAILED"
        integer retry_count
        timestamptz dispatched_at
        timestamptz sent_at
        string error_message
    }

    USERS {
        uuid id PK
        string email UK
        string password_hash
        string full_name
        string role "ADMIN, MANAGER, TECHNICIAN"
        string telegram_chat_id
        boolean is_active
        timestamptz created_at
    }

    AUDIT_LOG {
        bigserial id PK
        uuid user_id FK
        string action "UPDATE_THRESHOLD, ACKNOWLEDGE_ALERT, RESOLVE_ALERT, SENSOR_CONFIG"
        string entity_name
        string entity_id
        jsonb old_values
        jsonb new_values
        string ip_address
        timestamptz created_at
    }
```

---

## 2. Góc nhìn Tiến trình (Process View)

Góc nhìn tiến trình biểu diễn luồng tương tác giữa các thành phần runtime: thu thập dữ liệu thời gian thực, phát hiện cảnh báo, thông báo song song và cơ chế gửi bù ngoại tuyến.

### 2.1 Luồng Thu thập Dữ liệu & Đánh giá Cảnh báo Thời gian Thực

```mermaid
sequenceDiagram
    autonumber
    participant Sensor as Cảm biến & Gateway
    participant MQTT as Mosquitto Broker (QoS 1)
    participant Ingest as apps/ingest
    participant DB as TimescaleDB
    participant RMQ as RabbitMQ (Topic Exchange)
    participant Alert as apps/alert
    participant Notify as apps/notify
    participant Channels as Email / Telegram / Web

    Sensor->>MQTT: PUBLISH sensors/{id}/data (measured_at, temp, hum)
    MQTT->>Ingest: Giao mẫu đo (QoS 1)
    Note over Ingest: Ghi nhận received_at (UTC)<br/>Validate payload & Thiết bị
    Ingest->>DB: INSERT INTO readings (Idempotent: ON CONFLICT DO NOTHING)
    Ingest->>RMQ: PUBLISH sự kiện reading.received
    Ingest-->>MQTT: PUBACK (Chỉ sau khi ghi CSDL & Publish sự kiện)
    MQTT-->>Sensor: Giao nhận tin cậy hoàn tất

    RMQ->>Alert: Tiêu thụ reading.received
    Note over Alert: Đánh giá ngưỡng, trễ (grace period),<br/>hysteresis & tình trạng đang mở
    alt Vượt ngưỡng và chưa có cảnh báo OPEN cho đợt này
        Alert->>DB: INSERT INTO alerts (status='OPEN', raised_at)
        Alert->>RMQ: PUBLISH sự kiện alert.raised
    end

    par Gửi Email
        RMQ->>Notify: alert.raised -> Queue: notify.email
        Notify->>Channels: Gửi SMTP / MailHog
    and Gửi Telegram
        RMQ->>Notify: alert.raised -> Queue: notify.telegram
        Notify->>Channels: Gửi Telegram Bot API
    and Phát Realtime Web
        RMQ->>Notify: alert.raised -> Queue: notify.web
        Notify->>Channels: Broadcast WebSocket tới Dashboard
    end
```

### 2.2 Luồng Xử lý Mất kết nối Mạng & Gửi bù Dữ liệu (Offline Buffer & Backfill)

```mermaid
sequenceDiagram
    autonumber
    participant Sensor as Cảm biến
    participant GW as Gateway (apps/simulator)
    participant SQLite as Bộ đệm SQLite cục bộ
    participant MQTT as Mosquitto Broker
    participant Ingest as apps/ingest
    participant DB as TimescaleDB

    Note over GW: Mạng bị ngắt (MQTT Disconnected)
    loop Đo định kỳ mỗi 30-60 giây
        Sensor->>GW: Mẫu đo mới
        GW->>SQLite: Ghi bền vững vào SQLite (status='BUFFERED')
        Note over GW: Còi/Đèn cảnh báo tại chỗ nếu nguy cấp
    end

    Note over GW: Mạng phục hồi kết nối tới Mosquitto
    GW->>SQLite: Đọc các mẫu mới nhất trước (LIFO/Batch)
    loop Gửi bù theo lô (Batch Backfill)
        GW->>MQTT: PUBLISH sensors/{id}/data (is_backfill=true)
        MQTT->>Ingest: Nhận bản tin gửi bù
        Ingest->>DB: INSERT INTO readings (ON CONFLICT DO NOTHING)
        Ingest-->>MQTT: PUBACK
        MQTT-->>GW: PUBACK
        GW->>SQLite: Cập nhật status='ACKED' hoặc xóa khỏi hàng đợi đệm
    end
```

---

## 3. Góc nhìn Phát triển (Development View)

Góc nhìn phát triển tổ chức cấu trúc Monorepo, phân chia trách nhiệm giữa các gói thư viện dùng chung và các dịch vụ chuyên biệt.

### 3.1 Cấu trúc Thư mục Monorepo

```
coldchain/
├── AGENTS.md                          # Quy tắc chỉ dẫn phát triển Antigravity
├── docker-compose.yml                 # Môi trường chạy hạ tầng và dịch vụ
├── package.json                       # npm / pnpm workspace root
├── tsconfig.json                      # Cấu hình TypeScript chia sẻ
├── docs/                              # Toàn bộ tài liệu phân tích & thiết kế
│   ├── de-bai.md
│   ├── nfr.md
│   ├── kien-truc-4+1.md
│   ├── api.md
│   ├── events.md
│   ├── adr/
│   │   └── 001-kien-truc.md
│   └── verify/
├── infra/                             # Cấu hình hạ tầng
│   ├── mosquitto/
│   │   └── mosquitto.conf
│   ├── rabbitmq/
│   │   └── rabbitmq.conf
│   └── timescaledb/
│       └── init/
│           ├── 01_schema.sql
│           └── 02_seed.sql
├── packages/                          # Thư viện dùng chung
│   └── shared/
│       ├── src/
│       │   ├── dto/                   # DTO hợp lệ hóa qua class-validator
│       │   ├── events/                # Định nghĩa Payload các sự kiện RabbitMQ
│       │   ├── types/                 # Kiểu dữ liệu Sensor, Alert, Reading, User
│       │   └── constants/             # Topic names, Queue names, Routing keys
│       └── package.json
└── apps/                              # Các ứng dụng và vi dịch vụ
    ├── simulator/                     # Trình mô phỏng 100-1000 cảm biến + SQLite Gateway
    ├── ingest/                        # NestJS MQTT Ingestion, DB Writer, Outbox
    ├── alert/                         # NestJS Alert Rule Engine & Escalation
    ├── notify/                        # NestJS Multi-channel Notifier (Mail/Telegram/WS)
    ├── api/                           # NestJS REST API, JWT Auth, RBAC, Audit Log
    ├── report/                        # NestJS Background Reporting Worker (PDF/CSV)
    └── web/                           # React + Vite + TailwindCSS + Recharts
```

### 3.2 Sơ đồ Thành phần (Component Diagram)

```mermaid
graph TD
    subgraph Packages ["Thư viện dùng chung (packages/)"]
        Shared["packages/shared<br/>(DTOs, Event Interfaces, Constants)"]
    end

    subgraph Apps ["Ứng dụng & Dịch vụ (apps/)"]
        Sim["apps/simulator<br/>(Gateway & Sensor Simulator)"]
        Ingest["apps/ingest<br/>(MQTT Consumer & Ingestion)"]
        Alert["apps/alert<br/>(Rule Engine & Escalation)"]
        Notify["apps/notify<br/>(Multi-channel Dispatcher)"]
        Api["apps/api<br/>(REST API, Auth & Audit)"]
        Report["apps/report<br/>(Continuous Aggregates & PDF)"]
        Web["apps/web<br/>(React Dashboard)"]
    end

    Sim -.-> Shared
    Ingest -.-> Shared
    Alert -.-> Shared
    Notify -.-> Shared
    Api -.-> Shared
    Report -.-> Shared
    Web -.-> Shared
```

---

## 4. Góc nhìn Triển khai Vật lý (Physical / Deployment View)

Mô tả môi trường triển khai thực tế trên Docker Compose, phân chia cổng giao tiếp, mạng nội bộ và volume lưu trữ.

```mermaid
graph TB
    subgraph Host ["Máy chủ Triển khai Docker Host"]
        subgraph NetApp ["Mạng nội bộ Docker (coldchain_network)"]
            Mosquitto["Container: mosquitto<br/>Cổng: 1883 (MQTT), 9001 (WS)"]
            RabbitMQ["Container: rabbitmq<br/>Cổng: 5672 (AMQP), 15672 (UI)"]
            TimescaleDB["Container: timescaledb<br/>Cổng: 5432 (PostgreSQL)"]
            MailHog["Container: mailhog<br/>Cổng: 1025 (SMTP), 8025 (UI)"]

            AppIngest["Container: app-ingest<br/>(Bản sao 1..N)"]
            AppAlert["Container: app-alert"]
            AppNotify["Container: app-notify"]
            AppApi["Container: app-api<br/>Cổng: 3000"]
            AppReport["Container: app-report"]
            AppWeb["Container: app-web<br/>Cổng: 80 / 5173"]
        end

        subgraph Volumes ["Volumes Lưu trữ Bền vững"]
            VolDB[("timescale_data")]
            VolRMQ[("rabbitmq_data")]
            VolMosq[("mosquitto_data")]
        end

        TimescaleDB --- VolDB
        RabbitMQ --- VolRMQ
        Mosquitto --- VolMosq
    end

    GatewayEdge["Gateway tại Kho Lạnh<br/>(SQLite Local Buffer)"] -->|Mạng WAN / MQTT QoS 1: 1883| Mosquitto
    ClientBrowser["Trình duyệt Quản trị / Kỹ thuật viên"] -->|HTTP / WebSocket: 3000, 80| AppWeb
    ClientBrowser -->|REST API & WS: 3000| AppApi
    TelegramServer["Telegram Cloud Bot API"] <--|HTTPS REST| AppNotify
```

---

## 5. Góc nhìn Kịch bản (+1 Scenarios / Use Cases)

Góc nhìn ca sử dụng đóng vai trò làm chuẩn kiểm nghiệm cho toàn bộ kiến trúc 4 góc nhìn trên.

```mermaid
graph LR
    User["Người dùng / Kỹ thuật viên / Quản lý"]
    Gateway["Gateway Cảm biến"]

    subgraph UseCases ["Các Ca Sử Dụng Trọng Yếu (+1)"]
        UC1(("UC-01: Thu thập số đo &<br/>Cảnh báo vượt ngưỡng <= 10s"))
        UC2(("UC-02: Mất mạng Gateway &<br/>Tự động gửi bù"))
        UC3(("UC-03: Tiếp nhận &<br/>Xử lý cảnh báo"))
        UC4(("UC-04: Cập nhật cấu hình ngưỡng &<br/>Ghi kiểm toán"))
        UC5(("UC-05: Xuất báo cáo tổng hợp<br/>(Cô lập hiệu năng)"))
    end

    Gateway --> UC1
    Gateway --> UC2
    User --> UC3
    User --> UC4
    User --> UC5
```

- **Kịch bản 1 (Vượt ngưỡng thời gian thực)**: Cảm biến phát hiện nhiệt độ hoặc độ ẩm vượt ngưỡng cho phép trong kho bảo quản thực phẩm. Trong vòng 5 giây, thông báo đẩy tới màn hình trực tuyến và tin nhắn Telegram khẩn cấp được gửi tới kỹ thuật viên phụ trách.
- **Kịch bản 2 (Mất kết nối và gửi bù)**: Đường truyền mạng tại kho bị đứt 1 giờ. 120.000 bản tin được lưu tại SQLite. Khi mạng có lại, các bản tin mới nhất được gửi ngay lập tức, các bản tin cũ được bù dần mà không làm treo hệ thống hay tạo số liệu trùng lặp.
- **Kịch bản 3 (Kiểm toán bảo mật)**: Quản trị viên thay đổi ngưỡng cảnh báo từ $-20^\circ\text{C}$ sang $-18^\circ\text{C}$. Hệ thống ghi ngay một bản ghi vào `audit_log` với đầy đủ ID người sửa, địa chỉ IP, giá trị cũ và mới. Không ai (kể cả DB admin) có thể sửa hoặc xóa dòng nhật ký này.
- **Kịch bản 4 (Cô lập báo cáo)**: Giám đốc xuất báo cáo chất lượng bảo quản 6 tháng dạng PDF. Dù báo cáo tốn 20 giây xử lý tính toán trên hàng triệu bản ghi, các cảnh báo vượt ngưỡng phát sinh đồng thời vẫn được phát ra trong $\le 10$ giây mà không bị chậm trễ.
