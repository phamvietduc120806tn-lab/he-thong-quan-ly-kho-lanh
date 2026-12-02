const assert = require('assert');
const { createApp, generateToken } = require('../apps/api/dist');
const { UserRole } = require('../packages/shared/dist/constants');

// Mock CSDL hỗ trợ Transaction và Audit Log
class MockDbPool {
  constructor() {
    this.thresholds = new Map([
      ['sensor-001', {
        id: 'th-old-01',
        sensor_id: 'sensor-001',
        version: 1,
        temp_min: -25.0,
        temp_max: -18.0,
        humidity_min: 40.0,
        humidity_max: 80.0,
        grace_period_seconds: 30,
        hysteresis: 0.5,
        is_active: true,
      }],
    ]);
    this.alerts = new Map([
      ['alt-test-01', {
        id: 'alt-test-01',
        sensor_id: 'sensor-001',
        status: 'OPEN',
        severity: 'CRITICAL',
        trigger_value: -15.0,
      }],
    ]);
    this.auditLogs = [];
  }

  async connect() {
    const pool = this;
    let inTransaction = false;
    const stagingAudit = [];

    return {
      async query(text, params) {
        if (text === 'BEGIN') {
          inTransaction = true;
          return { rowCount: 1 };
        }
        if (text === 'COMMIT') {
          inTransaction = false;
          // Áp dụng audit log khi commit
          pool.auditLogs.push(...stagingAudit);
          stagingAudit.length = 0;
          return { rowCount: 1 };
        }
        if (text === 'ROLLBACK') {
          inTransaction = false;
          stagingAudit.length = 0;
          return { rowCount: 1 };
        }

        // Đọc ngưỡng
        if (text.includes('SELECT * FROM thresholds WHERE sensor_id = $1 AND is_active = TRUE')) {
          const t = pool.thresholds.get(params[0]);
          return { rows: t ? [t] : [], rowCount: t ? 1 : 0 };
        }

        // Cập nhật vô hiệu hóa ngưỡng cũ
        if (text.includes('UPDATE thresholds SET is_active = FALSE')) {
          return { rowCount: 1 };
        }

        // Thêm ngưỡng mới
        if (text.includes('INSERT INTO thresholds')) {
          const [id, sensorId, version, tempMin, tempMax, humMin, humMax] = params;
          const newThreshold = { id, sensor_id: sensorId, version, temp_min: tempMin, temp_max: tempMax, is_active: true };
          pool.thresholds.set(sensorId, newThreshold);
          return { rows: [newThreshold], rowCount: 1 };
        }

        // Đọc cảnh báo
        if (text.includes('SELECT * FROM alerts WHERE id = $1')) {
          const a = pool.alerts.get(params[0]);
          return { rows: a ? [a] : [], rowCount: a ? 1 : 0 };
        }

        // Cập nhật cảnh báo
        if (text.includes('UPDATE alerts')) {
          const alertId = params[2];
          const alert = pool.alerts.get(alertId);
          if (alert) alert.status = params[0] ? 'ACKNOWLEDGED' : 'RESOLVED';
          return { rowCount: 1 };
        }

        // Ghi alert_actions
        if (text.includes('INSERT INTO alert_actions')) {
          return { rowCount: 1 };
        }

        // GHI NHẬT KÝ KIỂM TOÁN (AUDIT_LOG)
        if (text.includes('INSERT INTO audit_log')) {
          const [userId, entityId, oldValues, newValues, ipAddress] = params;
          let action = 'UPDATE_THRESHOLD';
          let entityName = 'thresholds';
          if (text.includes('ACKNOWLEDGE_ALERT')) {
            action = 'ACKNOWLEDGE_ALERT';
            entityName = 'alerts';
          } else if (text.includes('RESOLVE_ALERT')) {
            action = 'RESOLVE_ALERT';
            entityName = 'alerts';
          }

          const logEntry = {
            id: pool.auditLogs.length + stagingAudit.length + 1,
            user_id: userId,
            action,
            entity_name: entityName,
            entity_id: entityId,
            old_values: typeof oldValues === 'string' && oldValues !== 'null' ? JSON.parse(oldValues) : oldValues,
            new_values: typeof newValues === 'string' && newValues !== 'null' ? JSON.parse(newValues) : newValues,
            ip_address: ipAddress,
            created_at: new Date().toISOString(),
          };
          if (inTransaction) {
            stagingAudit.push(logEntry);
          } else {
            pool.auditLogs.push(logEntry);
          }
          return { rowCount: 1 };
        }

        return { rows: [], rowCount: 0 };
      },
      release() {}
    };
  }

  async query(text, params) {
    if (text.includes('SELECT a.*')) {
      return { rows: this.auditLogs, rowCount: this.auditLogs.length };
    }
    const client = await this.connect();
    return client.query(text, params);
  }
}

// Trình mô phỏng gửi HTTP Request đơn giản cho Express app
function makeRequest(app, method, url, headers = {}, body = null) {
  return new Promise((resolve) => {
    const req = {
      method,
      url,
      headers: { ...headers },
      body,
      ip: '192.168.1.100',
    };

    const res = {
      statusCode: 200,
      _headers: {},
      _body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this._body = data;
        resolve({ status: this.statusCode, body: this._body });
      },
      send(data) {
        this._body = data;
        resolve({ status: this.statusCode, body: this._body });
      },
      setHeader(k, v) {
        this._headers[k] = v;
      },
    };

    app.handle(req, res);
  });
}

async function runPhase4Tests() {
  console.log('=== BẮT ĐẦU KIỂM THỬ GIAI ĐOẠN 4: REST API, PHÂN QUYỀN (RBAC) & KIỂM TOÁN ===');

  const mockDb = new MockDbPool();
  const publishedEvents = [];
  const mockAmqpChannel = {
    publish(exchange, routingKey, content) {
      publishedEvents.push({ exchange, routingKey, data: JSON.parse(content.toString()) });
    },
  };

  const app = createApp({ dbPool: mockDb, amqpChannel: mockAmqpChannel });

  // Tạo Token JWT cho 3 vai trò
  const adminToken = generateToken({ id: 'u-admin-1', email: 'admin@coldchain.local', fullName: 'Admin User', role: UserRole.ADMIN });
  const managerToken = generateToken({ id: 'u-manager-1', email: 'manager@coldchain.local', fullName: 'Manager User', role: UserRole.MANAGER });
  const techToken = generateToken({ id: 'u-tech-1', email: 'tech@coldchain.local', fullName: 'Tech User', role: UserRole.TECHNICIAN });

  // --------------------------------------------------------------------------
  // BÀI TEST 1: Kiểm thử Phân quyền (RBAC)
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 1: Kiểm thử Phân quyền Vai trò (RBAC) ---');

  // 1.1 Yêu cầu không có token -> 401 Unauthorized
  const anonRes = await makeRequest(app, 'PUT', '/api/v1/sensors/sensor-001/threshold', {}, {
    tempMin: -24.0, tempMax: -18.0, humidityMin: 40.0, humidityMax: 80.0
  });
  assert.strictEqual(anonRes.status, 401, 'Truy cập không token phải nhận HTTP 401');
  console.log('✓ 1.1 Người dùng chưa đăng nhập bị chặn 401 Unauthorized.');

  // 1.2 Kỹ thuật viên (TECHNICIAN) thử đổi ngưỡng -> 403 Forbidden
  const techForbiddenRes = await makeRequest(
    app,
    'PUT',
    '/api/v1/sensors/sensor-001/threshold',
    { authorization: `Bearer ${techToken}` },
    { tempMin: -24.0, tempMax: -18.0, humidityMin: 40.0, humidityMax: 80.0 }
  );
  assert.strictEqual(techForbiddenRes.status, 403, 'Kỹ thuật viên đổi ngưỡng phải bị từ chối 403 Forbidden');
  console.log('✓ 1.2 Kỹ thuật viên (TECHNICIAN) bị chặn 403 khi cố đổi ngưỡng.');

  // 1.3 Kỹ thuật viên thử truy vấn nhật ký kiểm toán -> 403 Forbidden
  const techAuditRes = await makeRequest(
    app,
    'GET',
    '/api/v1/audit-logs',
    { authorization: `Bearer ${techToken}` }
  );
  assert.strictEqual(techAuditRes.status, 403, 'Kỹ thuật viên không có quyền xem audit log (403)');
  console.log('✓ 1.3 Kỹ thuật viên bị chặn 403 khi truy vấn audit_log.');

  // 1.4 Quản lý (MANAGER) được phép đổi ngưỡng -> 200 OK
  const managerUpdateRes = await makeRequest(
    app,
    'PUT',
    '/api/v1/sensors/sensor-001/threshold',
    { authorization: `Bearer ${managerToken}` },
    { tempMin: -23.5, tempMax: -17.5, humidityMin: 45.0, humidityMax: 75.0, reason: 'Nâng chuẩn kho thực phẩm đông lạnh' }
  );
  if (managerUpdateRes.status !== 200) {
    console.error('Manager update failed with body:', managerUpdateRes.body);
  }
  assert.strictEqual(managerUpdateRes.status, 200, 'Quản lý được phép đổi ngưỡng');
  console.log('✓ 1.4 Quản lý (MANAGER) đổi ngưỡng thành công 200 OK.');

  // --------------------------------------------------------------------------
  // BÀI TEST 2: Kiểm thử Nhật ký Kiểm toán Trong Cùng Transaction
  // "test mỗi thao tác tạo đúng một dòng nhật ký"
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 2: Kiểm thử Ràng buộc Ghi Audit Log Trong Cùng Transaction ---');

  // Thao tác 1 (Đổi ngưỡng) phải tạo đúng 1 dòng nhật ký audit_log
  assert.strictEqual(mockDb.auditLogs.length, 1, 'Thao tác đổi ngưỡng phải tạo chính xác 1 dòng audit_log');
  const log1 = mockDb.auditLogs[0];
  assert.strictEqual(log1.action, 'UPDATE_THRESHOLD');
  assert.strictEqual(log1.entity_name, 'thresholds');
  assert.strictEqual(log1.entity_id, 'sensor-001');
  assert.strictEqual(log1.user_id, 'u-manager-1');
  assert.strictEqual(log1.old_values.version, 1);
  assert.strictEqual(log1.new_values.version, 2);
  assert.strictEqual(log1.new_values.tempMin, -23.5);
  console.log('✓ 2.1 Nhật ký đổi ngưỡng ghi đủ: người sửa, thời điểm, giá trị cũ (v1) và mới (v2).');

  // Kiểm tra sự kiện threshold.updated phát sang RabbitMQ
  assert.strictEqual(publishedEvents.length, 1, 'Phải phát sự kiện threshold.updated sang RabbitMQ');
  assert.strictEqual(publishedEvents[0].routingKey, 'threshold.updated');
  assert.strictEqual(publishedEvents[0].data.data.version, 2);
  console.log('✓ 2.2 Sự kiện threshold.updated phát thành công tới RabbitMQ để Alert Service cập nhật ngay.');

  // Thao tác 2: Kỹ thuật viên Xác nhận cảnh báo (Acknowledge)
  const ackRes = await makeRequest(
    app,
    'POST',
    '/api/v1/alerts/alt-test-01/acknowledge',
    { authorization: `Bearer ${techToken}` },
    { note: 'Đã nhận tin báo, đang kiểm tra dàn lạnh buồng A' }
  );
  assert.strictEqual(ackRes.status, 200);
  assert.strictEqual(mockDb.auditLogs.length, 2, 'Xác nhận cảnh báo phải tạo chính xác dòng audit_log thứ 2');
  const log2 = mockDb.auditLogs[1];
  assert.strictEqual(log2.action, 'ACKNOWLEDGE_ALERT');
  assert.strictEqual(log2.user_id, 'u-tech-1');
  assert.strictEqual(log2.new_values.status, 'ACKNOWLEDGED');
  assert.strictEqual(log2.new_values.note, 'Đã nhận tin báo, đang kiểm tra dàn lạnh buồng A');
  console.log('✓ 2.3 Xác nhận cảnh báo tạo đúng 1 dòng nhật ký kèm ghi chú xử lý.');

  // Thao tác 3: Kỹ thuật viên Giải quyết đóng cảnh báo (Resolve)
  const resolveRes = await makeRequest(
    app,
    'POST',
    '/api/v1/alerts/alt-test-01/resolve',
    { authorization: `Bearer ${techToken}` },
    { note: 'Đã đóng kín cửa kho và nhiệt độ trở lại bình thường' }
  );
  assert.strictEqual(resolveRes.status, 200);
  assert.strictEqual(mockDb.auditLogs.length, 3, 'Giải quyết cảnh báo phải tạo chính xác dòng audit_log thứ 3');
  const log3 = mockDb.auditLogs[2];
  assert.strictEqual(log3.action, 'RESOLVE_ALERT');
  assert.strictEqual(log3.user_id, 'u-tech-1');
  assert.strictEqual(log3.new_values.status, 'RESOLVED');
  console.log('✓ 2.4 Giải quyết cảnh báo tạo đúng 1 dòng nhật ký hoàn tất.');

  // --------------------------------------------------------------------------
  // BÀI TEST 3: Kiểm tra Tài liệu OpenAPI Specification
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 3: Kiểm tra Sinh Tài liệu OpenAPI Specification ---');
  const openApiRes = await makeRequest(app, 'GET', '/api/v1/openapi.json');
  assert.strictEqual(openApiRes.status, 200);
  assert.strictEqual(openApiRes.body.openapi, '3.0.0');
  assert(openApiRes.body.paths['/sensors/{sensorId}/threshold'], 'OpenAPI phải có endpoint đổi ngưỡng');
  assert(openApiRes.body.paths['/audit-logs'], 'OpenAPI phải có endpoint audit-logs');
  console.log('✓ 3.1 Tài liệu OpenAPI 3.0 hợp lệ và đầy đủ các nhóm endpoint.');

  console.log('\n=== TẤT CẢ KIỂM THỬ GIAI ĐOẠN 4 HOÀN TẤT: ĐẠT 100% TIÊU CHÍ NGHIỆM THU ===');
}

if (require.main === module) {
  runPhase4Tests().catch((err) => {
    console.error('TEST GIAI ĐOẠN 4 THẤT BẠI:', err);
    process.exit(1);
  });
}

module.exports = { runPhase4Tests };
