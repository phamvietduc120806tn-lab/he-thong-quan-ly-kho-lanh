import * as amqp from 'amqplib';
import { Pool } from 'pg';
import { MQ_EXCHANGES, MQ_QUEUES, ReportExportRequestedPayload } from '@coldchain/shared';
import { ReportGenerator, ReportSummaryRow } from './report-generator';

export interface ReportWorkerConfig {
  rabbitMqUrl: string;
  dbPool: Pool;
  outputDir?: string;
}

export class ReportWorker {
  private config: ReportWorkerConfig;
  private amqpConnection: any = null;
  private amqpChannel: any = null;
  private generator: ReportGenerator;
  private isRunning: boolean = false;

  public stats = {
    jobsProcessed: 0,
    csvGenerated: 0,
    pdfGenerated: 0,
  };

  constructor(config: ReportWorkerConfig) {
    this.config = config;
    this.generator = new ReportGenerator(config.outputDir);
  }

  public async start(): Promise<void> {
    this.isRunning = true;

    try {
      this.amqpConnection = await amqp.connect(this.config.rabbitMqUrl);
      this.amqpChannel = await this.amqpConnection.createChannel();

      // Giới hạn prefetch để đảm bảo tiến trình report không tiêu thụ quá nhiều CPU/RAM
      await this.amqpChannel.prefetch(1);

      await this.amqpChannel.assertQueue(MQ_QUEUES.REPORT_EXPORT, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': MQ_EXCHANGES.DLX,
          'x-dead-letter-routing-key': 'dlx.report.export',
        },
      });

      this.amqpChannel.consume(MQ_QUEUES.REPORT_EXPORT, async (msg: amqp.ConsumeMessage | null) => {
        if (!msg || !this.isRunning) return;
        try {
          const event = JSON.parse(msg.content.toString());
          if (event.data) {
            await this.processExportJob(event.data);
          }
          this.amqpChannel.ack(msg);
        } catch (err: any) {
          console.error('[ReportWorker] Lỗi xử lý báo cáo:', err.message);
          this.amqpChannel.nack(msg, false, false);
        }
      });

      console.log('[ReportWorker] Dịch vụ xuất báo cáo nền đã kết nối RabbitMQ và sẵn sàng.');
    } catch (err: any) {
      console.warn(`[ReportWorker] Chưa thể kết nối RabbitMQ (${err.message}), sẵn sàng ở chế độ thủ công.`);
    }
  }

  public async processExportJob(job: ReportExportRequestedPayload): Promise<{ csvPath?: string; pdfPath?: string }> {
    console.log(`[ReportWorker] Bắt đầu xử lý xuất báo cáo ${job.reportType} (${job.format}) cho kỳ ${job.period}...`);

    // 1. Truy vấn từ Continuous Aggregate hoặc tính toán độc lập
    const rows = await this.fetchAggregateData(job.period, job.sensorIds);

    let csvPath: string | undefined;
    let pdfPath: string | undefined;

    if (job.format === 'CSV' || (job.format as string) === 'ALL') {
      csvPath = this.generator.generateCsv(job.period, rows);
      this.stats.csvGenerated++;
      console.log(`[ReportWorker] Đã sinh tệp CSV: ${csvPath}`);
    }

    if (job.format === 'PDF' || (job.format as string) === 'ALL') {
      pdfPath = this.generator.generatePdf(job.period, rows);
      this.stats.pdfGenerated++;
      console.log(`[ReportWorker] Đã sinh tệp PDF: ${pdfPath}`);
    }

    this.stats.jobsProcessed++;
    return { csvPath, pdfPath };
  }

  public async fetchAggregateData(period: string, sensorIds?: string[]): Promise<ReportSummaryRow[]> {
    try {
      let query = `
        SELECT 
          d.sensor_id AS "sensorId",
          s.code AS "sensorCode",
          d.bucket_day::text AS "bucketPeriod",
          d.min_temp::float AS "minTemp",
          d.max_temp::float AS "maxTemp",
          d.avg_temp::float AS "avgTemp",
          d.min_hum::float AS "minHum",
          d.max_hum::float AS "maxHum",
          d.avg_hum::float AS "avgHum",
          d.sample_count AS "sampleCount",
          d.missing_ratio_pct::float AS "missingRatioPct",
          d.excursion_seconds AS "excursionSeconds"
        FROM readings_daily_summary d
        JOIN sensors s ON s.id = d.sensor_id
        WHERE d.bucket_day >= $1::date AND d.bucket_day < ($1::date + INTERVAL '1 month')
      `;
      const params: any[] = [period.length === 7 ? `${period}-01` : period];

      if (sensorIds && sensorIds.length > 0) {
        query += ` AND d.sensor_id = ANY($2)`;
        params.push(sensorIds);
      }

      query += ` ORDER BY d.bucket_day ASC, s.code ASC;`;

      const result = await this.config.dbPool.query(query, params);
      return result.rows;
    } catch (err: any) {
      // Fallback nếu continuous aggregate chưa được refresh
      console.warn(`[ReportWorker] Truy vấn CSDL báo cáo fallback: ${err.message}`);
      return [];
    }
  }

  public async stop(): Promise<void> {
    this.isRunning = false;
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
