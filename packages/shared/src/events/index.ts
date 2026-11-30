import { AlertType, AlertSeverity, AlertStatus } from '../constants';

export interface BaseEvent<T = any> {
  eventId: string;
  eventType: string;
  timestamp: string; // ISO 8601 UTC
  data: T;
}

export interface ReadingReceivedPayload {
  sensorId: string;
  gatewayId?: string;
  measuredAt: string; // ISO 8601 UTC
  receivedAt: string; // ISO 8601 UTC
  temperature: number;
  humidity: number;
  isBackfill: boolean;
}

export type ReadingReceivedEvent = BaseEvent<ReadingReceivedPayload>;

export interface AlertRaisedPayload {
  alertId: string;
  sensorId: string;
  sensorCode: string;
  alertType: AlertType;
  severity: AlertSeverity;
  status: AlertStatus;
  triggerValue: number;
  thresholdValue: number;
  measuredAt: string;
  receivedAt: string;
  raisedAt: string;
}

export type AlertRaisedEvent = BaseEvent<AlertRaisedPayload>;

export interface AlertEscalatedPayload {
  alertId: string;
  sensorId: string;
  escalationLevel: number;
  unacknowledgedMinutes: number;
  notifiedRole: string;
}

export type AlertEscalatedEvent = BaseEvent<AlertEscalatedPayload>;

export interface ThresholdUpdatedPayload {
  sensorId: string;
  version: number;
  tempMin: number;
  tempMax: number;
  humidityMin: number;
  humidityMax: number;
  gracePeriodSeconds: number;
  hysteresis: number;
  updatedBy?: string;
}

export type ThresholdUpdatedEvent = BaseEvent<ThresholdUpdatedPayload>;

export interface ReportExportRequestedPayload {
  jobId: string;
  reportType: 'DAILY_SUMMARY' | 'MONTHLY_SUMMARY';
  format: 'PDF' | 'CSV';
  period: string; // YYYY-MM or YYYY-MM-DD
  sensorIds?: string[];
  requestedBy: string;
}

export type ReportExportRequestedEvent = BaseEvent<ReportExportRequestedPayload>;
