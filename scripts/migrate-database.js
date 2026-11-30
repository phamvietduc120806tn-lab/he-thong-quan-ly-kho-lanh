const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function runMigration() {
  console.log('====================================================');
  console.log('   TIỆN ÍCH KHỞI TẠO & ĐỒNG BỘ CƠ SỞ DỮ LIỆU');
  console.log('   (Hỗ trợ Local TimescaleDB / Docker & Supabase Cloud)');
  console.log('====================================================\n');

  const connectionString = process.env.DATABASE_URL;
  const isSsl = process.env.DB_SSL === 'true' || (connectionString && !connectionString.includes('localhost'));

  const pool = connectionString
    ? new Pool({
        connectionString,
        ssl: isSsl ? { rejectUnauthorized: false } : undefined,
      })
    : new Pool({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        user: process.env.DB_USER || 'coldchain_app',
        password: process.env.DB_PASSWORD || 'coldchain_db_secret',
        database: process.env.DB_NAME || 'coldchain_db',
        ssl: isSsl ? { rejectUnauthorized: false } : undefined,
      });

  try {
    console.log('[1/4] Đang kiểm tra kết nối CSDL...');
    const client = await pool.connect();
    const versionRes = await client.query('SELECT version();');
    console.log('✓ Kết nối CSDL thành công!');
    console.log(`  Thông tin: ${versionRes.rows[0].version}\n`);

    console.log('[2/4] Đang khởi tạo lược đồ dữ liệu (01_schema.sql)...');
    const schemaSql = fs.readFileSync(
      path.resolve(__dirname, '../infra/timescaledb/init/01_schema.sql'),
      'utf8'
    );
    await client.query(schemaSql);
    console.log('✓ Khởi tạo bảng, hypertable/view và phân quyền thành công!\n');

    console.log('[3/4] Đang nạp dữ liệu mẫu ban đầu (02_seed.sql)...');
    const seedSql = fs.readFileSync(
      path.resolve(__dirname, '../infra/timescaledb/init/02_seed.sql'),
      'utf8'
    );
    await client.query(seedSql);
    console.log('✓ Nạp dữ liệu mẫu (100 cảm biến, 4 gateway, tài khoản) thành công!\n');

    console.log('[4/4] Thống kê kiểm tra sau khởi tạo:');
    const usersCount = await client.query('SELECT COUNT(*) FROM users;');
    const gatewaysCount = await client.query('SELECT COUNT(*) FROM gateways;');
    const sensorsCount = await client.query('SELECT COUNT(*) FROM sensors;');
    const thresholdsCount = await client.query('SELECT COUNT(*) FROM thresholds;');

    console.log(`  - Người dùng (users):       ${usersCount.rows[0].count}`);
    console.log(`  - Trạm Gateway (gateways):  ${gatewaysCount.rows[0].count}`);
    console.log(`  - Cảm biến (sensors):       ${sensorsCount.rows[0].count}`);
    console.log(`  - Cấu hình ngưỡng:          ${thresholdsCount.rows[0].count}\n`);

    client.release();
    console.log('🎉 ĐỒNG BỘ CSDL HOÀN TẤT VÀ SẴN SÀNG SỬ DỤNG!');
  } catch (err) {
    console.error('❌ Lỗi khi khởi tạo/đồng bộ CSDL:');
    console.error(err.message);
    if (err.message.includes('password authentication failed') || err.message.includes('getaddrinfo')) {
      console.error('\n👉 Gợi ý: Hãy kiểm tra lại chuỗi DATABASE_URL hoặc mật khẩu trong file .env');
    }
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runMigration();
