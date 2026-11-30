const assert = require('assert');
const { AlertRuleEngine } = require('../apps/alert/dist/rule-engine');
const { AlertService } = require('../apps/alert/dist/alert.service');
const { NotifyService } = require('../apps/notify/dist/notify.service');
const { AlertType, AlertSeverity, AlertStatus } = require('../packages/shared/dist/constants');

// Mock CSDL nhẹ
class MockDbPool {
  constructor() {
    this.alerts = new Map();
    this.notifications = [];
  }

  async query(text, params) {
    if (text.includes('INSERT INTO alerts')) {
      const [id, sensor_id, alert_type, severity, status, trigger_value, threshold_value, raised_at] = params;
      this.alerts.set(id, { id, sensor_id, alert_type, severity, status, trigger_value, threshold_value, raised_at });
      return { rowCount: 1, rows: [{ id }] };
    }
    if (text.includes('UPDATE alerts')) {
      const [resolved_at, id] = params;
      const existing = this.alerts.get(id);
      if (existing) {
        existing.status = 'RESOLVED';
        existing.resolved_at = resolved_at;
      }
      return { rowCount: 1 };
    }
    if (text.includes('INSERT INTO notifications')) {
      this.notifications.push(params);
      return { rowCount: 1 };
    }
    return { rowCount: 0, rows: [] };
  }
}

async function runPhase3Tests() {
  console.log('=== BẮT ĐẦU KIỂM THỬ GIAI ĐOẠN 3: CẢNH BÁO BẤT ĐỒNG BỘ VÀ THÔNG BÁO ĐA KÊNH ===');

  // --------------------------------------------------------------------------
  // BÀI TEST 1: Kiểm thử Đơn vị Quy tắc Cảnh báo (Rule Engine, Grace Period, Hysteresis)
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 1: Quy tắc Cảnh báo, Grace Period & Độ trễ trễ (Hysteresis) ---');
  const engine = new AlertRuleEngine();

  const standardThreshold = {
    id: 't-01',
    sensorId: 'sensor-test-01',
    version: 1,
    tempMin: -25.0,
    tempMax: -18.0,
    humidityMin: 40.0,
    humidityMax: 80.0,
    gracePeriodSeconds: 60, // Phải vi phạm liên tục 60 giây mới báo động
    hysteresis: 1.0,         // Hysteresis 1.0 độ C
    isActive: true,
    effectiveFrom: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  const t0 = Date.now();

  // Mẫu 1: Vừa vượt ngưỡng (-17.0 > -18.0) tại giây thứ 0
  const r1 = engine.evaluateReading({
    sensorId: 'sensor-test-01',
    measuredAt: new Date(t0).toISOString(),
    receivedAt: new Date(t0 + 50).toISOString(),
    temperature: -17.0,
    humidity: 50.0,
    isBackfill: false,
  }, standardThreshold);
  assert.strictEqual(r1.hasViolation, false, 'Do có grace period 60s, giây thứ 0 chưa được phát cảnh báo');

  // Mẫu 2: Vẫn vượt ngưỡng tại giây thứ 30
  const r2 = engine.evaluateReading({
    sensorId: 'sensor-test-01',
    measuredAt: new Date(t0 + 30000).toISOString(),
    receivedAt: new Date(t0 + 30050).toISOString(),
    temperature: -17.0,
    humidity: 50.0,
    isBackfill: false,
  }, standardThreshold);
  assert.strictEqual(r2.hasViolation, false, 'Tại giây thứ 30 (< 60s) vẫn chưa được phát cảnh báo');

  // Mẫu 3: Vẫn vi phạm tại giây thứ 65 (đã vượt 60s grace period)
  const r3 = engine.evaluateReading({
    sensorId: 'sensor-test-01',
    measuredAt: new Date(t0 + 65000).toISOString(),
    receivedAt: new Date(t0 + 65050).toISOString(),
    temperature: -17.0,
    humidity: 50.0,
    isBackfill: false,
  }, standardThreshold);
  assert.strictEqual(r3.hasViolation, true, 'Sau 65 giây vi phạm liên tục, cảnh báo phải được kích hoạt');
  assert.strictEqual(r3.alertType, AlertType.TEMP_HIGH);

  // Mẫu 4: Kiểm tra Hysteresis khi nhiệt độ hạ xuống
  // Ngưỡng max = -18.0, Hysteresis = 1.0 -> Phải hạ xuống <= -19.0 mới được phục hồi (resolve)
  assert.strictEqual(engine.shouldResolveAlert(-18.5, AlertType.TEMP_HIGH, standardThreshold), false,
    'Nhiệt độ -18.5 chưa đạt mức an toàn -19.0 (tempMax - hysteresis), không được phục hồi');
  assert.strictEqual(engine.shouldResolveAlert(-19.2, AlertType.TEMP_HIGH, standardThreshold), true,
    'Nhiệt độ -19.2 đã an toàn dưới mức -19.0, cho phép phục hồi cảnh báo');

  console.log('✓ TEST 1 ĐẠT: Grace Period và Hysteresis hoạt động chính xác theo quy chuẩn.');

  // --------------------------------------------------------------------------
  // BÀI TEST 2: KỊCH BẢN NGHIỆM THU ĐỀ BÀI: 50 CẢM BIẾN VƯỢT NGƯỠNG ĐỒNG THỜI
  // Đo độ trễ từ received_at đến lúc gửi <= 10 giây, kể cả khi TẮT KÊNH TELEGRAM
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 2: 50 Cảm biến Vượt ngưỡng Đồng thời & Cô lập Lỗi Kênh Telegram (QS1) ---');
  const mockDb = new MockDbPool();

  const alertService = new AlertService({
    rabbitMqUrl: '',
    dbPool: mockDb,
    escalationMinutes: 15,
  });

  const notifyService = new NotifyService({
    rabbitMqUrl: '',
    dbPool: mockDb,
    telegramMock: true,
    telegramShouldFail: true, // MÔ PHỎNG SỰ CỐ KÊNH TELEGRAM BỊ TẮT/LỖI MẠNG
    wsPort: 0, // Không cần mở socket port vật lý trong unit test
  });

  // Khởi tạo 50 cảm biến trong cache của AlertService
  const SENSOR_COUNT = 50;
  for (let i = 1; i <= SENSOR_COUNT; i++) {
    const sId = `sensor-load-${String(i).padStart(3, '0')}`;
    alertService.thresholdCache.set(sId, {
      id: `th-${i}`,
      sensorId: sId,
      version: 1,
      tempMin: -25.0,
      tempMax: -18.0,
      humidityMin: 40.0,
      humidityMax: 80.0,
      gracePeriodSeconds: 0, // Kích hoạt tức thời để đo hiệu năng tải đỉnh
      hysteresis: 0.5,
      isActive: true,
      effectiveFrom: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
  }

  console.log(`Đang kích hoạt sự cố đồng thời trên ${SENSOR_COUNT} cảm biến...`);
  const breachTimeMs = Date.now();
  const alertPromises = [];

  for (let i = 1; i <= SENSOR_COUNT; i++) {
    const sId = `sensor-load-${String(i).padStart(3, '0')}`;
    const receivedAt = new Date(breachTimeMs).toISOString();

    const p = (async () => {
      // 1. AlertService tiếp nhận và phát hiện vi phạm
      await alertService.processReading({
        sensorId: sId,
        measuredAt: new Date(breachTimeMs - 500).toISOString(),
        receivedAt,
        temperature: -14.5, // Vượt ngưỡng -18.0
        humidity: 60.0,
        isBackfill: false,
      });

      // Lấy thông tin cảnh báo vừa mở
      const openInfo = alertService.openAlertsCache.get(`${sId}:${AlertType.TEMP_HIGH}`);
      assert(openInfo, `Cảm biến ${sId} phải được mở cảnh báo`);

      const alertPayload = {
        alertId: openInfo.alertId,
        sensorId: sId,
        sensorCode: sId,
        alertType: AlertType.TEMP_HIGH,
        severity: AlertSeverity.CRITICAL,
        status: AlertStatus.OPEN,
        triggerValue: -14.5,
        thresholdValue: -18.0,
        measuredAt: new Date(breachTimeMs - 500).toISOString(),
        receivedAt,
        raisedAt: openInfo.raisedAt,
      };

      // 2. Dispatch song song tới các kênh
      // Kênh Email: Phải thành công
      const emailSuccess = await notifyService.handleEmailNotification(alertPayload);
      assert.strictEqual(emailSuccess, true, 'Kênh Email phải thành công');

      // Kênh Web Realtime: Phải thành công
      const webSuccess = await notifyService.handleWebNotification(alertPayload);
      assert.strictEqual(webSuccess, true, 'Kênh Web Realtime phải thành công');

      // Kênh Telegram: Bị lỗi mô phỏng -> Không được làm ảnh hưởng đến Email và Web
      let telegramThrew = false;
      try {
        await notifyService.handleTelegramNotification(alertPayload);
      } catch (err) {
        telegramThrew = true;
      }
      assert.strictEqual(telegramThrew, true, 'Kênh Telegram bị lỗi phải ném ngoại lệ để vào cơ chế Retry/DLQ');
    })();

    alertPromises.push(p);
  }

  // Chờ tất cả 50 cảm biến hoàn tất xử lý
  await Promise.all(alertPromises);

  // --------------------------------------------------------------------------
  // PHÂN TÍCH VÀ ĐỐI CHIẾU TIÊU CHÍ NGHIỆM THU ĐO ĐỘ TRỄ (QS1 <= 10s)
  // --------------------------------------------------------------------------
  console.log('\n--- KẾT QUẢ ĐO LƯỜNG ĐỘ TRỄ (LATENCY METRICS) ---');
  const logs = notifyService.latencyLogs.filter(l => l.status === 'SENT');
  assert.strictEqual(logs.length, SENSOR_COUNT * 2, `Phải có ${SENSOR_COUNT * 2} thông báo thành công (Email + Web)`);

  const latencies = logs.map(l => l.latencyMs).sort((a, b) => a - b);
  const minLatency = latencies[0];
  const maxLatency = latencies[latencies.length - 1];
  const avgLatency = latencies.reduce((sum, v) => sum + v, 0) / latencies.length;
  const p95Index = Math.floor(latencies.length * 0.95);
  const p95Latency = latencies[p95Index];

  console.log(`- Tổng số cảm biến kích hoạt: ${SENSOR_COUNT}`);
  console.log(`- Số thông báo Email thành công: ${notifyService.stats.emailSent}/${SENSOR_COUNT}`);
  console.log(`- Số thông báo Web thành công: ${notifyService.stats.webBroadcasted}/${SENSOR_COUNT}`);
  console.log(`- Số thông báo Telegram bị cách ly lỗi: ${notifyService.stats.telegramFailed}/${SENSOR_COUNT}`);
  console.log(`- Độ trễ tối thiểu (Min Latency): ${minLatency} ms`);
  console.log(`- Độ trễ trung bình (Avg Latency): ${avgLatency.toFixed(2)} ms`);
  console.log(`- Độ trễ phân vị 95 (P95 Latency): ${p95Latency} ms`);
  console.log(`- Độ trễ tối đa (Max Latency): ${maxLatency} ms`);

  // Tiêu chí nghiệm thu 1: 100% bản tin có độ trễ từ received_at đến lúc gửi <= 10 giây (10.000 ms)
  assert(maxLatency <= 10000, `Độ trễ tối đa (${maxLatency}ms) phải <= 10.000ms`);

  // Tiêu chí nghiệm thu 2: 95% bản tin <= 5 giây (5.000 ms)
  assert(p95Latency <= 5000, `Độ trễ p95 (${p95Latency}ms) phải <= 5.000ms`);

  // Tiêu chí nghiệm thu 3: Kênh Telegram lỗi không chặn kênh Email và Web
  assert.strictEqual(notifyService.stats.emailSent, 50, 'Kênh Email nhận đủ 50 cảnh báo dù Telegram bị lỗi');
  assert.strictEqual(notifyService.stats.webBroadcasted, 50, 'Kênh Web nhận đủ 50 cảnh báo dù Telegram bị lỗi');

  // --------------------------------------------------------------------------
  // BÀI TEST 3: Kiểm tra Nguyên tắc Chống Spam (Single Open Alert) & Gửi bù muộn
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 3: Chống Spam Cảnh báo & Dữ liệu Gửi bù Muộn ---');
  const alertCountBefore = alertService.stats.raisedAlerts;
  
  // Gửi tiếp 1 mẫu vượt ngưỡng cho sensor-load-001 (đã có cảnh báo OPEN)
  await alertService.processReading({
    sensorId: 'sensor-load-001',
    measuredAt: new Date().toISOString(),
    receivedAt: new Date().toISOString(),
    temperature: -13.0,
    humidity: 60.0,
    isBackfill: false,
  });
  assert.strictEqual(alertService.stats.raisedAlerts, alertCountBefore,
    'Sự cố đang mở không được sinh thêm cảnh báo thứ 2 (chống spam flapping)');

  // Gửi mẫu dữ liệu gửi bù muộn (isBackfill = true)
  const backfillSensorId = 'sensor-load-050';
  await alertService.resolveAlert(backfillSensorId, AlertType.TEMP_HIGH, 'alt-50');
  const alertCountAfterResolve = alertService.stats.raisedAlerts;

  await alertService.processReading({
    sensorId: backfillSensorId,
    measuredAt: new Date(Date.now() - 3600000).toISOString(), // 1 giờ trước
    receivedAt: new Date().toISOString(),
    temperature: -10.0, // Vượt ngưỡng trong quá khứ
    humidity: 60.0,
    isBackfill: true, // Gửi bù
  });

  assert.strictEqual(alertService.stats.raisedAlerts, alertCountAfterResolve,
    'Dữ liệu gửi bù muộn không được mở lại cảnh báo trực tiếp làm sai lệch trạng thái hiện tại');

  console.log('✓ TEST 3 ĐẠT: Chống spam và xử lý an toàn dữ liệu gửi bù muộn.');

  console.log('\n=== TẤT CẢ KIỂM THỬ GIAI ĐOẠN 3 HOÀN TẤT: ĐẠT 100% TIÊU CHÍ NGHIỆM THU ===');
}

if (require.main === module) {
  runPhase3Tests().catch((err) => {
    console.error('TEST GIAI ĐOẠN 3 THẤT BẠI:', err);
    process.exit(1);
  });
}

module.exports = { runPhase3Tests };
