import * as dotenv from 'dotenv';
import * as path from 'node:path';
import { Pool } from 'pg';
import { IngestService } from './ingest.service';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export * from './ingest.service';

export async function run() {
  const mqttHost = process.env.MQTT_HOST || 'localhost';
  const mqttPort = process.env.MQTT_PORT || '1883';
  const mqttUrl = `mqtt://${mqttHost}:${mqttPort}`;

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
        idleTimeoutMillis: 30000,
      })
    : new Pool({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        user: process.env.DB_USER || 'coldchain_app',
        password: process.env.DB_PASSWORD || 'coldchain_db_secret',
        database: process.env.DB_NAME || 'coldchain_db',
        ssl: sslConfig,
        max: 20,
        idleTimeoutMillis: 30000,
      });

  console.log('[Ingest] Khởi động dịch vụ thu thập số đo kho lạnh...');
  const ingest = new IngestService({
    mqttUrl,
    rabbitMqUrl,
    dbPool,
  });

  await ingest.start();

  const shutdown = async () => {
    console.log('[Ingest] Đang dừng dịch vụ ingest...');
    await ingest.stop();
    await dbPool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  run().catch(console.error);
}
