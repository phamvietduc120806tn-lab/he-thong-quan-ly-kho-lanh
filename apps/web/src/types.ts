export type UserRole = 'MANAGER' | 'TECHNICIAN' | 'ADMIN';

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
  zoneId?: 'A' | 'B' | 'C';
  zoneName?: string;
  zone?: string;
  temperature: number;
  humidity: number;
  status: 'NORMAL' | 'BREACH' | 'LOST_SIGNAL' | 'ACTIVE' | 'WARNING' | 'CRITICAL';
  tempMin: number;
  tempMax: number;
  humidityMin: number;
  humidityMax: number;
  version: number;
  gateway?: string;
  intervalSec?: number;
  calibrationDate?: string;
  calibrationDueDate: string;
  daysRemaining?: number;
  lastReadingTime?: string;
  lastReadingAt?: string;
}

export interface AlertNotification {
  channel: 'Email' | 'Telegram' | 'Web';
  recipient: string;
  sentAt: string;
}

export interface AlertHistory {
  time: string;
  action: string;
  actor?: string;
}

export interface AlertItem {
  id: string;
  sensorId?: string;
  sensorCode: string;
  zoneId?: 'A' | 'B' | 'C';
  zoneName?: string;
  zone?: string;
  title?: string;
  alertType?: string;
  severity?: 'WARNING' | 'CRITICAL';
  time?: string;
  raisedAt?: string;
  status: 'UNACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED' | 'OPEN' | 'ACKNOWLEDGED';
  notifications: AlertNotification[];
  history: AlertHistory[];
  currentTemp?: number;
  thresholdTemp?: number;
  triggerValue?: number;
  thresholdValue?: number;
  note?: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  resolvedAt?: string;
}

export interface AuditItem {
  id: number;
  time: string;
  actor: string;
  action: string;
  target: string;
  details: string;
  userId?: string;
  userName?: string;
  entityName?: string;
  entityId?: string;
  oldValues?: any;
  newValues?: any;
  ipAddress?: string;
  createdAt?: string;
}

export interface ReportItem {
  zoneKey: string;
  zoneName: string;
  minTemp: string;
  avgTemp: string;
  maxTemp: string;
  avgHumidity: string;
  breachMinutes: number;
  sampleCompleteness: string;
}

export interface CalibrationItem {
  sensorCode: string;
  zone: string;
  lastCalibrationDate: string;
  dueDate: string;
  daysRemaining: number;
}

export interface SensorHistoryPoint {
  time: string;
  temp: number;
  humidity: number;
}
