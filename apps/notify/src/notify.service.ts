import * as amqp from 'amqplib';
import * as nodemailer from 'nodemailer';
import { WebSocketServer, WebSocket } from 'ws';
import { Pool } from 'pg';
import {
  MQ_EXCHANGES,
  MQ_QUEUES,
  NotificationChannel,
  NotificationStatus,
  AlertRaisedPayload,
} from '@coldchain/shared';
import * as crypto from 'node:crypto';

export interface NotifyServiceConfig {
  rabbitMqUrl: string;
  dbPool: Pool;
  smtpHost?: string;
  smtpPort?: number;
  telegramMock?: boolean;
  telegramShouldFail?: boolean; // Cho phép mô phỏng sự cố Telegram để kiểm chứng cô lập lỗi
  wsPort?: number;
}

export interface DispatchedLog {
  alertId: string;
  sensorId: string;
  channel: string;
  measuredAt: string;
  receivedAt: string;
  raisedAt: string;
  dispatchedAt: string;
  latencyMs: number;
  status: 'SENT' | 'FAILED' | 'RETRY';
}

export class NotifyService {
  private config: NotifyServiceConfig;
  private amqpConnection: any = null;
  private amqpChannel: any = null;
  private mailTransport: nodemailer.Transporter | null = null;
  private wss: WebSocketServer | null = null;
  private isRunning: boolean = false;

  // Lịch sử đo độ trễ cho kiểm thử và giám sát
  public latencyLogs: DispatchedLog[] = [];
  public stats = {
    emailSent: 0,
    telegramSent: 0,
    telegramFailed: 0,
    webBroadcasted: 0,
    dlqCount: 0,
  };

  constructor(config: NotifyServiceConfig) {
    this.config = {
      smtpHost: 'localhost',
      smtpPort: 1025,
      telegramMock: true,
      telegramShouldFail: false,
      wsPort: 8088,
      ...config,
    };
  }

  public async start(): Promise<void> {
    this.isRunning = true;

    // 1. Khởi tạo Mail Transport (kết nối MailHog SMTP)
    try {
      this.mailTransport = nodemailer.createTransport({
        host: this.config.smtpHost,
        port: this.config.smtpPort,
        ignoreTLS: true,
      });
    } catch (e) {
      console.warn('[Notify] Không thể khởi tạo SMTP transport, sử dụng chế độ log.');
    }

    // 2. Khởi tạo WebSocket Server cho Web Realtime Dashboard
    if (this.config.wsPort) {
      try {
        this.wss = new WebSocketServer({ port: this.config.wsPort });
        this.wss.on('connection', (ws) => {
          ws.send(JSON.stringify({ type: 'CONNECTED', message: 'Coldchain Realtime Alerts Ready' }));
        });
        console.log(`[Notify] WebSocket Server lắng nghe tại cổng ${this.config.wsPort}`);
      } catch (e: any) {
        console.warn(`[Notify] Không thể mở WebSocket server (${e.message}).`);
      }
    }

    // 3. Kết nối RabbitMQ và tiêu thụ 3 hàng đợi độc lập (Decoupled Queues)
    try {
      this.amqpConnection = await amqp.connect(this.config.rabbitMqUrl);
      this.amqpChannel = await this.amqpConnection.createChannel();

      // Cấu hình prefetch để xử lý song song nhiều bản tin
      await this.amqpChannel.prefetch(20);

      // Kênh 1: Email Consumer
      await this.setupEmailConsumer();

      // Kênh 2: Telegram Consumer
      await this.setupTelegramConsumer();

      // Kênh 3: Web Realtime Consumer
      await this.setupWebConsumer();

      console.log('[Notify] Dịch vụ thông báo đa kênh đã sẵn sàng tiêu thụ các hàng đợi.');
    } catch (err: any) {
      console.warn(`[Notify] Chưa thể kết nối RabbitMQ (${err.message}), hoạt động ở chế độ trực tiếp.`);
    }
  }

  // --- KÊNH 1: EMAIL (MailHog) ---
  public async handleEmailNotification(alert: AlertRaisedPayload): Promise<boolean> {
    const dispatchedAt = new Date().toISOString();
    const latencyMs = new Date(dispatchedAt).getTime() - new Date(alert.receivedAt).getTime();

    try {
      if (this.mailTransport) {
        await this.mailTransport.sendMail({
          from: '"Hệ Thống Kho Lạnh" <alert@coldchain.local>',
          to: 'technicians@coldchain.local',
          subject: `[CẢNH BÁO ${alert.severity}] Cảm biến ${alert.sensorCode} vượt ngưỡng!`,
          text: `Cảm biến: ${alert.sensorCode}\nLoại vi phạm: ${alert.alertType}\nGiá trị đo: ${alert.triggerValue}\nNgưỡng: ${alert.thresholdValue}\nThời điểm nhận: ${alert.receivedAt}\nThời điểm phát: ${dispatchedAt}`,
        });
      }

      this.stats.emailSent++;
      this.recordLatencyLog(alert, 'EMAIL', dispatchedAt, latencyMs, 'SENT');
      await this.recordNotificationDb(alert.alertId, NotificationChannel.EMAIL, 'technicians@coldchain.local', 'SENT', dispatchedAt);
      return true;
    } catch (err: any) {
      console.error('[Notify] Lỗi gửi Email:', err.message);
      this.recordLatencyLog(alert, 'EMAIL', dispatchedAt, latencyMs, 'FAILED');
      return false;
    }
  }

  // --- KÊNH 2: TELEGRAM BOT ---
  public async handleTelegramNotification(alert: AlertRaisedPayload, retryCount: number = 0): Promise<boolean> {
    const dispatchedAt = new Date().toISOString();
    const latencyMs = new Date(dispatchedAt).getTime() - new Date(alert.receivedAt).getTime();

    // Kiểm tra mô phỏng sự cố Telegram
    if (this.config.telegramShouldFail) {
      this.stats.telegramFailed++;
      this.recordLatencyLog(alert, 'TELEGRAM', dispatchedAt, latencyMs, 'FAILED');
      await this.recordNotificationDb(
        alert.alertId,
        NotificationChannel.TELEGRAM,
        'telegram_group',
        'FAILED',
        dispatchedAt,
        retryCount,
        'Telegram Bot API Error: Connection timeout'
      );
      throw new Error('Telegram Bot API Error: Connection timeout');
    }

    // Mô phỏng gửi thành công qua Telegram
    this.stats.telegramSent++;
    this.recordLatencyLog(alert, 'TELEGRAM', dispatchedAt, latencyMs, 'SENT');
    await this.recordNotificationDb(alert.alertId, NotificationChannel.TELEGRAM, 'telegram_group', 'SENT', dispatchedAt);
    return true;
  }

  // --- KÊNH 3: WEB REALTIME (WebSocket) ---
  public async handleWebNotification(alert: AlertRaisedPayload): Promise<boolean> {
    const dispatchedAt = new Date().toISOString();
    const latencyMs = new Date(dispatchedAt).getTime() - new Date(alert.receivedAt).getTime();

    if (this.wss) {
      const payload = JSON.stringify({
        type: 'ALERT_RAISED',
        data: alert,
        dispatchedAt,
        latencyMs,
      });

      this.wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(payload);
        }
      });
    }

    this.stats.webBroadcasted++;
    this.recordLatencyLog(alert, 'WEB', dispatchedAt, latencyMs, 'SENT');
    await this.recordNotificationDb(alert.alertId, NotificationChannel.WEB, 'web_dashboard', 'SENT', dispatchedAt);
    return true;
  }

  private async setupEmailConsumer(): Promise<void> {
    await this.amqpChannel.consume(MQ_QUEUES.NOTIFY_EMAIL, async (msg: amqp.ConsumeMessage | null) => {
      if (!msg) return;
      try {
        const event = JSON.parse(msg.content.toString());
        await this.handleEmailNotification(event.data);
        this.amqpChannel.ack(msg);
      } catch (e) {
        this.amqpChannel.nack(msg, false, false);
      }
    });
  }

  private async setupTelegramConsumer(): Promise<void> {
    await this.amqpChannel.consume(MQ_QUEUES.NOTIFY_TELEGRAM, async (msg: amqp.ConsumeMessage | null) => {
      if (!msg) return;
      const headers = msg.properties.headers || {};
      const retryCount = (headers['x-retry-count'] || 0) as number;

      try {
        const event = JSON.parse(msg.content.toString());
        await this.handleTelegramNotification(event.data, retryCount);
        this.amqpChannel.ack(msg);
      } catch (err: any) {
        if (retryCount < 3) {
          // Thử lại với exponential backoff (1s, 2s, 4s)
          const delayMs = Math.pow(2, retryCount) * 1000;
          setTimeout(() => {
            if (this.amqpChannel) {
              this.amqpChannel.publish(
                MQ_EXCHANGES.EVENTS,
                msg.fields.routingKey,
                msg.content,
                { headers: { ...headers, 'x-retry-count': retryCount + 1 } }
              );
            }
          }, delayMs);
          this.amqpChannel.ack(msg); // Ack bản tin cũ, bản tin mới phát lại với header tăng
        } else {
          // Vượt quá 3 lần thử -> Đưa vào Dead-Letter Queue (DLQ)
          this.stats.dlqCount++;
          this.amqpChannel.nack(msg, false, false);
        }
      }
    });
  }

  private async setupWebConsumer(): Promise<void> {
    await this.amqpChannel.consume(MQ_QUEUES.NOTIFY_WEB, async (msg: amqp.ConsumeMessage | null) => {
      if (!msg) return;
      try {
        const event = JSON.parse(msg.content.toString());
        await this.handleWebNotification(event.data);
        this.amqpChannel.ack(msg);
      } catch (e) {
        this.amqpChannel.nack(msg, false, false);
      }
    });
  }

  private recordLatencyLog(
    alert: AlertRaisedPayload,
    channel: string,
    dispatchedAt: string,
    latencyMs: number,
    status: 'SENT' | 'FAILED' | 'RETRY'
  ): void {
    this.latencyLogs.push({
      alertId: alert.alertId,
      sensorId: alert.sensorId,
      channel,
      measuredAt: alert.measuredAt,
      receivedAt: alert.receivedAt,
      raisedAt: alert.raisedAt,
      dispatchedAt,
      latencyMs,
      status,
    });
  }

  private async recordNotificationDb(
    alertId: string,
    channel: string,
    recipient: string,
    status: string,
    dispatchedAt: string,
    retryCount: number = 0,
    errorMessage?: string
  ): Promise<void> {
    try {
      await this.config.dbPool.query(`
        INSERT INTO notifications (id, alert_id, channel, recipient, status, retry_count, dispatched_at, sent_at, error_message)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);
      `, [
        crypto.randomUUID(),
        alertId,
        channel,
        recipient,
        status,
        retryCount,
        dispatchedAt,
        status === 'SENT' ? dispatchedAt : null,
        errorMessage || null,
      ]);
    } catch (e) {}
  }

  public setTelegramFailure(shouldFail: boolean): void {
    this.config.telegramShouldFail = shouldFail;
  }

  public async stop(): Promise<void> {
    this.isRunning = false;
    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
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
