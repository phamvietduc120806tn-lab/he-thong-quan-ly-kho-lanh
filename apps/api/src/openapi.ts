export const openApiSpec = {
  openapi: '3.0.0',
  info: {
    title: 'Hệ Thống Giám Sát Kho Lạnh REST API',
    version: '1.0.0',
    description: 'API Quản trị hệ thống giám sát nhiệt độ, độ ẩm kho lạnh, quản lý cảm biến, ngưỡng, cảnh báo và nhật ký kiểm toán.',
  },
  servers: [
    {
      url: 'http://localhost:3000/api/v1',
      description: 'Máy chủ cục bộ',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/auth/login': {
      post: {
        summary: 'Đăng nhập hệ thống',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string', example: 'admin@coldchain.local' },
                  password: { type: 'string', example: 'Password123!' },
                },
                required: ['email', 'password'],
              },
            },
          },
        },
        responses: {
          200: { description: 'Đăng nhập thành công, trả về JWT access token' },
          401: { description: 'Sai tài khoản hoặc mật khẩu' },
        },
      },
    },
    '/sensors': {
      get: {
        summary: 'Lấy danh sách toàn bộ cảm biến kèm số đo mới nhất',
        responses: { 200: { description: 'Danh sách cảm biến' } },
      },
    },
    '/sensors/calibration-due': {
      get: {
        summary: 'Lấy danh sách cảm biến đến hạn hoặc sắp đến hạn hiệu chuẩn (trong 30 ngày)',
        responses: { 200: { description: 'Danh sách cảm biến cần hiệu chuẩn' } },
      },
    },
    '/sensors/{id}/readings': {
      get: {
        summary: 'Truy vấn chuỗi thời gian số đo của cảm biến',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date-time' } },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date-time' } },
        ],
        responses: { 200: { description: 'Chuỗi thời gian số đo' } },
      },
    },
    '/sensors/{sensorId}/threshold': {
      put: {
        summary: 'Cập nhật cấu hình ngưỡng giám sát (Yêu cầu ADMIN hoặc MANAGER)',
        parameters: [
          { name: 'sensorId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  tempMin: { type: 'number', example: -25.0 },
                  tempMax: { type: 'number', example: -18.0 },
                  humidityMin: { type: 'number', example: 40.0 },
                  humidityMax: { type: 'number', example: 80.0 },
                  gracePeriodSeconds: { type: 'integer', example: 30 },
                  hysteresis: { type: 'number', example: 0.5 },
                  reason: { type: 'string', example: 'Cập nhật quy chuẩn bảo quản mới' },
                },
                required: ['tempMin', 'tempMax', 'humidityMin', 'humidityMax'],
              },
            },
          },
        },
        responses: {
          200: { description: 'Cập nhật thành công và đã ghi nhật ký kiểm toán' },
          403: { description: 'Từ chối quyền truy cập (Technician không được sửa)' },
        },
      },
    },
    '/alerts': {
      get: {
        summary: 'Danh sách cảnh báo (lọc theo status, severity)',
        responses: { 200: { description: 'Danh sách cảnh báo' } },
      },
    },
    '/alerts/{id}/acknowledge': {
      post: {
        summary: 'Xác nhận tiếp nhận cảnh báo kèm ghi chú',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { note: { type: 'string', example: 'Đang kiểm tra kho đông' } },
                required: ['note'],
              },
            },
          },
        },
        responses: { 200: { description: 'Xác nhận thành công' } },
      },
    },
    '/alerts/{id}/resolve': {
      post: {
        summary: 'Giải quyết / đóng sự cố cảnh báo kèm ghi chú',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { note: { type: 'string', example: 'Nhiệt độ đã về mức an toàn' } },
                required: ['note'],
              },
            },
          },
        },
        responses: { 200: { description: 'Giải quyết cảnh báo thành công' } },
      },
    },
    '/audit-logs': {
      get: {
        summary: 'Truy vấn nhật ký kiểm toán (Yêu cầu ADMIN hoặc MANAGER)',
        responses: { 200: { description: 'Danh sách nhật ký kiểm toán' } },
      },
    },
  },
};
