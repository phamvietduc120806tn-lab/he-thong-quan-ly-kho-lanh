import * as amqp from 'amqplib';
import { Pool } from 'pg';
import { AlertRuleEngine } from './rule-engine';
import {
  MQ_EXCHANGES,
  MQ_QUEUES,
  MQ_ROUTING_KEYS,
  AlertStatus,
  AlertType,
  AlertSeverity,
  Threshold,
  ReadingReceivedPayload,
  AlertRaisedEvent,
  AlertEscalatedEvent,
  ThresholdUpdatedPayload,
} from '@coldchain/shared';
import * as crypto from 'node:crypto';

export interface AlertServiceConfig {
  rabbitMqUrl: string;
  dbPool: Pool;
  escalationMinutes?: number;
  heartbeatIntervalMs?: number;
}

export class AlertService {
  private config: AlertServiceConfig;
  private ruleEngine: AlertRuleEngine;
  private amqpConnection: any = null;
  private amqpChannel: any = null;
  private isRunning: boolean = false;

  // Cache bộ nhớ cấu hình ngưỡng hoạt động: sensorId -> Threshold
  public thresholdCache = new Map<string, Threshold>();
  // Cache các cảnh báo đang mở: sensorId:alertType -> alertId
  public openAlertsCache = new Map<string, { alertId: string; raisedAt: string; isEscalated: boolean }>();
  // Bộ theo dõi nhịp tín hiệu cảm biến: sensorId -> timestamp ms cuối cùng
  public lastSignalTimes = new Map<string, number>();

  private escalationTimer: NodeJS.Timeout | null = null;
  private signalCheckTimer: NodeJS.Timeout | null = null;

  public stats = {
    processedReadings: 0,
    raisedAlerts: 0,
    resolvedAlerts: 0,
    escalatedAlerts: 0,
    lostSignalAlerts: 0,
  };

  constructor(config: AlertServiceConfig) {
    this.config = {
      escalationMinutes: 15,
      heartbeatIntervalMs: 30000,
      ...config,
    };
    this.ruleEngine = new AlertRuleEngine();
  }

  public async start(): Promise<void> {
    this.isRunning = true;

    // 1. Tải toàn bộ cấu hình ngưỡng hoạt động từ CSDL vào cache bộ nhớ
    await this.loadActiveThresholds();

    // 2. Kết nối RabbitMQ
    try {
      this.amqpConnection = await amqp.connect(this.config.rabbitMqUrl);
      this.amqpChannel = await this.amqpConnection.createChannel();

      // Đăng ký nhận sự kiện số đo mới: reading.received
      await this.amqpChannel.assertQueue(MQ_QUEUES.ALERT_READING, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': MQ_EXCHANGES.DLX,
          'x-dead-letter-routing-key': 'dlx.alert.reading',
        },
      });
      await this.amqpChannel.bindQueue(MQ_QUEUES.ALERT_READING, MQ_EXCHANGES.EVENTS, MQ_ROUTING_KEYS.READING_RECEIVED);

      // Đăng ký nhận sự kiện cập nhật ngưỡng: threshold.updated
      await this.amqpChannel.assertQueue(MQ_QUEUES.ALERT_THRESHOLD, { durable: true });
      await this.amqpChannel.bindQueue(MQ_QUEUES.ALERT_THRESHOLD, MQ_EXCHANGES.EVENTS, MQ_ROUTING_KEYS.THRESHOLD_UPDATED);

      // Bắt đầu tiêu thụ hàng đợi
      this.amqpChannel.consume(MQ_QUEUES.ALERT_READING, async (msg: amqp.ConsumeMessage | null) => {
        if (!msg || !this.isRunning) return;
        try {
          const event = JSON.parse(msg.content.toString());
          if (event.data) {
            await this.processReading(event.data);
          }
          this.amqpChannel.ack(msg);
        } catch (err: any) {
          console.error('[Alert] Lỗi xử lý số đo:', err.message);
          this.amqpChannel.nack(msg, false, false); // Đưa vào DLQ
        }
      });

      this.amqpChannel.consume(MQ_QUEUES.ALERT_THRESHOLD, async (msg: amqp.ConsumeMessage | null) => {
        if (!msg || !this.isRunning) return;
        try {
          const event = JSON.parse(msg.content.toString());
          if (event.data) {
            this.handleThresholdUpdate(event.data);
          }
          this.amqpChannel.ack(msg);
        } catch (err) {
          this.amqpChannel.nack(msg, false, false);
        }
      });

      console.log('[Alert] Dịch vụ đánh giá cảnh báo đã kết nối RabbitMQ và sẵn sàng.');
    } catch (err: any) {
      console.warn(`[Alert] Chưa thể kết nối RabbitMQ (${err.message}), chạy ở chế độ cục bộ.`);
    }

    // 3. Khởi chạy định kỳ kiểm tra leo thang (Escalation) và kiểm tra mất tín hiệu (Signal Lost)
    this.startBackgroundMonitors();
  }

  public async loadActiveThresholds(): Promise<void> {
    try {
      const res = await this.config.dbPool.query(`
        SELECT id, sensor_id as "sensorId", version, temp_min as "tempMin", temp_max as "tempMax",
               humidity_min as "humidityMin", humidity_max as "humidityMax",
               grace_period_seconds as "gracePeriodSeconds", hysteresis, is_active as "isActive"
        FROM thresholds
        WHERE is_active = TRUE;
      `);
      for (const row of res.rows) {
        this.thresholdCache.set(row.sensorId, {
          ...row,
          tempMin: parseFloat(row.tempMin),
          tempMax: parseFloat(row.tempMax),
          humidityMin: parseFloat(row.humidityMin),
          humidityMax: parseFloat(row.humidityMax),
          hysteresis: parseFloat(row.hysteresis),
        });
      }
      console.log(`[Alert] Đã tải ${this.thresholdCache.size} cấu hình ngưỡng hoạt động vào bộ nhớ.`);
    } catch (err: any) {
      console.warn(`[Alert] Không thể nạp ngưỡng từ CSDL: ${err.message}`);
    }
  }

  public handleThresholdUpdate(data: ThresholdUpdatedPayload): void {
    const existing = this.thresholdCache.get(data.sensorId);
    this.thresholdCache.set(data.sensorId, {
      id: existing?.id || crypto.randomUUID(),
      sensorId: data.sensorId,
      version: data.version,
      tempMin: data.tempMin,
      tempMax: data.tempMax,
      humidityMin: data.humidityMin,
      humidityMax: data.humidityMax,
      gracePeriodSeconds: data.gracePeriodSeconds,
      hysteresis: data.hysteresis,
      isActive: true,
      effectiveFrom: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
    console.log(`[Alert] Đã cập nhật nóng cấu hình ngưỡng v${data.version} cho cảm biến: ${data.sensorId}`);
  }

  public async processReading(payload: ReadingReceivedPayload): Promise<void> {
    this.stats.processedReadings++;

    // Cập nhật nhịp tín hiệu thời gian thực (nếu không phải mẫu gửi bù muộn)
    if (!payload.isBackfill) {
      this.lastSignalTimes.set(payload.sensorId, Date.now());
    }

    const threshold = this.thresholdCache.get(payload.sensorId);
    if (!threshold) {
      return; // Cảm biến chưa cấu hình ngưỡng
    }

    // 1. Đánh giá vi phạm ngưỡng qua Rule Engine
    const violation = this.ruleEngine.evaluateReading(payload, threshold);

    if (violation.hasViolation && violation.alertType) {
      const openKey = `${payload.sensorId}:${violation.alertType}`;
      
      // Nguyên tắc: Một sự cố đang mở chỉ duy trì một cảnh báo (chống spam)
      if (this.openAlertsCache.has(openKey)) {
        return;
      }

      // Nếu là mẫu gửi bù cũ (late-arriving backfill data): Không ghi đè trạng thái hiện tại của kho
      if (payload.isBackfill) {
        console.log(`[Alert] Bỏ qua kích hoạt cảnh báo trực tiếp cho dữ liệu gửi bù trễ của cảm biến ${payload.sensorId}`);
        return;
      }

      // Kích hoạt Cảnh báo Mới (OPEN)
      await this.raiseAlert({
        sensorId: payload.sensorId,
        alertType: violation.alertType,
        severity: violation.severity || AlertSeverity.CRITICAL,
        triggerValue: violation.triggerValue!,
        thresholdValue: violation.thresholdValue!,
        measuredAt: payload.measuredAt,
        receivedAt: payload.receivedAt,
      });
    } else {
      // Không có vi phạm: Kiểm tra có cảnh báo nào đang mở cần giải quyết phục hồi (Hysteresis) không
      await this.checkAndResolveAlerts(payload, threshold);
    }
  }

  public async raiseAlert(params: {
    sensorId: string;
    alertType: AlertType;
    severity: AlertSeverity;
    triggerValue: number;
    thresholdValue: number;
    measuredAt: string;
    receivedAt: string;
  }): Promise<string> {
    const alertId = `alt-${crypto.randomUUID()}`;
    const raisedAt = new Date().toISOString();
    const openKey = `${params.sensorId}:${params.alertType}`;

    // Lưu vào CSDL
    try {
      await this.config.dbPool.query(`
        INSERT INTO alerts (id, sensor_id, alert_type, severity, status, trigger_value, threshold_value, raised_at)
        VALUES ($1, $2, $3, $4, 'OPEN', $5, $6, $7);
      `, [
        alertId,
        params.sensorId,
        params.alertType,
        params.severity,
        params.triggerValue,
        params.thresholdValue,
        raisedAt,
      ]);
    } catch (err: any) {
      console.warn(`[Alert] Lưu cảnh báo vào CSDL thất bại: ${err.message}`);
    }

    // Lưu vào cache cảnh báo mở
    this.openAlertsCache.set(openKey, { alertId, raisedAt, isEscalated: false });
    this.stats.raisedAlerts++;

    // Phát sự kiện alert.raised sang RabbitMQ
    const alertEvent: AlertRaisedEvent = {
      eventId: `evt-${crypto.randomUUID()}`,
      eventType: MQ_ROUTING_KEYS.ALERT_RAISED,
      timestamp: raisedAt,
      data: {
        alertId,
        sensorId: params.sensorId,
        sensorCode: params.sensorId,
        alertType: params.alertType,
        severity: params.severity,
        status: AlertStatus.OPEN,
        triggerValue: params.triggerValue,
        thresholdValue: params.thresholdValue,
        measuredAt: params.measuredAt,
        receivedAt: params.receivedAt,
        raisedAt,
      },
    };

    if (this.amqpChannel) {
      this.amqpChannel.publish(
        MQ_EXCHANGES.EVENTS,
        MQ_ROUTING_KEYS.ALERT_RAISED,
        Buffer.from(JSON.stringify(alertEvent)),
        { persistent: true, priority: 9 } // Đặt ưu tiên cao cho cảnh báo
      );
    }

    console.log(`[Alert] ĐÃ PHÁT CẢNH BÁO [${params.severity}] ${params.alertType} cho cảm biến ${params.sensorId} (Giá trị: ${params.triggerValue})`);
    return alertId;
  }

  private async checkAndResolveAlerts(payload: ReadingReceivedPayload, threshold: Threshold): Promise<void> {
    const openTypes = [AlertType.TEMP_HIGH, AlertType.TEMP_LOW, AlertType.HUMIDITY_HIGH, AlertType.HUMIDITY_LOW];

    for (const alertType of openTypes) {
      const openKey = `${payload.sensorId}:${alertType}`;
      const openAlert = this.openAlertsCache.get(openKey);
      if (!openAlert) continue;

      const testValue = alertType.startsWith('TEMP') ? payload.temperature : payload.humidity;
      // Kiểm tra phục hồi có trễ trễ (Hysteresis)
      if (this.ruleEngine.shouldResolveAlert(testValue, alertType, threshold)) {
        await this.resolveAlert(payload.sensorId, alertType, openAlert.alertId);
      }
    }
  }

  public async resolveAlert(sensorId: string, alertType: AlertType, alertId: string): Promise<void> {
    const openKey = `${sensorId}:${alertType}`;
    const resolvedAt = new Date().toISOString();

    try {
      await this.config.dbPool.query(`
        UPDATE alerts
        SET status = 'RESOLVED', resolved_at = $1
        WHERE id = $2;
      `, [resolvedAt, alertId]);
    } catch (e) {}

    this.openAlertsCache.delete(openKey);
    this.stats.resolvedAlerts++;

    if (this.amqpChannel) {
      this.amqpChannel.publish(
        MQ_EXCHANGES.EVENTS,
        MQ_ROUTING_KEYS.ALERT_RESOLVED,
        Buffer.from(JSON.stringify({ alertId, sensorId, alertType, resolvedAt }))
      );
    }
    console.log(`[Alert] Đã phục hồi và đóng cảnh báo ${alertId} cho cảm biến ${sensorId}`);
  }

  private startBackgroundMonitors(): void {
    // 1. Kiểm tra leo thang cảnh báo (Escalation) mỗi 10 giây
    this.escalationTimer = setInterval(async () => {
      const now = Date.now();
      const escalationMs = (this.config.escalationMinutes || 15) * 60 * 1000;

      for (const [openKey, alertInfo] of this.openAlertsCache.entries()) {
        if (alertInfo.isEscalated) continue;

        const raisedTime = new Date(alertInfo.raisedAt).getTime();
        if (now - raisedTime >= escalationMs) {
          // Chưa xác nhận sau N phút -> Tự động leo thang cảnh báo
          alertInfo.isEscalated = true;
          this.stats.escalatedAlerts++;

          const [sensorId] = openKey.split(':');
          const escalatedEvent: AlertEscalatedEvent = {
            eventId: `evt-${crypto.randomUUID()}`,
            eventType: MQ_ROUTING_KEYS.ALERT_ESCALATED,
            timestamp: new Date().toISOString(),
            data: {
              alertId: alertInfo.alertId,
              sensorId,
              escalationLevel: 1,
              unacknowledgedMinutes: this.config.escalationMinutes || 15,
              notifiedRole: 'MANAGER',
            },
          };

          if (this.amqpChannel) {
            this.amqpChannel.publish(
              MQ_EXCHANGES.EVENTS,
              MQ_ROUTING_KEYS.ALERT_ESCALATED,
              Buffer.from(JSON.stringify(escalatedEvent)),
              { persistent: true }
            );
          }
          console.warn(`[Alert] LEO THANG CẢNH BÁO: Cảnh báo ${alertInfo.alertId} chưa được xác nhận sau ${this.config.escalationMinutes} phút.`);
        }
      }
    }, 10000);

    // 2. Kiểm tra mất tín hiệu sau 3 chu kỳ đo (Heartbeat timeout)
    this.signalCheckTimer = setInterval(async () => {
      const now = Date.now();
      const timeoutMs = (this.config.heartbeatIntervalMs || 30000) * 3; // 3 chu kỳ

      for (const [sensorId, lastTime] of this.lastSignalTimes.entries()) {
        const openKey = `${sensorId}:${AlertType.SIGNAL_LOST}`;
        if (this.openAlertsCache.has(openKey)) continue;

        if (now - lastTime > timeoutMs) {
          this.stats.lostSignalAlerts++;
          await this.raiseAlert({
            sensorId,
            alertType: AlertType.SIGNAL_LOST,
            severity: AlertSeverity.CRITICAL,
            triggerValue: 0,
            thresholdValue: 0,
            measuredAt: new Date(lastTime).toISOString(),
            receivedAt: new Date().toISOString(),
          });
        }
      }
    }, 15000);
  }

  public async stop(): Promise<void> {
    this.isRunning = false;
    if (this.escalationTimer) clearInterval(this.escalationTimer);
    if (this.signalCheckTimer) clearInterval(this.signalCheckTimer);
    if (this.amqpChannel) {
      try {
        await this.amqpChannel.close();
      } catch (e) {}
    }
    if (this.amqpConnection) {
      try {
        await this.amqpConnection.close();
      } catch (e) {}
    }
  }
}
