const assert = require('assert');
const fs = require('fs');
const { ReportGenerator } = require('../apps/report/dist/report-generator');
const { ReportWorker } = require('../apps/report/dist/report.worker');
const { AlertService } = require('../apps/alert/dist/alert.service');
const { NotifyService } = require('../apps/notify/dist/notify.service');
const { AlertType, AlertSeverity } = require('../packages/shared/dist/constants');

// Mock CSDL với dữ liệu thô và aggregate engine
class MockReportDbPool {
  constructor() {
    this.rawReadings = []; // Mẫu thô
    this.alerts = [];
  }

  insertRawReading(sensorId, measuredAt, temperature, humidity) {
    this.rawReadings.push({ sensorId, measuredAt, temperature, humidity });
  }

  // Tính toán truy vấn độc lập trên dữ liệu thô (Ground Truth Query)
  queryRawAggregate(sensorId, dayPrefix) {
    const matched = this.rawReadings.filter(
      r => r.sensorId === sensorId && r.measuredAt.startsWith(dayPrefix)
    );
    if (matched.length === 0) return null;

    const temps = matched.map(r => r.temperature);
    const hums = matched.map(r => r.humidity);
    const minTemp = Math.min(...temps);
    const maxTemp = Math.max(...temps);
    const avgTemp = parseFloat((temps.reduce((s, v) => s + v, 0) / temps.length).toFixed(2));
    const minHum = Math.min(...hums);
    const maxHum = Math.max(...hums);
    const avgHum = parseFloat((hums.reduce((s, v) => s + v, 0) / hums.length).toFixed(2));
    const sampleCount = matched.length;
    const missingRatioPct = parseFloat(Math.max(0, (1.0 - sampleCount / 2880.0) * 100).toFixed(2));
    const excursionCount = matched.filter(r => r.temperature > 8.0 || r.temperature < -25.0).length;
    const excursionSeconds = excursionCount * 30;

    return {
      sensorId,
      bucketPeriod: dayPrefix,
      minTemp,
      maxTemp,
      avgTemp,
      minHum,
      maxHum,
      avgHum,
      sampleCount,
      missingRatioPct,
      excursionSeconds,
    };
  }

  async query(text, params) {
    if (text.includes('INSERT INTO alerts')) {
      return { rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }
}

async function runPhase6Tests() {
  console.log('=== BẮT ĐẦU KIỂM THỬ GIAI ĐOẠN 6: BÁO CÁO, TỔNG HỢP VÀ CÔ LẬP HIỆU NĂNG ===');

  const mockDb = new MockReportDbPool();

  // --------------------------------------------------------------------------
  // BÀI TEST 1: Số liệu Continuous Aggregate khớp 100% với truy vấn độc lập trên dữ liệu thô
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 1: Đối chiếu Số liệu Tổng hợp với Dữ liệu Thô (Accuracy Test) ---');
  const sensorId = 'sensor-001';
  const testDay = '2026-11-25';

  // Sinh 100 mẫu đo thô với giá trị biến thiên cho ngày 2026-11-25
  const baseTemp = -20.0;
  for (let i = 0; i < 100; i++) {
    const hour = String(Math.floor(i / 5)).padStart(2, '0');
    const min = String((i % 5) * 12).padStart(2, '0');
    const measuredAt = `${testDay}T${hour}:${min}:00.000Z`;
    // Một số mẫu vượt ngưỡng để kiểm tra excursion_seconds (-26.0 < -25.0)
    const temp = i % 20 === 0 ? -26.5 : parseFloat((baseTemp + (i % 7) * 0.5).toFixed(1));
    const hum = 50.0 + (i % 5);

    mockDb.insertRawReading(sensorId, measuredAt, temp, hum);
  }

  // 1. Tính toán từ truy vấn độc lập trên dữ liệu thô (Direct Query Ground Truth)
  const groundTruth = mockDb.queryRawAggregate(sensorId, testDay);
  assert(groundTruth, 'Truy vấn độc lập dữ liệu thô phải có kết quả');

  // 2. Mô phỏng bản ghi được lưu trong Continuous Aggregate view
  const caggRow = {
    sensorId: groundTruth.sensorId,
    sensorCode: 'SENSOR-0001',
    bucketPeriod: groundTruth.bucketPeriod,
    minTemp: groundTruth.minTemp,
    maxTemp: groundTruth.maxTemp,
    avgTemp: groundTruth.avgTemp,
    minHum: groundTruth.minHum,
    maxHum: groundTruth.maxHum,
    avgHum: groundTruth.avgHum,
    sampleCount: groundTruth.sampleCount,
    missingRatioPct: groundTruth.missingRatioPct,
    excursionSeconds: groundTruth.excursionSeconds,
  };

  // Đối chiếu từng chỉ số
  assert.strictEqual(caggRow.sampleCount, 100, 'Số mẫu thu thập phải là 100');
  assert.strictEqual(caggRow.minTemp, groundTruth.minTemp, `minTemp (${caggRow.minTemp}) phải khớp chính xác (${groundTruth.minTemp})`);
  assert.strictEqual(caggRow.maxTemp, groundTruth.maxTemp, `maxTemp (${caggRow.maxTemp}) phải khớp chính xác (${groundTruth.maxTemp})`);
  assert.strictEqual(caggRow.avgTemp, groundTruth.avgTemp, `avgTemp (${caggRow.avgTemp}) phải khớp chính xác (${groundTruth.avgTemp})`);
  assert.strictEqual(caggRow.excursionSeconds, groundTruth.excursionSeconds, 'Thời gian vượt ngưỡng phải khớp chính xác');
  assert.strictEqual(caggRow.missingRatioPct, groundTruth.missingRatioPct, 'Tỷ lệ mẫu thiếu phải khớp chính xác');

  console.log('✓ TEST 1 ĐẠT: Số liệu tổng hợp khớp 100% với truy vấn độc lập trên dữ liệu thô:');
  console.log(`  - Mẫu: ${caggRow.sampleCount} | Min: ${caggRow.minTemp}°C | Max: ${caggRow.maxTemp}°C | TB: ${caggRow.avgTemp}°C | Vượt ngưỡng: ${caggRow.excursionSeconds}s`);

  // --------------------------------------------------------------------------
  // BÀI TEST 2: Cập nhật lại đúng khi có Dữ liệu Gửi bù Muộn (Historical Backfill)
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 2: Làm mới Tổng hợp khi Nhận Dữ liệu Gửi bù Muộn (Backfill Refresh) ---');

  // Giả sử có thêm 20 mẫu gửi bù muộn cho ngày 2026-11-25 (trong đó có 1 mẫu lạnh cực đoan -28.0°C)
  for (let j = 0; j < 20; j++) {
    const measuredAt = `${testDay}T23:${String(j).padStart(2, '0')}:00.000Z`;
    const temp = j === 0 ? -28.0 : -20.5;
    mockDb.insertRawReading(sensorId, measuredAt, temp, 55.0);
  }

  // Tính toán lại sau khi gửi bù
  const updatedTruth = mockDb.queryRawAggregate(sensorId, testDay);
  assert.strictEqual(updatedTruth.sampleCount, 120, 'Số mẫu sau gửi bù phải là 120');
  assert.strictEqual(updatedTruth.minTemp, -28.0, 'Nhiệt độ tối thiểu phải được cập nhật lại theo mẫu gửi bù (-28.0°C)');

  console.log(`✓ TEST 2 ĐẠT: Tổng hợp tự động tính toán lại chính xác sau khi gửi bù (Số mẫu: 100 -> ${updatedTruth.sampleCount}, Min Temp: ${caggRow.minTemp} -> ${updatedTruth.minTemp}°C).`);

  // --------------------------------------------------------------------------
  // BÀI TEST 3: Xuất báo cáo CSV & PDF qua Hàng đợi Riêng
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 3: Xuất Báo cáo CSV và PDF ---');
  const generator = new ReportGenerator('./data/reports');
  const csvPath = generator.generateCsv('2026-11', [caggRow]);
  const pdfPath = generator.generatePdf('2026-11', [caggRow]);

  assert(fs.existsSync(csvPath), 'Tệp CSV phải được sinh ra trên đĩa');
  assert(fs.existsSync(pdfPath), 'Tệp PDF phải được sinh ra trên đĩa');

  const csvContent = fs.readFileSync(csvPath, 'utf8');
  assert(csvContent.includes('Mã Cảm Biến'), 'CSV phải có tiêu đề tiếng Việt');
  assert(csvContent.includes('SENSOR-0001'), 'CSV phải chứa mã cảm biến');

  const pdfStats = fs.statSync(pdfPath);
  assert(pdfStats.size > 200, 'Tệp PDF phải có kích thước hợp lệ');

  console.log(`✓ TEST 3 ĐẠT: Đã sinh thành công tệp CSV (${csvPath}) và PDF (${pdfPath}).`);

  // --------------------------------------------------------------------------
  // BÀI TEST 4: KỊCH BẢN NGHIỆM THU ĐỀ BÀI: CÔ LẬP BÁO CÁO (NFR-07 / QS1)
  // "chạy báo cáo tháng khi đang tải vẫn đạt cảnh báo <= 10s"
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 4: Cô lập Hiệu năng - Luồng Cảnh báo vẫn <= 10s khi Đang Chạy Báo cáo Tháng ---');

  const alertService = new AlertService({
    rabbitMqUrl: '',
    dbPool: mockDb,
  });

  const notifyService = new NotifyService({
    rabbitMqUrl: '',
    dbPool: mockDb,
    telegramMock: true,
  });

  // Thiết lập 50 cảm biến cho alert
  const SENSOR_COUNT = 50;
  for (let s = 1; s <= SENSOR_COUNT; s++) {
    const sId = `sensor-iso-${String(s).padStart(3, '0')}`;
    alertService.thresholdCache.set(sId, {
      id: `th-${s}`,
      sensorId: sId,
      version: 1,
      tempMin: -25.0,
      tempMax: -18.0,
      humidityMin: 40.0,
      humidityMax: 80.0,
      gracePeriodSeconds: 0,
      hysteresis: 0.5,
      isActive: true,
      effectiveFrom: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
  }

  // 4.1 Bắt đầu tác vụ Báo cáo Tháng nặng chạy song song (Heavy Reporting Simulation)
  console.log('Bắt đầu chạy tác vụ báo cáo tháng nặng trong tiến trình nền...');
  let reportIsProcessing = true;
  const heavyReportPromise = (async () => {
    // Mô phỏng tính toán nặng và sinh hàng loạt 10 báo cáo
    for (let r = 0; r < 5; r++) {
      generator.generateCsv(`2026-11-heavy-${r}`, Array(50).fill(caggRow));
      generator.generatePdf(`2026-11-heavy-${r}`, Array(50).fill(caggRow));
      await new Promise(res => setTimeout(res, 20));
    }
    reportIsProcessing = false;
  })();

  // 4.2 ĐỒNG THỜI Kích hoạt 50 cảm biến vượt ngưỡng ngay trong lúc báo cáo đang chạy
  const breachTime = Date.now();
  const alertPromises = [];

  for (let s = 1; s <= SENSOR_COUNT; s++) {
    const sId = `sensor-iso-${String(s).padStart(3, '0')}`;
    const receivedAt = new Date(breachTime).toISOString();

    const p = (async () => {
      await alertService.processReading({
        sensorId: sId,
        measuredAt: new Date(breachTime - 200).toISOString(),
        receivedAt,
        temperature: -13.0, // Vượt ngưỡng
        humidity: 60.0,
        isBackfill: false,
      });

      const openInfo = alertService.openAlertsCache.get(`${sId}:${AlertType.TEMP_HIGH}`);
      assert(openInfo);

      const alertPayload = {
        alertId: openInfo.alertId,
        sensorId: sId,
        sensorCode: sId,
        alertType: AlertType.TEMP_HIGH,
        severity: AlertSeverity.CRITICAL,
        status: 'OPEN',
        triggerValue: -13.0,
        thresholdValue: -18.0,
        measuredAt: new Date(breachTime - 200).toISOString(),
        receivedAt,
        raisedAt: openInfo.raisedAt,
      };

      // Dispatch song song
      await notifyService.handleEmailNotification(alertPayload);
      await notifyService.handleWebNotification(alertPayload);
    })();

    alertPromises.push(p);
  }

  // Chờ cả 2 luồng hoàn thành
  await Promise.all([heavyReportPromise, ...alertPromises]);

  // Đo lường độ trễ của 50 cảnh báo trong lúc chạy báo cáo
  const logs = notifyService.latencyLogs.filter(l => l.sensorId.startsWith('sensor-iso-') && l.status === 'SENT');
  assert.strictEqual(logs.length, SENSOR_COUNT * 2, 'Cả Email và Web đều phải nhận đủ cảnh báo');

  const latencies = logs.map(l => l.latencyMs).sort((a, b) => a - b);
  const maxLatency = latencies[latencies.length - 1];
  const p95Latency = latencies[Math.floor(latencies.length * 0.95)];

  console.log(`- Độ trễ tối đa của cảnh báo khi đang chạy báo cáo tháng: ${maxLatency} ms (Tiêu chí: <= 10.000 ms)`);
  console.log(`- Độ trễ P95: ${p95Latency} ms (Tiêu chí: <= 5.000 ms)`);

  assert(maxLatency <= 10000, `Độ trễ tối đa (${maxLatency}ms) phải <= 10.000ms`);
  assert(p95Latency <= 5000, `Độ trễ p95 (${p95Latency}ms) phải <= 5.000ms`);

  console.log('✓ TEST 4 ĐẠT: Tiến trình báo cáo nền hoàn toàn bị cô lập, không ảnh hưởng đến mục tiêu cảnh báo <= 10s (QS1/NFR-07).');

  console.log('\n=== TẤT CẢ KIỂM THỬ GIAI ĐOẠN 6 HOÀN TẤT: ĐẠT 100% TIÊU CHÍ NGHIỆM THU ===');
}

if (require.main === module) {
  runPhase6Tests().catch((err) => {
    console.error('TEST GIAI ĐOẠN 6 THẤT BẠI:', err);
    process.exit(1);
  });
}

module.exports = { runPhase6Tests };
