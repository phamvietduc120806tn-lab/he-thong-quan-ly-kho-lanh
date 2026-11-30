export enum UserRole {
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  TECHNICIAN = 'TECHNICIAN',
}

export enum SensorType {
  TEMPERATURE = 'TEMPERATURE',
  HUMIDITY = 'HUMIDITY',
  COMBO = 'COMBO',
}

export enum SensorStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  LOST_SIGNAL = 'LOST_SIGNAL',
}

export enum AlertType {
  TEMP_HIGH = 'TEMP_HIGH',
  TEMP_LOW = 'TEMP_LOW',
  HUMIDITY_HIGH = 'HUMIDITY_HIGH',
  HUMIDITY_LOW = 'HUMIDITY_LOW',
  SIGNAL_LOST = 'SIGNAL_LOST',
}

export enum AlertSeverity {
  WARNING = 'WARNING',
  CRITICAL = 'CRITICAL',
}

export enum AlertStatus {
  OPEN = 'OPEN',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  RESOLVED = 'RESOLVED',
}

export enum NotificationChannel {
  EMAIL = 'EMAIL',
  TELEGRAM = 'TELEGRAM',
  WEB = 'WEB',
}

export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
}

export const MQ_EXCHANGES = {
  EVENTS: 'coldchain.events',
  DLX: 'coldchain.dlx',
};

export const MQ_ROUTING_KEYS = {
  READING_RECEIVED: 'reading.received',
  ALERT_RAISED: 'alert.raised',
  ALERT_ESCALATED: 'alert.escalated',
  ALERT_RESOLVED: 'alert.resolved',
  ALERT_ACKNOWLEDGED: 'alert.acknowledged',
  THRESHOLD_UPDATED: 'threshold.updated',
  REPORT_EXPORT_REQUESTED: 'report.export.requested',
};

export const MQ_QUEUES = {
  ALERT_READING: 'q.alert.reading-received',
  NOTIFY_EMAIL: 'q.notify.email',
  NOTIFY_TELEGRAM: 'q.notify.telegram',
  NOTIFY_WEB: 'q.notify.web',
  ALERT_THRESHOLD: 'q.alert.threshold-updated',
  REPORT_EXPORT: 'q.report.export-jobs',
  DLQ: 'q.coldchain.dlq',
};

export const MQTT_TOPICS = {
  DATA: (sensorId: string) => `sensors/${sensorId}/data`,
  HEARTBEAT: (gatewayId: string) => `gateways/${gatewayId}/heartbeat`,
  ACK: (sensorId: string) => `sensors/${sensorId}/ack`,
  SHARED_DATA_SUBSCRIPTION: '$share/ingest_workers/sensors/+/data',
  ALL_DATA_WILDCARD: 'sensors/+/data',
};
