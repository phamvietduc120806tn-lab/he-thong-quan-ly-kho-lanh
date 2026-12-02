import * as mqtt from 'mqtt';
import { SQLiteBuffer } from './buffer';
import { MQTT_TOPICS } from '@coldchain/shared';
import * as crypto from 'node:crypto';

export interface SimulatorOptions {
  gatewayId: string;
  gatewayCode: string;
  sensorCount: number;
  intervalMs: number;
  mqttUrl?: string;
  dbPath?: string;
  anomalyRate?: number; // 0.0 to 1.0 (tỷ lệ sinh giá trị đột biến)
}

export class GatewaySimulator {
  private options: SimulatorOptions;
  private buffer: SQLiteBuffer;
  private client: mqtt.MqttClient | null = null;
  private isOnline: boolean = false;
  private timer: NodeJS.Timeout | null = null;
  private sensors: { id: string; code: string; baseTemp: number; baseHum: number }[] = [];
  public stats = {
    generatedCount: 0,
    sentCount: 0,
    ackedCount: 0,
    backfilledCount: 0,
  };

  constructor(options: SimulatorOptions) {
    this.options = {
      anomalyRate: 0.05,
      ...options,
    };
    this.buffer = new SQLiteBuffer(options.dbPath || ':memory:');
    this.initSensors();
  }

  private initSensors() {
    this.sensors = [];
    for (let i = 1; i <= this.options.sensorCount; i++) {
      const code = `SENSOR-${String(i).padStart(4, '0')}`;
      const id = `c0000000-0000-0000-0000-${String(i).padStart(12, '0')}`;
      // Phân chia nhiệt độ chuẩn theo khu vực
      let baseTemp = -20.0;
      let baseHum = 65.0;
      if (i > 25 && i <= 50) {
        baseTemp = -30.0; // Kho đông sâu
        baseHum = 50.0;
      } else if (i > 50 && i <= 75) {
        baseTemp = 4.0; // Kho mát
        baseHum = 85.0;
      } else if (i > 75) {
        baseTemp = -18.0; // Kho kem & thực phẩm đông lạnh đóng gói
        baseHum = 55.0;
      }
      this.sensors.push({ id, code, baseTemp, baseHum });
    }
  }

  public getBuffer(): SQLiteBuffer {
    return this.buffer;
  }

  public connect(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.options.mqttUrl) {
        this.isOnline = true;
        resolve();
        return;
      }

      this.client = mqtt.connect(this.options.mqttUrl, {
        clientId: `gw-sim-${this.options.gatewayCode}-${Math.random().toString(16).slice(2, 8)}`,
        clean: true,
        connectTimeout: 5000,
        reconnectPeriod: 2000,
      });

      this.client.on('connect', () => {
        this.isOnline = true;
        console.log(`[Simulator] Gateway ${this.options.gatewayCode} đã kết nối MQTT.`);
        // Đăng ký nhận Application ACK từ Ingest
        this.client?.subscribe('sensors/+/ack', { qos: 1 }, (err) => {
          if (err) console.error('[Simulator] Lỗi đăng ký nhận ACK:', err);
        });

        // Khi kết nối lại, tự động gửi bù các mẫu đo chưa được ack
        this.processBackfill();
        resolve();
      });

      this.client.on('message', (_topic, message) => {
        try {
          const ackData = JSON.parse(message.toString());
          if (ackData.messageId) {
            this.buffer.acknowledge(ackData.messageId);
            this.stats.ackedCount++;
          }
        } catch (e) {
          // Bỏ qua bản tin không đúng định dạng
        }
      });

      this.client.on('error', (err) => {
        console.error(`[Simulator] Lỗi MQTT:`, err.message);
      });

      this.client.on('offline', () => {
        this.isOnline = false;
        console.log(`[Simulator] Gateway ${this.options.gatewayCode} mất kết nối MQTT (Offline).`);
      });
    });
  }

  public setOnline(online: boolean) {
    this.isOnline = online;
    if (online) {
      this.processBackfill();
    }
  }

  public generateOneCycle(isBackfillMode: boolean = false, customTime?: string): void {
    const nowIso = customTime || new Date().toISOString();

    for (const sensor of this.sensors) {
      const messageId = `msg-${crypto.randomUUID()}`;
      
      // Tính toán giá trị nhiệt độ & độ ẩm (dao động tự nhiên ± 0.3°C)
      let tempDelta = (Math.random() - 0.5) * 0.6;
      let humDelta = (Math.random() - 0.5) * 1.0;

      // Mô phỏng lỗi lệch giá trị hoặc vượt ngưỡng
      if (Math.random() < (this.options.anomalyRate || 0)) {
        // Tăng vọt lên nhiệt độ nguy hiểm vượt ngưỡng (+10 độ C)
        tempDelta += 10.0;
      }

      const temperature = parseFloat((sensor.baseTemp + tempDelta).toFixed(2));
      const humidity = parseFloat(Math.min(100, Math.max(0, sensor.baseHum + humDelta)).toFixed(2));

      const payload = {
        messageId,
        sensorId: sensor.id,
        gatewayId: this.options.gatewayId,
        measuredAt: nowIso,
        temperature,
        humidity,
        isBackfill: isBackfillMode,
      };

      // 1. Lưu bền vững vào SQLite trước khi phát
      this.buffer.saveReading(payload);
      this.stats.generatedCount++;

      // 2. Nếu đang online và có kết nối, gửi ngay lập tức qua MQTT QoS 1
      if (this.isOnline && this.client && this.client.connected) {
        this.client.publish(
          MQTT_TOPICS.DATA(sensor.id),
          JSON.stringify(payload),
          { qos: 1 },
          (err) => {
            if (!err) this.stats.sentCount++;
          }
        );
      }
    }
  }

  public processBackfill(batchSize: number = 50): void {
    if (!this.isOnline || !this.client || !this.client.connected) return;

    // Lấy các mẫu tồn đọng, ưu tiên mẫu mới nhất trước (LIFO / ORDER BY measured_at DESC)
    const pendingReadings = this.buffer.getPendingReadings(batchSize);
    if (pendingReadings.length === 0) return;

    for (const row of pendingReadings) {
      const payload = {
        messageId: row.message_id,
        sensorId: row.sensor_id,
        gatewayId: row.gateway_id,
        measuredAt: row.measured_at,
        temperature: row.temperature,
        humidity: row.humidity,
        isBackfill: true, // Gắn cờ gửi bù
      };

      this.client.publish(
        MQTT_TOPICS.DATA(row.sensor_id),
        JSON.stringify(payload),
        { qos: 1 },
        (err) => {
          if (!err) {
            this.stats.sentCount++;
            this.stats.backfilledCount++;
          }
        }
      );
    }
  }

  public start(): void {
    this.timer = setInterval(() => {
      this.generateOneCycle(false);
      // Kiểm tra và đẩy tiếp dữ liệu gửi bù nếu còn tồn
      if (this.isOnline && this.buffer.getPendingCount() > 0) {
        this.processBackfill();
      }
    }, this.options.intervalMs);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.client) {
      this.client.end(true);
      this.client = null;
    }
    this.buffer.close();
  }
}
