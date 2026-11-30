const assert = require('assert');
const path = require('path');
const { SQLiteBuffer } = require('../apps/simulator/dist/buffer');
const { GatewaySimulator } = require('../apps/simulator/dist/simulator');
const { IngestService } = require('../apps/ingest/dist/ingest.service');

// Giả lập Mock Pool CSDL phục vụ kiểm thử đơn vị & tích hợp mà không cần phụ thuộc Postgres ngoài
class MockDbPool {
  constructor() {
    this.readings = new Map(); // key: `${sensorId}:${measuredAt}`
    this.outbox = [];
  }

  async connect() {
    const pool = this;
    return {
      async query(text, params) {
        if (text.includes('INSERT INTO readings')) {
          const [sensorId, measuredAt, temperature, humidity, receivedAt, isBackfill] = params;
          const key = `${sensorId}:${measuredAt}`;
          if (pool.readings.has(key)) {
            // Idempotent: ON CONFLICT DO NOTHING
            return { rowCount: 0, rows: [] };
          }
          pool.readings.set(key, { sensorId, measuredAt, temperature, humidity, receivedAt, isBackfill });
          return { rowCount: 1, rows: [{ sensor_id: sensorId }] };
        }
        if (text.includes('INSERT INTO outbox_events')) {
          pool.outbox.push(params);
          return { rowCount: 1 };
        }
        return { rowCount: 1, rows: [] };
      },
      release() {}
    };
  }

  async query(text, params) {
    const client = await this.connect();
    return client.query(text, params);
  }

  getReadingCount() {
    return this.readings.size;
  }
}

async function runPhase2Tests() {
  console.log('=== BẮT ĐẦU KIỂM THỬ GIAI ĐOẠN 2: THU THẬP VÀ GỬI BÙ (INGEST & BACKFILL) ===');

  // --------------------------------------------------------------------------
  // BÀI TEST 1: Kiểm tra bộ đệm ngoại tuyến SQLiteBuffer của Gateway
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 1: Bộ đệm ngoại tuyến SQLite (Offline SQLite Buffer) ---');
  const buffer = new SQLiteBuffer(':memory:');

  // Thêm 5 mẫu đo với thời gian tăng dần
  const t0 = Date.now();
  for (let i = 1; i <= 5; i++) {
    buffer.saveReading({
      messageId: `msg-${i}`,
      sensorId: 'sensor-001',
      gatewayId: 'gw-01',
      measuredAt: new Date(t0 + i * 1000).toISOString(),
      temperature: -20.0 + i,
      humidity: 60.0 + i,
    });
  }

  assert.strictEqual(buffer.getPendingCount(), 5, 'Số mẫu PENDING ban đầu phải bằng 5');

  // Kiểm tra thứ tự ưu tiên: Mẫu mới nhất phải đứng đầu danh sách (LIFO / DESC)
  const pending = buffer.getPendingReadings(5);
  assert.strictEqual(pending[0].message_id, 'msg-5', 'Mẫu mới nhất (msg-5) phải được ưu tiên đầu tiên khi gửi bù');
  assert.strictEqual(pending[4].message_id, 'msg-1', 'Mẫu cũ nhất (msg-1) phải đứng cuối');

  // Giả lập nhận Application ACK cho 2 mẫu msg-5 và msg-4
  buffer.acknowledge('msg-5');
  buffer.acknowledge('msg-4');
  assert.strictEqual(buffer.getPendingCount(), 3, 'Sau khi ACK 2 mẫu, số mẫu còn lại trong buffer phải là 3');

  buffer.close();
  console.log('✓ TEST 1 ĐẠT: Bộ đệm SQLite lưu bền vững, ưu tiên mẫu mới nhất và xóa sau khi nhận ACK.');

  // --------------------------------------------------------------------------
  // BÀI TEST 2: Kịch bản nghiệm thu đề bài: Tắt ingest, sinh dữ liệu đệm, bật lại gửi bù
  // "tắt ingest 5 phút rồi bật lại, số mẫu trong CSDL bằng số mẫu đã sinh, không trùng"
  // --------------------------------------------------------------------------
  console.log('\n--- TEST 2: Kịch bản Tắt Ingest, Giả lập Mất mạng & Gửi bù Idempotent ---');
  const mockDb = new MockDbPool();
  
  // Khởi tạo IngestService với mock DB
  const ingest = new IngestService({
    mqttUrl: '',
    rabbitMqUrl: '',
    dbPool: mockDb,
    useSharedSubscription: false,
  });

  const SENSOR_COUNT = 5;
  const sim = new GatewaySimulator({
    gatewayId: 'gw-test-01',
    gatewayCode: 'GW-TEST',
    sensorCount: SENSOR_COUNT,
    intervalMs: 100,
    anomalyRate: 0,
  });

  // Giai đoạn 2.1: Ingest đang HOẠT ĐỘNG
  console.log('2.1. Ingest đang hoạt động: Phát sinh 2 chu kỳ số đo...');
  let simTime = Date.now();
  sim.generateOneCycle(false, new Date(simTime).toISOString());
  simTime += 30000;
  sim.generateOneCycle(false, new Date(simTime).toISOString());
  const initialGenerated = sim.stats.generatedCount; // 10 mẫu
  assert.strictEqual(initialGenerated, 10, 'Phải sinh ra 10 mẫu đo trong 2 chu kỳ');

  // Ingest tiếp nhận 10 mẫu này
  const simBuffer = sim.getBuffer();
  let pendingReadings = simBuffer.getPendingReadings(100);
  for (const item of pendingReadings) {
    const success = await ingest.handleMqttMessage('sensors/' + item.sensor_id + '/data', Buffer.from(JSON.stringify({
      messageId: item.message_id,
      sensorId: item.sensor_id,
      gatewayId: item.gateway_id,
      measuredAt: item.measured_at,
      temperature: item.temperature,
      humidity: item.humidity,
      isBackfill: false,
    })));
    assert(success, 'Ingest phải xử lý thành công mẫu đo');
    // Gateway nhận ACK
    simBuffer.acknowledge(item.message_id);
  }

  assert.strictEqual(simBuffer.getPendingCount(), 0, 'Buffer gateway phải sạch sau khi đã gửi và nhận ACK');
  assert.strictEqual(mockDb.getReadingCount(), 10, 'CSDL phải có chính xác 10 mẫu');
  console.log('✓ 2.1 Hoàn tất: 10 mẫu đo đã được lưu vào CSDL và buffer sạch.');

  // Giai đoạn 2.2: TẮT INGEST (Mất mạng / Ingest downtime 5 phút)
  console.log('\n2.2. Tắt dịch vụ Ingest (Mô phỏng sự cố mạng 5 phút)...');
  sim.setOnline(false); // Gateway không thể gửi bản tin đi, chuyển sang lưu đệm

  // Sinh 6 chu kỳ tiếp theo trong lúc mất mạng (6 * 5 = 30 mẫu đo)
  for (let c = 0; c < 6; c++) {
    simTime += 30000;
    sim.generateOneCycle(false, new Date(simTime).toISOString());
  }
  const totalGeneratedSoFar = sim.stats.generatedCount; // 10 + 30 = 40 mẫu
  assert.strictEqual(totalGeneratedSoFar, 40);
  assert.strictEqual(simBuffer.getPendingCount(), 30, 'Bộ đệm SQLite của Gateway phải lưu đủ 30 mẫu trong lúc mất mạng');
  assert.strictEqual(mockDb.getReadingCount(), 10, 'CSDL trong lúc Ingest tắt vẫn chỉ có 10 mẫu ban đầu');
  console.log('✓ 2.2 Hoàn tất: Gateway lưu đệm an toàn 30 mẫu vào SQLite, 0% mất mát.');

  // Giai đoạn 2.3: BẬT LẠI INGEST & KÍCH HOẠT GỬI BÙ (Backfill)
  console.log('\n2.3. Bật lại Ingest và Gateway phục hồi kết nối, kích hoạt gửi bù...');
  sim.setOnline(true);

  // Gateway lấy toàn bộ các mẫu đang chờ gửi bù (ưu tiên mẫu mới nhất)
  const backfillBatch = simBuffer.getPendingReadings(100);
  assert.strictEqual(backfillBatch.length, 30, 'Phải có 30 mẫu cần gửi bù');

  for (const item of backfillBatch) {
    const success = await ingest.handleMqttMessage('sensors/' + item.sensor_id + '/data', Buffer.from(JSON.stringify({
      messageId: item.message_id,
      sensorId: item.sensor_id,
      gatewayId: item.gateway_id,
      measuredAt: item.measured_at,
      temperature: item.temperature,
      humidity: item.humidity,
      isBackfill: true, // Gửi bù
    })));
    assert(success);
    // Nhận ACK ứng dụng
    simBuffer.acknowledge(item.message_id);
  }

  assert.strictEqual(simBuffer.getPendingCount(), 0, 'Toàn bộ mẫu gửi bù đã được ACK và xóa khỏi SQLite');
  assert.strictEqual(mockDb.getReadingCount(), 40, 'Số mẫu trong CSDL phải bằng chính xác tổng số mẫu đã sinh (40 mẫu)');
  console.log(`✓ 2.3 Hoàn tất: CSDL lưu đủ ${mockDb.getReadingCount()}/${totalGeneratedSoFar} mẫu đã sinh.`);

  // Giai đoạn 2.4: Kiểm tra tính IDEMPOTENT (Gửi lại bản tin cũ / bản tin trùng)
  console.log('\n2.4. Kiểm tra tính Idempotent khi gửi lặp lại bản tin...');
  const firstSample = backfillBatch[0];
  const duplicateSuccess = await ingest.handleMqttMessage('sensors/' + firstSample.sensor_id + '/data', Buffer.from(JSON.stringify({
    messageId: 'dup-message-id',
    sensorId: firstSample.sensor_id,
    gatewayId: firstSample.gateway_id,
    measuredAt: firstSample.measured_at, // measuredAt trùng lặp
    temperature: firstSample.temperature,
    humidity: firstSample.humidity,
    isBackfill: true,
  })));
  assert(duplicateSuccess);
  assert.strictEqual(mockDb.getReadingCount(), 40, 'Bản tin trùng lặp không được làm tăng số bản ghi trong CSDL');
  assert.strictEqual(ingest.stats.duplicateCount, 1, 'Ingest phải ghi nhận đúng 1 lần phát hiện trùng lặp');
  console.log('✓ 2.4 Hoàn tất: Cơ chế Idempotent hoạt động hoàn hảo, chặn hoàn toàn bản tin trùng lặp.');

  sim.stop();
  console.log('\n=== TẤT CẢ KIỂM THỬ GIAI ĐOẠN 2 HOÀN TẤT: ĐẠT 100% TIÊU CHÍ NGHIỆM THU ===');
}

if (require.main === module) {
  runPhase2Tests().catch((err) => {
    console.error('TEST GIAI ĐOẠN 2 THẤT BẠI:', err);
    process.exit(1);
  });
}

module.exports = { runPhase2Tests };
