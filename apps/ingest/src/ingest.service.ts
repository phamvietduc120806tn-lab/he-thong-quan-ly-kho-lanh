import * as mqtt from 'mqtt';
import * as amqp from 'amqplib';
import { Pool, PoolClient } from 'pg';
import { MQTT_TOPICS, MQ_EXCHANGES, MQ_ROUTING_KEYS, ReadingReceivedEvent } from '@coldchain/shared';
import * as crypto from 'node:crypto';

export interface IngestConfig {
  mqttUrl: string;
  rabbitMqUrl: string;
  dbPool: Pool;
  useSharedSubscription?: boolean;
}

export class IngestService {
  private config: IngestConfig;
  private mqttClient: mqtt.MqttClient | null = null;
  private amqpConnection: any = null;
  private amqpChannel: any = null;
  private isRunning: boolean = false;

  public stats = {
    receivedCount: 0,
    insertedCount: 0,
    duplicateCount: 0,
    ackedCount: 0,
    errorCount: 0,
  };

  constructor(config: IngestConfig) {
    this.config = {
      useSharedSubscription: true,
      ...config,
    };
  }

  public async start(): Promise<void> {
    this.isRunning = true;

    // 1. Kết nối RabbitMQ (AMQP)
    try {
      this.amqpConnection = await amqp.connect(this.config.rabbitMqUrl);
      this.amqpChannel = await this.amqpConnection.createChannel();
      await this.amqpChannel.assertExchange(MQ_EXCHANGES.EVENTS, 'topic', { durable: true });
      console.log('[Ingest] Đã kết nối RabbitMQ thành công.');
    } catch (err: any) {
      console.warn(`[Ingest] Chưa thể kết nối RabbitMQ (${err.message}). Luồng Outbox sẽ giữ bản tin trong CSDL.`);
    }

    // 2. Kết nối Mosquitto MQTT
    return new Promise((resolve) => {
      this.mqttClient = mqtt.connect(this.config.mqttUrl, {
        clientId: `ingest-worker-${process.pid}-${Math.random().toString(16).slice(2, 6)}`,
        clean: false,
        reconnectPeriod: 2000,
      });

      this.mqttClient.on('connect', () => {
        console.log('[Ingest] Đã kết nối Mosquitto MQTT broker.');
        // Sử dụng Shared Subscription để nhiều bản sao chia sẻ tải round-robin
        const topic = this.config.useSharedSubscription
          ? MQTT_TOPICS.SHARED_DATA_SUBSCRIPTION
          : MQTT_TOPICS.ALL_DATA_WILDCARD;

        this.mqttClient?.subscribe(topic, { qos: 1 }, (err) => {
          if (err) {
            console.error('[Ingest] Lỗi đăng ký nhận topic dữ liệu:', err);
          } else {
            console.log(`[Ingest] Đã đăng ký lắng nghe dữ liệu từ: ${topic}`);
          }
          resolve();
        });
      });

      this.mqttClient.on('message', async (topic, message) => {
        if (!this.isRunning) return;
        await this.handleMqttMessage(topic, message);
      });

      this.mqttClient.on('error', (err) => {
        console.error('[Ingest] Lỗi MQTT:', err.message);
      });
    });
  }

  public async handleMqttMessage(topic: string, messageBuffer: Buffer): Promise<boolean> {
    this.stats.receivedCount++;
    const receivedAt = new Date().toISOString(); // Ghi nhận thời điểm máy chủ tiếp nhận (UTC)

    let payload: any;
    try {
      payload = JSON.parse(messageBuffer.toString());
    } catch (err) {
      console.error('[Ingest] Payload JSON không hợp lệ:', messageBuffer.toString());
      this.stats.errorCount++;
      return false;
    }

    // Kiểm tra tính hợp lệ của schema (Schema Validation)
    if (!payload.sensorId || !payload.measuredAt || typeof payload.temperature !== 'number' || typeof payload.humidity !== 'number') {
      console.error('[Ingest] Bản tin thiếu trường bắt buộc hoặc sai kiểu dữ liệu:', payload);
      this.stats.errorCount++;
      return false;
    }

    // Đảm bảo có messageId phục vụ Application ACK và Idempotency
    const messageId = payload.messageId || `msg-${crypto.randomUUID()}`;
    const isBackfill = Boolean(payload.isBackfill);

    let client: PoolClient | null = null;
    try {
      client = await this.config.dbPool.connect();
      await client.query('BEGIN');

      // 1. Ghi Idempotent vào CSDL: Khóa duy nhất (sensor_id, measured_at)
      const insertQuery = `
        INSERT INTO readings (sensor_id, measured_at, temperature, humidity, received_at, is_backfill)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (sensor_id, measured_at) DO NOTHING
        RETURNING sensor_id;
      `;
      const res = await client.query(insertQuery, [
        payload.sensorId,
        payload.measuredAt,
        payload.temperature,
        payload.humidity,
        receivedAt,
        isBackfill,
      ]);

      const isInserted = (res.rowCount ?? 0) > 0;
      if (isInserted) {
        this.stats.insertedCount++;
      } else {
        this.stats.duplicateCount++;
      }

      // 2. Tạo sự kiện reading.received theo Transactional Outbox Pattern
      const eventId = `evt-${crypto.randomUUID()}`;
      const event: ReadingReceivedEvent = {
        eventId,
        eventType: MQ_ROUTING_KEYS.READING_RECEIVED,
        timestamp: receivedAt,
        data: {
          sensorId: payload.sensorId,
          gatewayId: payload.gatewayId,
          measuredAt: payload.measuredAt,
          receivedAt,
          temperature: payload.temperature,
          humidity: payload.humidity,
          isBackfill,
        },
      };

      const outboxQuery = `
        INSERT INTO outbox_events (id, event_type, routing_key, payload, status)
        VALUES ($1, $2, $3, $4, 'PENDING');
      `;
      await client.query(outboxQuery, [
        crypto.randomUUID(),
        event.eventType,
        MQ_ROUTING_KEYS.READING_RECEIVED,
        JSON.stringify(event),
      ]);

      await client.query('COMMIT');

      // 3. Phát sự kiện sang RabbitMQ
      if (this.amqpChannel) {
        try {
          this.amqpChannel.publish(
            MQ_EXCHANGES.EVENTS,
            MQ_ROUTING_KEYS.READING_RECEIVED,
            Buffer.from(JSON.stringify(event)),
            { persistent: true, messageId: eventId }
          );
          // Cập nhật trạng thái outbox nếu cần
          await this.config.dbPool.query(
            `UPDATE outbox_events SET status = 'PUBLISHED', processed_at = NOW() WHERE payload->>'eventId' = $1`,
            [eventId]
          );
        } catch (publishErr: any) {
          console.warn('[Ingest] RabbitMQ tạm thời gián đoạn, outbox sẽ đồng bộ lại sau:', publishErr.message);
        }
      }

      // 4. Phát Application ACK về cho Gateway qua MQTT Topic: sensors/{sensorId}/ack
      if (this.mqttClient && this.mqttClient.connected) {
        const ackPayload = {
          messageId,
          sensorId: payload.sensorId,
          status: 'ACK',
          receivedAt,
        };
        this.mqttClient.publish(
          MQTT_TOPICS.ACK(payload.sensorId),
          JSON.stringify(ackPayload),
          { qos: 1 },
          (err) => {
            if (!err) this.stats.ackedCount++;
          }
        );
      }

      return true;
    } catch (dbErr: any) {
      if (client) {
        await client.query('ROLLBACK');
      }
      console.error('[Ingest] Lỗi lưu trữ CSDL:', dbErr.message);
      this.stats.errorCount++;
      return false;
    } finally {
      if (client) {
        client.release();
      }
    }
  }

  public async stop(): Promise<void> {
    this.isRunning = false;
    if (this.mqttClient) {
      this.mqttClient.end(true);
      this.mqttClient = null;
    }
    if (this.amqpChannel) {
      try {
        await this.amqpChannel.close();
      } catch (e) {}
      this.amqpChannel = null;
    }
    if (this.amqpConnection) {
      try {
        await this.amqpConnection.close();
      } catch (e) {}
      this.amqpConnection = null;
    }
  }
}
