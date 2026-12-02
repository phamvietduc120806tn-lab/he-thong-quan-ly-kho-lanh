import React, { useState } from 'react';
import { X, ShieldAlert } from 'lucide-react';
import { SensorItem, UserRole } from '../types';

interface ThresholdConfigModalProps {
  isOpen: boolean;
  sensor: SensorItem | null;
  userRole: UserRole;
  onClose: () => void;
  onSave: (sensorId: string, values: { tempMin: number; tempMax: number; humidityMin: number; humidityMax: number; reason: string }) => void;
}

export const ThresholdConfigModal: React.FC<ThresholdConfigModalProps> = ({
  isOpen,
  sensor,
  userRole,
  onClose,
  onSave,
}) => {
  if (!isOpen || !sensor) return null;

  const [tempMin, setTempMin] = useState(sensor.tempMin);
  const [tempMax, setTempMax] = useState(sensor.tempMax);
  const [humidityMin, setHumidityMin] = useState(sensor.humidityMin);
  const [humidityMax, setHumidityMax] = useState(sensor.humidityMax);
  const [reason, setReason] = useState('');

  const isAllowed = userRole === 'ADMIN' || userRole === 'MANAGER';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAllowed) return;
    onSave(sensor.id, {
      tempMin: Number(tempMin),
      tempMax: Number(tempMax),
      humidityMin: Number(humidityMin),
      humidityMax: Number(humidityMax),
      reason: reason.trim() || 'Cập nhật cấu hình ngưỡng mới',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden border border-slate-200">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">
              Cấu hình Ngưỡng Giám sát: {sensor.code}
            </h3>
            <p className="text-xs text-slate-500">Phiên bản hiện tại: v{sensor.version}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isAllowed ? (
          <div className="p-6 text-center">
            <div className="mx-auto w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-3">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h4 className="font-bold text-slate-800 text-sm mb-1">Từ chối quyền truy cập (403 Forbidden)</h4>
            <p className="text-xs text-slate-500">
              Vai trò hiện tại của bạn là <b>{userRole}</b>. Chỉ có <b>ADMIN</b> hoặc <b>MANAGER</b> mới được phép điều chỉnh ngưỡng giám sát kho.
            </p>
            <div className="mt-4">
              <button onClick={onClose} className="px-4 py-1.5 text-xs bg-slate-800 text-white rounded-lg">
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhiệt độ tối thiểu (°C)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={tempMin}
                  onChange={(e) => setTempMin(parseFloat(e.target.value))}
                  className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhiệt độ tối đa (°C)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={tempMax}
                  onChange={(e) => setTempMax(parseFloat(e.target.value))}
                  className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Độ ẩm tối thiểu (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={humidityMin}
                  onChange={(e) => setHumidityMin(parseFloat(e.target.value))}
                  className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Độ ẩm tối đa (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={humidityMax}
                  onChange={(e) => setHumidityMax(parseFloat(e.target.value))}
                  className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lý do thay đổi ngưỡng (Lưu kiểm toán)</label>
              <input
                type="text"
                placeholder="Ví dụ: Điều chỉnh theo quy chuẩn bảo quản thực phẩm mới..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <p className="text-[11px] text-amber-600 bg-amber-50 p-2 rounded border border-amber-200">
              * Khi lưu, hệ thống sẽ tự động tăng phiên bản lên <b>v{sensor.version + 1}</b> và ghi một dòng vĩnh viễn vào nhật ký kiểm toán.
            </p>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm"
              >
                Cập nhật Ngưỡng
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
