// @ts-ignore
const { DatabaseSync } = require('node:sqlite');
import * as path from 'node:path';
import * as fs from 'node:fs';

export interface BufferedReading {
  message_id: string;
  sensor_id: string;
  gateway_id: string;
  measured_at: string;
  temperature: number;
  humidity: number;
  is_backfill: number;
  status: 'PENDING' | 'ACKED';
  created_at: string;
}

export class SQLiteBuffer {
  private db: any;

  constructor(dbPath: string = ':memory:') {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.db = new DatabaseSync(dbPath);
    this.init();
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS buffered_readings (
        message_id TEXT PRIMARY KEY,
        sensor_id TEXT NOT NULL,
        gateway_id TEXT NOT NULL,
        measured_at TEXT NOT NULL,
        temperature REAL NOT NULL,
        humidity REAL NOT NULL,
        is_backfill INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_buf_status ON buffered_readings (status, measured_at DESC);
    `);
  }

  saveReading(reading: {
    messageId: string;
    sensorId: string;
    gatewayId: string;
    measuredAt: string;
    temperature: number;
    humidity: number;
    isBackfill?: boolean;
  }): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO buffered_readings 
        (message_id, sensor_id, gateway_id, measured_at, temperature, humidity, is_backfill, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
    `);
    stmt.run(
      reading.messageId,
      reading.sensorId,
      reading.gatewayId,
      reading.measuredAt,
      reading.temperature,
      reading.humidity,
      reading.isBackfill ? 1 : 0,
      new Date().toISOString()
    );
  }

  acknowledge(messageId: string): void {
    const stmt = this.db.prepare(`
      DELETE FROM buffered_readings WHERE message_id = ?
    `);
    stmt.run(messageId);
  }

  getPendingReadings(limit: number = 100): BufferedReading[] {
    // Ưu tiên mẫu mới nhất trước (ORDER BY measured_at DESC)
    const stmt = this.db.prepare(`
      SELECT * FROM buffered_readings 
      WHERE status = 'PENDING' 
      ORDER BY measured_at DESC 
      LIMIT ?
    `);
    return stmt.all(limit) as BufferedReading[];
  }

  getPendingCount(): number {
    const stmt = this.db.prepare(`SELECT COUNT(*) as count FROM buffered_readings WHERE status = 'PENDING'`);
    const res = stmt.get() as { count: number };
    return res ? res.count : 0;
  }

  getAllCount(): number {
    const stmt = this.db.prepare(`SELECT COUNT(*) as count FROM buffered_readings`);
    const res = stmt.get() as { count: number };
    return res ? res.count : 0;
  }

  close(): void {
    this.db.close();
  }
}
