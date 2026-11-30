export type UserRole = 'ADMIN' | 'MANAGER' | 'TECHNICIAN';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface SensorItem {
  id: string;
  code: string;
  name: string;
  zone: string;
  temperature: number;
  humidity: number;
  status: 'ACTIVE' | 'WARNING' | 'CRITICAL' | 'LOST_SIGNAL';
  tempMin: number;
  tempMax: number;
  humidityMin: number;
  humidityMax: number;
  version: number;
  calibrationDueDate: string;
  lastReadingAt: string;
}

export interface AlertItem {
  id: string;
  sensorId: string;
  sensorCode: string;
  zone: string;
  alertType: 'TEMP_HIGH' | 'TEMP_LOW' | 'HUMIDITY_HIGH' | 'HUMIDITY_LOW' | 'SIGNAL_LOST';
  severity: 'WARNING' | 'CRITICAL';
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  triggerValue: number;
  thresholdValue: number;
  raisedAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  note?: string;
  resolvedAt?: string;
}

export interface AuditItem {
  id: number;
  userId?: string;
  userName: string;
  action: string;
  entityName: string;
  entityId: string;
  oldValues?: any;
  newValues?: any;
  ipAddress: string;
  createdAt: string;
}
