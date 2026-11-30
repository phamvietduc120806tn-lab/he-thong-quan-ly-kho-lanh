# Báo cáo Nghiệm thu Giai đoạn 4: API, Phân quyền và Kiểm toán (API, RBAC & Audit)

- **Ngày thực hiện:** 30/11/2026
- **Trạng thái:** Đạt (PASSED)

---

## 1. Kết quả Triển khai Thành phần

| Thành phần | Đường dẫn | Trạng thái | Ghi chú |
| :--- | :--- | :---: | :--- |
| **Xác thực JWT & Phân quyền RBAC** | [apps/api/src/auth.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/api/src/auth.ts) | **Đạt** | Tạo & xác thực JWT Bearer, băm mật khẩu `bcryptjs`, middleware bảo vệ và bộ lọc vai trò (`ADMIN`, `MANAGER`, `TECHNICIAN`). |
| **Ứng dụng REST API** | [apps/api/src/app.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/api/src/app.ts) | **Đạt** | Đầy đủ endpoint: Đăng nhập, danh sách cảm biến, cảnh báo hạn hiệu chuẩn (30 ngày), truy vấn chuỗi thời gian, đổi ngưỡng phiên bản mới, xác nhận & xử lý cảnh báo, truy vấn nhật ký kiểm toán. |
| **Kiểm toán Trong Cùng Transaction** | [apps/api/src/app.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/api/src/app.ts#L180-L240) | **Đạt** | Mọi thay đổi cấu hình ngưỡng, xác nhận, giải quyết sự cố bắt buộc ghi 1 dòng vào `audit_log` (chứa `userId`, `action`, `old_values`, `new_values`, `ip_address`) trong cùng database transaction. |
| **Phát Sự kiện Cập nhật Ngưỡng** | [apps/api/src/app.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/api/src/app.ts#L245-L270) | **Đạt** | Ngay khi commit đổi ngưỡng, phát sự kiện `threshold.updated` tới RabbitMQ để `apps/alert` nạp cấu hình mới tức thì. |
| **Tài liệu OpenAPI Spec** | [apps/api/src/openapi.ts](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/apps/api/src/openapi.ts) | **Đạt** | Đặc tả OpenAPI 3.0 phục vụ tại `/api/v1/openapi.json` và giao diện tương tác tại `/api/docs`. |
| **Kiểm thử Nghiệm thu Giai đoạn 4** | [tests/phase4-api-rbac-audit.test.js](file:///e:/file%20d%E1%BB%B1%20%C3%A1n/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20kho%20l%E1%BA%A1nh/tests/phase4-api-rbac-audit.test.js) | **Đạt** | Kiểm chứng phân quyền RBAC và kiểm chứng mỗi thao tác tạo chính xác một dòng nhật ký kiểm toán. |

---

## 2. Bằng chứng Thực thi Kiểm thử Nghiệm thu

```bash
$ node tests/phase4-api-rbac-audit.test.js
=== BẮT ĐẦU KIỂM THỬ GIAI ĐOẠN 4: REST API, PHÂN QUYỀN (RBAC) & KIỂM TOÁN ===

--- TEST 1: Kiểm thử Phân quyền Vai trò (RBAC) ---
✓ 1.1 Người dùng chưa đăng nhập bị chặn 401 Unauthorized.
✓ 1.2 Kỹ thuật viên (TECHNICIAN) bị chặn 403 khi cố đổi ngưỡng.
✓ 1.3 Kỹ thuật viên bị chặn 403 khi truy vấn audit_log.
✓ 1.4 Quản lý (MANAGER) đổi ngưỡng thành công 200 OK.

--- TEST 2: Kiểm thử Ràng buộc Ghi Audit Log Trong Cùng Transaction ---
✓ 2.1 Nhật ký đổi ngưỡng ghi đủ: người sửa, thời điểm, giá trị cũ (v1) và mới (v2).
✓ 2.2 Sự kiện threshold.updated phát thành công tới RabbitMQ để Alert Service cập nhật ngay.
✓ 2.3 Xác nhận cảnh báo tạo đúng 1 dòng nhật ký kèm ghi chú xử lý.
✓ 2.4 Giải quyết cảnh báo tạo đúng 1 dòng nhật ký hoàn tất.

--- TEST 3: Kiểm tra Sinh Tài liệu OpenAPI Specification ---
✓ 3.1 Tài liệu OpenAPI 3.0 hợp lệ và đầy đủ các nhóm endpoint.

=== TẤT CẢ KIỂM THỬ GIAI ĐOẠN 4 HOÀN TẤT: ĐẠT 100% TIÊU CHÍ NGHIỆM THU ===
```
