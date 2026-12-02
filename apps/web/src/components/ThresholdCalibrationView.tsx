import React, { useState } from 'react';
import { CalibrationItem } from '../types';

interface ThresholdCalibrationViewProps {
  calibrations: CalibrationItem[];
  onSaveThreshold: (values: {
    zone: string;
    tempMin: number;
    tempMax: number;
    humidityMin: number;
    humidityMax: number;
    reason: string;
  }) => void;
}

const ZONE_DEFAULTS: Record<'Kho A' | 'Kho B' | 'Kho C', { label: string; tMin: string; tMax: string; hMin: string; hMax: string }> = {
  'Kho A': { label: 'Kho A · Thực phẩm mát', tMin: '2', tMax: '8', hMin: '55', hMax: '75' },
  'Kho B': { label: 'Kho B · Đông lạnh', tMin: '-25', tMax: '-18', hMin: '40', hMax: '80' },
  'Kho C': { label: 'Kho C · Rau quả', tMin: '2', tMax: '10', hMin: '80', hMax: '95' },
};

export const ThresholdCalibrationView: React.FC<ThresholdCalibrationViewProps> = ({
  calibrations,
  onSaveThreshold,
}) => {
  const [selectedZone, setSelectedZone] = useState<'Kho A' | 'Kho B' | 'Kho C'>('Kho A');
  const [minVal, setMinVal] = useState<string>('2');
  const [maxVal, setMaxVal] = useState<string>('8');
  const [humMinVal, setHumMinVal] = useState<string>('55');
  const [humMaxVal, setHumMaxVal] = useState<string>('75');
  const [reason, setReason] = useState<string>('');
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  const handleZoneChange = (zone: 'Kho A' | 'Kho B' | 'Kho C') => {
    setSelectedZone(zone);
    const d = ZONE_DEFAULTS[zone];
    setMinVal(d.tMin);
    setMaxVal(d.tMax);
    setHumMinVal(d.hMin);
    setHumMaxVal(d.hMax);
    setSaveSuccess(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      alert('Vui lòng nhập lý do thay đổi ngưỡng để lưu vào nhật ký kiểm toán!');
      return;
    }

    onSaveThreshold({
      zone: selectedZone,
      tempMin: parseFloat(minVal),
      tempMax: parseFloat(maxVal),
      humidityMin: parseFloat(humMinVal),
      humidityMax: parseFloat(humMaxVal),
      reason: reason.trim(),
    });

    setSaveSuccess(true);
    setReason('');
    setTimeout(() => setSaveSuccess(false), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Tiêu đề */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Ngưỡng và hiệu chuẩn</h2>
      </div>

      {/* Card 1: Ngưỡng nhiệt độ & độ ẩm kho thực phẩm */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-bold text-slate-900">
            Ngưỡng nhiệt độ &amp; độ ẩm {ZONE_DEFAULTS[selectedZone].label}
          </h3>
          <div className="flex space-x-2">
            {(['Kho A', 'Kho B', 'Kho C'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => handleZoneChange(z)}
                className={`text-xs px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                  selectedZone === z
                    ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {z}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Nhiệt độ min (°C)</label>
              <input
                type="number"
                step="0.5"
                value={minVal}
                onChange={(e) => setMinVal(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Nhiệt độ max (°C)</label>
              <input
                type="number"
                step="0.5"
                value={maxVal}
                onChange={(e) => setMaxVal(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Độ ẩm min (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={humMinVal}
                onChange={(e) => setHumMinVal(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Độ ẩm max (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={humMaxVal}
                onChange={(e) => setHumMaxVal(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div className="col-span-2 flex gap-3 items-end">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Lý do thay đổi</label>
                <input
                  type="text"
                  placeholder="Nhập lý do điều chỉnh ngưỡng bảo quản thực phẩm..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <button
                type="submit"
                className="bg-[#0052cc] hover:bg-blue-700 text-white font-medium text-sm px-5 py-2 rounded-lg transition-colors shadow-sm cursor-pointer shrink-0"
              >
                Lưu ngưỡng
              </button>
            </div>
          </div>

          {saveSuccess && (
            <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg">
              ✓ Đã lưu phiên bản ngưỡng mới thành công và ghi nhận vào nhật ký kiểm toán.
            </div>
          )}

          <div className="pt-2 text-xs text-slate-600">
            <p className="font-semibold text-slate-900">
              Đang áp dụng: Nhiệt độ {minVal} đến {maxVal} °C · Độ ẩm {humMinVal} đến {humMaxVal} %
            </p>
            <p className="text-slate-500 mt-0.5">
              Mỗi lần lưu tạo một phiên bản mới và ghi vào nhật ký.
            </p>
          </div>
        </form>
      </div>

      {/* Card 2: Lịch hiệu chuẩn sắp đến hạn */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900 mb-4">Lịch hiệu chuẩn sắp đến hạn</h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 pb-2">
                <th className="py-2.5 px-3 font-medium">Cảm biến</th>
                <th className="py-2.5 px-3 font-medium">Kho</th>
                <th className="py-2.5 px-3 font-medium">Lần gần nhất</th>
                <th className="py-2.5 px-3 font-medium">Đến hạn</th>
                <th className="py-2.5 px-3 font-medium">Còn lại</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {calibrations.map((item) => {
                const isUrgent = item.daysRemaining <= 7;
                const isWarning = item.daysRemaining > 7 && item.daysRemaining <= 15;

                return (
                  <tr key={item.sensorCode} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-3 font-semibold text-slate-900">{item.sensorCode}</td>
                    <td className="py-3 px-3 text-slate-700">{item.zone}</td>
                    <td className="py-3 px-3 text-slate-600">{item.lastCalibrationDate}</td>
                    <td className="py-3 px-3 text-slate-600">{item.dueDate}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`font-bold ${
                          isUrgent
                            ? 'text-[#b91c1c]'
                            : isWarning
                            ? 'text-[#b45309]'
                            : 'text-slate-800'
                        }`}
                      >
                        {item.daysRemaining} ngày
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
