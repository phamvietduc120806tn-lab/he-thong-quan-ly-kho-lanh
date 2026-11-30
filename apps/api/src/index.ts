import * as dotenv from 'dotenv';
import * as path from 'node:path';
import { Pool } from 'pg';
import * as amqp from 'amqplib';
import { createApp } from './app';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export * from './auth';
export * from './openapi';
export * from './app';

export async function run() {
  const port = parseInt(process.env.API_PORT || '3000', 10);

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

  let amqpChannel: any = null;
  try {
    const rabbitMqUser = process.env.RABBITMQ_USER || 'coldchain_admin';
    const rabbitMqPass = process.env.RABBITMQ_PASS || 'coldchain_secret_pass';
    const rabbitMqHost = process.env.RABBITMQ_HOST || 'localhost';
    const rabbitMqPort = process.env.RABBITMQ_PORT || '5672';
    const rabbitMqUrl = `amqp://${rabbitMqUser}:${rabbitMqPass}@${rabbitMqHost}:${rabbitMqPort}`;

    const amqpConnection = await amqp.connect(rabbitMqUrl);
    amqpChannel = await amqpConnection.createChannel();
  } catch (e: any) {
    console.warn('[API] Chưa thể kết nối RabbitMQ, phát sự kiện bị vô hiệu hóa.');
  }

  const app = createApp({ dbPool, amqpChannel });

  const server = app.listen(port, () => {
    console.log(`[API] Cold chain REST API đang chạy tại http://localhost:${port}`);
    console.log(`[API] Tài liệu OpenAPI: http://localhost:${port}/api/docs`);
  });

  const shutdown = async () => {
    console.log('[API] Đang tắt API server...');
    server.close();
    await dbPool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  run().catch(console.error);
}
