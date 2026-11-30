import React from 'react';
import { CheckCircle2, AlertTriangle, WifiOff, CalendarClock } from 'lucide-react';
import { SensorItem, AlertItem } from '../types';

interface OverviewCardsProps {
  sensors: SensorItem[];
  alerts: AlertItem[];
}

export const OverviewCards: React.FC<OverviewCardsProps> = ({ sensors, alerts }) => {
  const activeAlerts = alerts.filter((a) => a.status === 'OPEN' || a.status === 'ACKNOWLEDGED');
  const normalSensors = sensors.filter((s) => s.status === 'ACTIVE').length;
  const warningSensors = sensors.filter((s) => s.status === 'WARNING' || s.status === 'CRITICAL').length;
  const lostSignalSensors = sensors.filter((s) => s.status === 'LOST_SIGNAL').length;

  const now = new Date().getTime();
  const calibrationDueSensors = sensors.filter((s) => {
    const due = new Date(s.calibrationDueDate).getTime();
    const diffDays = (due - now) / (1000 * 3600 * 24);
    return diffDays <= 30;
  }).length;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {/* 1. Bình thường */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex items-center space-x-3">
        <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Bình thường</p>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900">{normalSensors}</span>
            <span className="text-xs text-slate-400">/ {sensors.length} cảm biến</span>
          </div>
        </div>
      </div>

      {/* 2. Cảnh báo vượt ngưỡng */}
      <div className={`bg-white rounded-xl shadow-sm border p-4 flex items-center space-x-3 transition-colors ${
        warningSensors > 0 ? 'border-red-300 bg-red-50/20' : 'border-slate-200'
      }`}>
        <div className={`p-3 rounded-lg ${warningSensors > 0 ? 'bg-red-100 text-red-600 animate-pulse' : 'bg-slate-100 text-slate-400'}`}>
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Cảnh báo mở</p>
          <div className="flex items-baseline space-x-2">
            <span className={`text-2xl font-bold ${warningSensors > 0 ? 'text-red-600' : 'text-slate-900'}`}>
              {activeAlerts.length}
            </span>
            <span className="text-xs text-slate-400">sự cố cần xử lý</span>
          </div>
        </div>
      </div>

      {/* 3. Mất tín hiệu */}
      <div className={`bg-white rounded-xl shadow-sm border p-4 flex items-center space-x-3 ${
        lostSignalSensors > 0 ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200'
      }`}>
        <div className={`p-3 rounded-lg ${lostSignalSensors > 0 ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-400'}`}>
          <WifiOff className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Mất tín hiệu</p>
          <div className="flex items-baseline space-x-2">
            <span className={`text-2xl font-bold ${lostSignalSensors > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
              {lostSignalSensors}
            </span>
            <span className="text-xs text-slate-400">sau 3 chu kỳ đo</span>
          </div>
        </div>
      </div>

      {/* 4. Sắp đến hạn hiệu chuẩn */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex items-center space-x-3">
        <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
          <CalendarClock className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Hạn hiệu chuẩn</p>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900">{calibrationDueSensors}</span>
            <span className="text-xs text-slate-400">thiết bị &le; 30 ngày</span>
          </div>
        </div>
      </div>
    </div>
  );
};
