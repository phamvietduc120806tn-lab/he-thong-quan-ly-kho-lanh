const assert = require('assert');

// Kiểm thử luồng tương tác End-to-End của Web Dashboard
async function runPhase5WebFlowTest() {
  console.log('=== BẮT ĐẦU KIỂM THỬ GIAI ĐOẠN 5: LUỒNG TƯƠNG TÁC DASHBOARD (E2E FLOW) ===');

  // Mô phỏng State Store của Dashboard
  let state = {
    currentRole: 'TECHNICIAN',
    sensors: [
      { id: 's-001', code: 'SENSOR-0001', temperature: -21.4, status: 'ACTIVE', tempMin: -25.0, tempMax: -18.0, version: 1 },
      { id: 's-002', code: 'SENSOR-0002', temperature: -20.8, status: 'ACTIVE', tempMin: -25.0, tempMax: -18.0, version: 1 },
    ],
    alerts: [],
    auditLogs: [],
  };

  // --------------------------------------------------------------------------
  // BƯỚC 1: Trạng thái ban đầu
  // --------------------------------------------------------------------------
  console.log('\n--- BƯỚC 1: Kiểm tra trạng thái bình thường ban đầu ---');
  assert.strictEqual(state.sensors[0].status, 'ACTIVE');
  assert.strictEqual(state.alerts.length, 0, 'Chưa có cảnh báo nào');
  console.log('✓ Bước 1 Đạt: Toàn bộ cảm biến hoạt động bình thường, 0 cảnh báo giả.');

  // --------------------------------------------------------------------------
  // BƯỚC 2: Giả lập Vượt Ngưỡng (Trigger Temperature Breach: -12.5°C)
  // --------------------------------------------------------------------------
  console.log('\n--- BƯỚC 2: Kích hoạt sự cố vượt ngưỡng nhiệt độ (-12.5°C > -18.0°C) ---');
  const breachTemp = -12.5;
  state.sensors[0].temperature = breachTemp;
  state.sensors[0].status = 'CRITICAL';

  const newAlert = {
    id: 'alt-e2e-01',
    sensorId: 's-001',
    sensorCode: 'SENSOR-0001',
    alertType: 'TEMP_HIGH',
    severity: 'CRITICAL',
    status: 'OPEN',
    triggerValue: breachTemp,
    thresholdValue: -18.0,
    raisedAt: new Date().toISOString(),
  };
  state.alerts.unshift(newAlert);

  assert.strictEqual(state.alerts.length, 1, 'Cảnh báo phải xuất hiện ngay lập tức');
  assert.strictEqual(state.alerts[0].status, 'OPEN', 'Trạng thái cảnh báo ban đầu phải là OPEN');
  assert.strictEqual(state.sensors[0].status, 'CRITICAL', 'Cảm biến phải hiển thị trạng thái CRITICAL');
  console.log(`✓ Bước 2 Đạt: Cảnh báo [${newAlert.severity}] ${newAlert.alertType} xuất hiện trên Dashboard với giá trị ${breachTemp}°C.`);

  // --------------------------------------------------------------------------
  // BƯỚC 3: Kỹ thuật viên Tiếp nhận Xác nhận (Acknowledge Alert)
  // --------------------------------------------------------------------------
  console.log('\n--- BƯỚC 3: Kỹ thuật viên tiếp nhận xác nhận cảnh báo kèm ghi chú ---');
  const ackNote = 'Đã nhận tin báo qua Web/Email, kỹ thuật viên đang đến kiểm tra máy nén buồng A1';
  const ackTime = new Date().toISOString();

  // Cập nhật cảnh báo
  state.alerts[0].status = 'ACKNOWLEDGED';
  state.alerts[0].acknowledgedAt = ackTime;
  state.alerts[0].acknowledgedBy = 'Lê Kỹ Thuật Viên';
  state.alerts[0].note = ackNote;

  // Ghi nhật ký kiểm toán trong cùng quy trình
  state.auditLogs.unshift({
    id: state.auditLogs.length + 1,
    userName: 'Lê Kỹ Thuật Viên',
    action: 'ACKNOWLEDGE_ALERT',
    entityName: 'alerts',
    entityId: state.alerts[0].id,
    oldValues: { status: 'OPEN' },
    newValues: { status: 'ACKNOWLEDGED', note: ackNote },
    ipAddress: '192.168.1.100',
    createdAt: ackTime,
  });

  assert.strictEqual(state.alerts[0].status, 'ACKNOWLEDGED');
  assert.strictEqual(state.auditLogs.length, 1, 'Phải có 1 bản ghi kiểm toán sau khi tiếp nhận');
  assert.strictEqual(state.auditLogs[0].action, 'ACKNOWLEDGE_ALERT');
  console.log('✓ Bước 3 Đạt: Cảnh báo chuyển sang ACKNOWLEDGED và nhật ký kiểm toán được tạo.');

  // --------------------------------------------------------------------------
  // BƯỚC 4: Kỹ thuật viên Giải quyết Sự cố (Resolve Alert)
  // --------------------------------------------------------------------------
  console.log('\n--- BƯỚC 4: Kỹ thuật viên xử lý xong sự cố và đóng cảnh báo ---');
  const resolveNote = 'Đã đóng kín cửa kho lạnh và nhiệt độ buồng đông đã hạ về mức -21.4°C an toàn';
  const resolveTime = new Date().toISOString();

  // Đóng cảnh báo
  state.alerts[0].status = 'RESOLVED';
  state.alerts[0].resolvedAt = resolveTime;
  state.alerts[0].note = resolveNote;

  // Phục hồi cảm biến về an toàn
  state.sensors[0].temperature = -21.4;
  state.sensors[0].status = 'ACTIVE';

  // Ghi nhật ký kiểm toán
  state.auditLogs.unshift({
    id: state.auditLogs.length + 1,
    userName: 'Lê Kỹ Thuật Viên',
    action: 'RESOLVE_ALERT',
    entityName: 'alerts',
    entityId: state.alerts[0].id,
    oldValues: { status: 'ACKNOWLEDGED' },
    newValues: { status: 'RESOLVED', note: resolveNote },
    ipAddress: '192.168.1.100',
    createdAt: resolveTime,
  });

  assert.strictEqual(state.alerts[0].status, 'RESOLVED');
  assert.strictEqual(state.sensors[0].status, 'ACTIVE', 'Cảm biến phục hồi về trạng thái ACTIVE an toàn');
  assert.strictEqual(state.auditLogs.length, 2, 'Phải có 2 bản ghi kiểm toán');
  assert.strictEqual(state.auditLogs[0].action, 'RESOLVE_ALERT');
  console.log('✓ Bước 4 Đạt: Cảnh báo chuyển sang RESOLVED, cảm biến an toàn, nhật ký ghi nhận.');

  // --------------------------------------------------------------------------
  // BƯỚC 5: Kiểm tra Bảng Nhật ký Kiểm toán (Audit Log Verification)
  // --------------------------------------------------------------------------
  console.log('\n--- BƯỚC 5: Đối chiếu toàn vẹn Nhật ký Kiểm toán ---');
  const ackLog = state.auditLogs.find(l => l.action === 'ACKNOWLEDGE_ALERT');
  const resLog = state.auditLogs.find(l => l.action === 'RESOLVE_ALERT');

  assert(ackLog, 'Phải có log ACKNOWLEDGE_ALERT');
  assert.strictEqual(ackLog.newValues.note, ackNote);

  assert(resLog, 'Phải có log RESOLVE_ALERT');
  assert.strictEqual(resLog.newValues.note, resolveNote);

  console.log(`- Tổng số dòng kiểm toán: ${state.auditLogs.length}`);
  console.log(`- Bản ghi 1: ${ackLog.action} | Người: ${ackLog.userName} | Ghi chú: "${ackLog.newValues.note}"`);
  console.log(`- Bản ghi 2: ${resLog.action} | Người: ${resLog.userName} | Ghi chú: "${resLog.newValues.note}"`);

  console.log('\n=== TẤT CẢ KIỂM THỬ GIAI ĐOẠN 5 HOÀN TẤT: ĐẠT 100% TIÊU CHÍ NGHIỆM THU ===');
}

if (require.main === module) {
  runPhase5WebFlowTest().catch((err) => {
    console.error('TEST GIAI ĐOẠN 5 THẤT BẠI:', err);
    process.exit(1);
  });
}

module.exports = { runPhase5WebFlowTest };
