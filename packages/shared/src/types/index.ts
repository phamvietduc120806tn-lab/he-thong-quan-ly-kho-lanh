import { UserRole, SensorType, SensorStatus, AlertType, AlertSeverity, AlertStatus } from '../constants';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  telegramChatId?: string;
  isActive: boolean;
  createdAt: string;
}

export interface Gateway {
  id: string;
  code: string;
  name: string;
  location: string;
  ipAddress?: string;
  status: 'ONLINE' | 'OFFLINE' | 'WARNING';
  lastHeartbeat?: string;
  createdAt: string;
}

export interface Sensor {
  id: string;
  gatewayId?: string;
  code: string;
  name: string;
  type: SensorType;
  status: SensorStatus;
  calibrationDueDate?: string;
  lastReadingAt?: string;
  createdAt: string;
}

export interface Reading {
  sensorId: string;
  measuredAt: string; // ISO 8601 UTC
  temperature: number;
  humidity: number;
  receivedAt: string; // ISO 8601 UTC
  isBackfill: boolean;
}

export interface Threshold {
  id: string;
  sensorId: string;
  version: number;
  tempMin: number;
  tempMax: number;
  humidityMin: number;
  humidityMax: number;
  gracePeriodSeconds: number;
  hysteresis: number;
  isActive: boolean;
  effectiveFrom: string;
  createdBy?: string;
  createdAt: string;
}

export interface Alert {
  id: string;
  sensorId: string;
  alertType: AlertType;
  severity: AlertSeverity;
  status: AlertStatus;
  triggerValue: number;
  thresholdValue: number;
  raisedAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  isEscalated: boolean;
  escalatedAt?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  userId?: string;
  action: string;
  entityName: string;
  entityId: string;
  oldValues?: Record<string, any>;
  newValues?: Record<string, any>;
  ipAddress?: string;
  createdAt: string;
}
