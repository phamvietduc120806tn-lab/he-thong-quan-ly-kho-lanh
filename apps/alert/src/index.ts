import * as dotenv from 'dotenv';
import * as path from 'node:path';
import { Pool } from 'pg';
import { AlertService } from './alert.service';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export * from './rule-engine';
export * from './alert.service';

export async function run() {
  const rabbitMqUser = process.env.RABBITMQ_USER || 'coldchain_admin';
  const rabbitMqPass = process.env.RABBITMQ_PASS || 'coldchain_secret_pass';
  const rabbitMqHost = process.env.RABBITMQ_HOST || 'localhost';
  const rabbitMqPort = process.env.RABBITMQ_PORT || '5672';
  const rabbitMqUrl = `amqp://${rabbitMqUser}:${rabbitMqPass}@${rabbitMqHost}:${rabbitMqPort}`;

  const sslConfig =
    process.env.DB_SSL === 'true' ||
    (Boolean(process.env.DATABASE_URL) && !process.env.DATABASE_URL?.includes('localhost'))
      ? { rejectUnauthorized: false }
      : undefined;

  const dbPool = process.env.DATABASE_URL
    ? new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: sslConfig,
        max: 20,
      })
    : new Pool({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        user: process.env.DB_USER || 'coldchain_app',
        password: process.env.DB_PASSWORD || 'coldchain_db_secret',
        database: process.env.DB_NAME || 'coldchain_db',
        ssl: sslConfig,
        max: 20,
      });

  console.log('[Alert] Khởi động dịch vụ đánh giá quy tắc cảnh báo...');
  const alertService = new AlertService({
    rabbitMqUrl,
    dbPool,
  });

  await alertService.start();

  const shutdown = async () => {
    console.log('[Alert] Đang dừng dịch vụ Alert...');
    await alertService.stop();
    await dbPool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  run().catch(console.error);
}
