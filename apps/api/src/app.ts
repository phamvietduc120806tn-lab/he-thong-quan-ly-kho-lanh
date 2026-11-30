import express, { Request, Response } from 'express';
import cors from 'cors';
import { Pool, PoolClient } from 'pg';
import { UserRole, MQ_EXCHANGES, MQ_ROUTING_KEYS, ThresholdUpdatedEvent } from '@coldchain/shared';
import { authenticate, requireRoles, generateToken, verifyPassword, AuthenticatedRequest } from './auth';
import { openApiSpec } from './openapi';
import * as crypto from 'node:crypto';

export interface AppOptions {
  dbPool: Pool;
  amqpChannel?: any;
}

export function createApp(options: AppOptions) {
  const app = express();
  const { dbPool, amqpChannel } = options;

  app.use(cors());
  app.use(express.json());

  // --------------------------------------------------------------------------
  // OPENAPI DOCUMENTATION
  // --------------------------------------------------------------------------
  app.get('/api/v1/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });

  app.get('/api/docs', (_req, res) => {
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Coldchain API Docs</title>
        <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.11.0/swagger-ui.css" />
      </head>
      <body>
        <div id="swagger-ui"></div>
        <script src="https://unpkg.com/swagger-ui-dist@5.11.0/swagger-ui-bundle.js"></script>
        <script>
          SwaggerUIBundle({ url: '/api/v1/openapi.json', dom_id: '#swagger-ui' });
        </script>
      </body>
      </html>
    `);
  });

  // --------------------------------------------------------------------------
  // AUTH ROUTES
  // --------------------------------------------------------------------------
  app.post('/api/v1/auth/login', async (req: Request, res: Response) => {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ success: false, error: 'Bad Request', message: 'Email và mật khẩu là bắt buộc' });
      return;
    }

    try {
      const result = await dbPool.query('SELECT * FROM users WHERE email = $1', [email]);
      const user = result.rows[0];

      if (!user || !verifyPassword(password, user.password_hash)) {
        res.status(401).json({ success: false, error: 'Unauthorized', message: 'Email hoặc mật khẩu không chính xác' });
        return;
      }

      const authUser = {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role as UserRole,
      };

      const accessToken = generateToken(authUser);
      res.json({
        success: true,
        data: {
          accessToken,
          expiresIn: 86400,
          user: authUser,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: 'Internal Server Error', message: err.message });
    }
  });

  app.get('/api/v1/auth/me', authenticate, (req: AuthenticatedRequest, res: Response) => {
    res.json({ success: true, data: req.user });
  });

  // --------------------------------------------------------------------------
  // SENSORS & TIME-SERIES & CALIBRATION ROUTES
  // --------------------------------------------------------------------------
  app.get('/api/v1/sensors', authenticate, async (_req, res) => {
    try {
      const q = `
        SELECT s.*, 
               t.temp_min as "tempMin", t.temp_max as "tempMax",
               t.humidity_min as "humidityMin", t.humidity_max as "humidityMax",
               t.version as "thresholdVersion"
        FROM sensors s
        LEFT JOIN thresholds t ON t.sensor_id = s.id AND t.is_active = TRUE
        ORDER BY s.code ASC;
      `;
      const result = await dbPool.query(q);
      res.json({ success: true, data: result.rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: 'Internal Server Error', message: err.message });
    }
  });

  // Cảnh báo cảm biến sắp đến hạn hoặc quá hạn hiệu chuẩn (trong vòng 30 ngày)
  app.get('/api/v1/sensors/calibration-due', authenticate, async (_req, res) => {
    try {
      const q = `
        SELECT id, code, name, calibration_due_date as "calibrationDueDate", status,
               EXTRACT(DAY FROM (calibration_due_date - NOW())) as "daysRemaining"
        FROM sensors
        WHERE calibration_due_date <= (NOW() + INTERVAL '30 days')
        ORDER BY calibration_due_date ASC;
      `;
      const result = await dbPool.query(q);
      res.json({ success: true, data: result.rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: 'Internal Server Error', message: err.message });
    }
  });

  // Truy vấn chuỗi thời gian số đo
  app.get('/api/v1/sensors/:id/readings', authenticate, async (req, res) => {
    const { id } = req.params;
    const from = req.query.from as string || new Date(Date.now() - 24 * 3600000).toISOString();
    const to = req.query.to as string || new Date().toISOString();

    try {
      const q = `
        SELECT measured_at as "measuredAt", temperature, humidity, received_at as "receivedAt", is_backfill as "isBackfill"
        FROM readings
        WHERE sensor_id = $1 AND measured_at >= $2 AND measured_at <= $3
        ORDER BY measured_at ASC;
      `;
      const result = await dbPool.query(q, [id, from, to]);
      res.json({ success: true, data: result.rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: 'Internal Server Error', message: err.message });
    }
  });

  // --------------------------------------------------------------------------
  // THRESHOLDS CONFIGURATION (WITH TRANSACTIONAL AUDIT LOGGING)
  // Chỉ ADMIN và MANAGER được phép đổi ngưỡng
  // --------------------------------------------------------------------------
  app.put(
    '/api/v1/sensors/:sensorId/threshold',
    authenticate,
    requireRoles(UserRole.ADMIN, UserRole.MANAGER),
    async (req: AuthenticatedRequest, res: Response) => {
      const { sensorId } = req.params;
      const { tempMin, tempMax, humidityMin, humidityMax, gracePeriodSeconds = 0, hysteresis = 0.5, reason } = req.body;

      if (tempMin === undefined || tempMax === undefined || humidityMin === undefined || humidityMax === undefined) {
        res.status(400).json({ success: false, error: 'Bad Request', message: 'Các tham số ngưỡng nhiệt độ và độ ẩm là bắt buộc' });
        return;
      }

      let client: PoolClient | null = null;
      try {
        client = await dbPool.connect();
        await client.query('BEGIN');

        // 1. Đọc ngưỡng hiện tại đang áp dụng
        const curRes = await client.query(
          `SELECT * FROM thresholds WHERE sensor_id = $1 AND is_active = TRUE FOR UPDATE;`,
          [sensorId]
        );
        const currentThreshold = curRes.rows[0];
        const nextVersion = currentThreshold ? currentThreshold.version + 1 : 1;

        // Vô hiệu hóa ngưỡng cũ nếu có
        if (currentThreshold) {
          await client.query(`UPDATE thresholds SET is_active = FALSE WHERE id = $1;`, [currentThreshold.id]);
        }

        // 2. Chèn ngưỡng phiên bản mới
        const newThresholdId = crypto.randomUUID();
        const insertThresholdQuery = `
          INSERT INTO thresholds (id, sensor_id, version, temp_min, temp_max, humidity_min, humidity_max, grace_period_seconds, hysteresis, is_active, created_by)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, $10)
          RETURNING *;
        `;
        const insertRes = await client.query(insertThresholdQuery, [
          newThresholdId,
          sensorId,
          nextVersion,
          tempMin,
          tempMax,
          humidityMin,
          humidityMax,
          gracePeriodSeconds,
          hysteresis,
          req.user?.id || null,
        ]);

        // 3. BẮT BUỘC: GHI NHẬT KÝ KIỂM TOÁN TRONG CÙNG TRANSACTION
        const oldValues = currentThreshold ? {
          version: currentThreshold.version,
          tempMin: parseFloat(currentThreshold.temp_min),
          tempMax: parseFloat(currentThreshold.temp_max),
          humidityMin: parseFloat(currentThreshold.humidity_min),
          humidityMax: parseFloat(currentThreshold.humidity_max),
        } : null;

        const newValues = {
          version: nextVersion,
          tempMin,
          tempMax,
          humidityMin,
          humidityMax,
          gracePeriodSeconds,
          hysteresis,
          reason,
        };

        const auditQuery = `
          INSERT INTO audit_log (user_id, action, entity_name, entity_id, old_values, new_values, ip_address)
          VALUES ($1, 'UPDATE_THRESHOLD', 'thresholds', $2, $3, $4, $5);
        `;
        await client.query(auditQuery, [
          req.user?.id || null,
          sensorId,
          JSON.stringify(oldValues),
          JSON.stringify(newValues),
          req.ip || '127.0.0.1',
        ]);

        await client.query('COMMIT');

        // 4. Phát sự kiện threshold.updated sang RabbitMQ để Alert Service cập nhật nóng ngay
        if (amqpChannel) {
          const updateEvent: ThresholdUpdatedEvent = {
            eventId: `evt-${crypto.randomUUID()}`,
            eventType: MQ_ROUTING_KEYS.THRESHOLD_UPDATED,
            timestamp: new Date().toISOString(),
            data: {
              sensorId,
              version: nextVersion,
              tempMin,
              tempMax,
              humidityMin,
              humidityMax,
              gracePeriodSeconds,
              hysteresis,
              updatedBy: req.user?.id,
            },
          };
          amqpChannel.publish(
            MQ_EXCHANGES.EVENTS,
            MQ_ROUTING_KEYS.THRESHOLD_UPDATED,
            Buffer.from(JSON.stringify(updateEvent))
          );
        }

        res.json({
          success: true,
          data: insertRes.rows[0],
          message: `Cập nhật cấu hình ngưỡng phiên bản v${nextVersion} thành công và đã ghi nhật ký kiểm toán`,
        });
      } catch (err: any) {
        if (client) await client.query('ROLLBACK');
        res.status(500).json({ success: false, error: 'Internal Server Error', message: err.message });
      } finally {
        if (client) client.release();
      }
    }
  );

  // --------------------------------------------------------------------------
  // ALERTS MANAGEMENT (ACKNOWLEDGE & RESOLVE WITH TRANSACTIONAL AUDIT LOG)
  // --------------------------------------------------------------------------
  app.get('/api/v1/alerts', authenticate, async (req, res) => {
    const { status, severity } = req.query;
    try {
      let q = `SELECT a.*, s.code as "sensorCode", s.name as "sensorName" FROM alerts a JOIN sensors s ON a.sensor_id = s.id WHERE 1=1`;
      const params: any[] = [];

      if (status) {
        params.push(status);
        q += ` AND a.status = $${params.length}`;
      }
      if (severity) {
        params.push(severity);
        q += ` AND a.severity = $${params.length}`;
      }

      q += ` ORDER BY a.raised_at DESC LIMIT 100;`;
      const result = await dbPool.query(q, params);
      res.json({ success: true, data: result.rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: 'Internal Server Error', message: err.message });
    }
  });

  // Xác nhận cảnh báo kèm ghi chú
  app.post('/api/v1/alerts/:id/acknowledge', authenticate, async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const { note } = req.body;

    if (!note) {
      res.status(400).json({ success: false, error: 'Bad Request', message: 'Ghi chú tiếp nhận là bắt buộc' });
      return;
    }

    let client: PoolClient | null = null;
    try {
      client = await dbPool.connect();
      await client.query('BEGIN');

      const alertRes = await client.query('SELECT * FROM alerts WHERE id = $1 FOR UPDATE;', [id]);
      const alert = alertRes.rows[0];

      if (!alert) {
        await client.query('ROLLBACK');
        res.status(404).json({ success: false, error: 'Not Found', message: 'Không tìm thấy cảnh báo' });
        return;
      }

      const now = new Date().toISOString();

      // 1. Cập nhật trạng thái alert
      await client.query(`
        UPDATE alerts
        SET status = 'ACKNOWLEDGED', acknowledged_at = $1, acknowledged_by = $2
        WHERE id = $3;
      `, [now, req.user?.id || null, id]);

      // 2. Ghi nhận hành động vào alert_actions
      await client.query(`
        INSERT INTO alert_actions (alert_id, user_id, action, note)
        VALUES ($1, $2, 'ACKNOWLEDGE', $3);
      `, [id, req.user?.id || null, note]);

      // 3. GHI NHẬT KÝ KIỂM TOÁN TRONG CÙNG TRANSACTION
      await client.query(`
        INSERT INTO audit_log (user_id, action, entity_name, entity_id, old_values, new_values, ip_address)
        VALUES ($1, 'ACKNOWLEDGE_ALERT', 'alerts', $2, $3, $4, $5);
      `, [
        req.user?.id || null,
        id,
        JSON.stringify({ status: alert.status }),
        JSON.stringify({ status: 'ACKNOWLEDGED', note }),
        req.ip || '127.0.0.1',
      ]);

      await client.query('COMMIT');
      res.json({ success: true, message: 'Đã xác nhận tiếp nhận cảnh báo và ghi nhật ký kiểm toán' });
    } catch (err: any) {
      if (client) await client.query('ROLLBACK');
      res.status(500).json({ success: false, error: 'Internal Server Error', message: err.message });
    } finally {
      if (client) client.release();
    }
  });

  // Giải quyết cảnh báo kèm ghi chú
  app.post('/api/v1/alerts/:id/resolve', authenticate, async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const { note } = req.body;

    if (!note) {
      res.status(400).json({ success: false, error: 'Bad Request', message: 'Ghi chú xử lý đóng cảnh báo là bắt buộc' });
      return;
    }

    let client: PoolClient | null = null;
    try {
      client = await dbPool.connect();
      await client.query('BEGIN');

      const alertRes = await client.query('SELECT * FROM alerts WHERE id = $1 FOR UPDATE;', [id]);
      const alert = alertRes.rows[0];

      if (!alert) {
        await client.query('ROLLBACK');
        res.status(404).json({ success: false, error: 'Not Found', message: 'Không tìm thấy cảnh báo' });
        return;
      }

      const now = new Date().toISOString();

      // 1. Cập nhật trạng thái alert
      await client.query(`
        UPDATE alerts
        SET status = 'RESOLVED', resolved_at = $1, resolved_by = $2
        WHERE id = $3;
      `, [now, req.user?.id || null, id]);

      // 2. Ghi nhận hành động vào alert_actions
      await client.query(`
        INSERT INTO alert_actions (alert_id, user_id, action, note)
        VALUES ($1, $2, 'RESOLVE', $3);
      `, [id, req.user?.id || null, note]);

      // 3. GHI NHẬT KÝ KIỂM TOÁN TRONG CÙNG TRANSACTION
      await client.query(`
        INSERT INTO audit_log (user_id, action, entity_name, entity_id, old_values, new_values, ip_address)
        VALUES ($1, 'RESOLVE_ALERT', 'alerts', $2, $3, $4, $5);
      `, [
        req.user?.id || null,
        id,
        JSON.stringify({ status: alert.status }),
        JSON.stringify({ status: 'RESOLVED', note }),
        req.ip || '127.0.0.1',
      ]);

      await client.query('COMMIT');
      res.json({ success: true, message: 'Đã giải quyết đóng cảnh báo và ghi nhật ký kiểm toán' });
    } catch (err: any) {
      if (client) await client.query('ROLLBACK');
      res.status(500).json({ success: false, error: 'Internal Server Error', message: err.message });
    } finally {
      if (client) client.release();
    }
  });

  // --------------------------------------------------------------------------
  // AUDIT LOGS QUERY (YÊU CẦU ADMIN HOẶC MANAGER)
  // --------------------------------------------------------------------------
  app.get('/api/v1/audit-logs', authenticate, requireRoles(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
    const { action, entityName, page = '1', limit = '50' } = req.query;
    const offset = (parseInt(page as string, 10) - 1) * parseInt(limit as string, 10);

    try {
      let q = `
        SELECT a.*, u.full_name as "userName", u.email as "userEmail"
        FROM audit_log a
        LEFT JOIN users u ON a.user_id = u.id
        WHERE 1=1
      `;
      const params: any[] = [];

      if (action) {
        params.push(action);
        q += ` AND a.action = $${params.length}`;
      }
      if (entityName) {
        params.push(entityName);
        q += ` AND a.entity_name = $${params.length}`;
      }

      q += ` ORDER BY a.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2};`;
      params.push(parseInt(limit as string, 10), offset);

      const result = await dbPool.query(q, params);
      res.json({ success: true, data: result.rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: 'Internal Server Error', message: err.message });
    }
  });

  return app;
}
