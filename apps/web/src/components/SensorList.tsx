import React from 'react';
import { SensorItem, UserRole } from '../types';
import { Settings, Thermometer, Droplets, CheckCircle, AlertTriangle, WifiOff } from 'lucide-react';

interface SensorListProps {
  sensors: SensorItem[];
  selectedSensorId: string;
  userRole: UserRole;
  onSelectSensor: (sensor: SensorItem) => void;
  onOpenThresholdModal: (sensor: SensorItem) => void;
}

export const SensorList: React.FC<SensorListProps> = ({
  sensors,
  selectedSensorId,
  userRole,
  onSelectSensor,
  onOpenThresholdModal,
}) => {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-6">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-slate-800 text-base">Danh sách Cảm biến Hoạt động</h3>
          <p className="text-xs text-slate-500 mt-0.5">Nhấp vào một cảm biến để xem biểu đồ chuỗi thời gian chi tiết</p>
        </div>
        <span className="text-xs text-slate-400 font-medium">{sensors.length} thiết bị</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4">
        {sensors.map((sensor) => {
          const isSelected = sensor.id === selectedSensorId;
          const isBreached = sensor.status === 'WARNING' || sensor.status === 'CRITICAL';
          const isLost = sensor.status === 'LOST_SIGNAL';

          return (
            <div
              key={sensor.id}
              onClick={() => onSelectSensor(sensor)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer relative ${
                isSelected
                  ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/20 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300 hover:shadow-sm bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-xs font-bold text-slate-800">{sensor.code}</span>
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  isBreached
                    ? 'bg-red-100 text-red-700 animate-pulse'
                    : isLost
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {isBreached ? (
                    <>
                      <AlertTriangle className="w-2.5 h-2.5 mr-0.5" /> Vượt ngưỡng
                    </>
                  ) : isLost ? (
                    <>
                      <WifiOff className="w-2.5 h-2.5 mr-0.5" /> Mất sóng
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-2.5 h-2.5 mr-0.5" /> Bình thường
                    </>
                  )}
                </span>
              </div>

              <p className="text-xs text-slate-500 truncate mb-3">{sensor.name}</p>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div className="flex items-center space-x-1">
                  <Thermometer className="w-3.5 h-3.5 text-red-500" />
                  <span className={`text-sm font-bold ${isBreached ? 'text-red-600' : 'text-slate-800'}`}>
                    {sensor.temperature.toFixed(1)}°C
                  </span>
                </div>
                <div className="flex items-center space-x-1">
                  <Droplets className="w-3.5 h-3.5 text-blue-500" />
                  <span className="text-xs font-medium text-slate-600">
                    {sensor.humidity.toFixed(0)}%
                  </span>
                </div>
                {(userRole === 'ADMIN' || userRole === 'MANAGER') && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenThresholdModal(sensor);
                    }}
                    title="Cấu hình ngưỡng"
                    className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
