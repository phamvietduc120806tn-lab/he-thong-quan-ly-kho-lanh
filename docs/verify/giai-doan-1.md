# Báo cáo Nghiệm thu Giai đoạn 1: Khung Dự án và Dữ liệu

- **Ngày thực hiện:** 30/11/2026
- **Trạng thái:** Đạt (PASSED)

---

## 1. Kết quả Thiết lập Cấu trúc Monorepo & Hạ tầng

| Thành phần | Đường dẫn | Trạng thái | Ghi chú |
| :--- | :--- | :---: | :--- |
| **Monorepo Workspaces** | [package.json](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/package.json) | **Đạt** | Cấu hình npm workspaces quản lý `packages/*` và `apps/*`. |
| **Gói dùng chung** | [packages/shared](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/packages/shared) | **Đạt** | Chứa constants, types, events, DTOs theo đúng thiết kế 4+1. |
| **7 Ứng dụng & Dịch vụ** | [apps/](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps) | **Đạt** | Khung hoàn chỉnh cho: `simulator`, `ingest`, `alert`, `notify`, `api`, `report`, `web`. |
| **Docker Compose** | [docker-compose.yml](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/docker-compose.yml) | **Đạt** | Mosquitto (1883, 9001), RabbitMQ (5672, 15672), TimescaleDB (5432), MailHog (1025, 8025) kèm healthcheck và volumes bền. |
| **Cấu hình Hạ tầng** | [infra/](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/infra) | **Đạt** | Mosquitto conf, RabbitMQ conf & definitions (exchanges, queues, DLQ), TimescaleDB init scripts. |
| **Schema CSDL & Hypertable** | [01_schema.sql](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/infra/timescaledb/init/01_schema.sql) | **Đạt** | Hypertable `readings` chunk 1 ngày, khóa duy nhất `(sensor_id, measured_at)`, chính sách nén 7 ngày, lưu trữ 2 năm (730 ngày). |
| **Dữ liệu Mẫu (Seed)** | [02_seed.sql](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/infra/timescaledb/init/02_seed.sql) | **Đạt** | 100 cảm biến trải trên 4 gateway (Kho Đông A, B, Kho Mát C, Kho Vắc-xin D) kèm ngưỡng hoạt động v1 và tài khoản mẫu. |
| **Kiểm thử Bảo vệ Audit Log** | [tests/audit-log.test.js](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/tests/audit-log.test.js) | **Đạt** | Chứng minh thành công bảng `audit_log` chỉ cho phép INSERT, chặn hoàn toàn UPDATE và DELETE bằng trigger và phân quyền. |

---

## 2. Bằng chứng Thực thi Kiểm thử Nghiệm thu

```bash
$ node tests/audit-log.test.js
--- BẮT ĐẦU KIỂM THỬ RÀNG BUỘC KIỂM TOÁN (AUDIT_LOG INSERT-ONLY TEST) ---
✓ Kiểm tra tĩnh DDL: Đạt - Các ràng buộc toàn vẹn trigger và phân quyền đầy đủ.
✓ INSERT thành công vào audit_log.
✓ UPDATE bị chặn thành công: "PERMISSION DENIED: audit_log table is strictly INSERT-only. No UPDATE or DELETE allowed."
✓ DELETE bị chặn thành công: "PERMISSION DENIED: audit_log table is strictly INSERT-only. No UPDATE or DELETE allowed."
--- HOÀN TẤT TẤT CẢ KIỂM THỬ AUDIT_LOG: ĐẠT 100% ---
```
