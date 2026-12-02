import React, { useState } from 'react';
import { X } from 'lucide-react';
import { SensorItem } from '../types';

interface MobileAlertModalProps {
  isOpen: boolean;
  sensor: SensorItem;
  onClose: () => void;
  onAcknowledge: (alertId: string) => void;
  onReset?: () => void;
}

export const MobileAlertModal: React.FC<MobileAlertModalProps> = ({
  isOpen,
  sensor,
  onClose,
  onAcknowledge,
  onReset,
}) => {
  const [isAcked, setIsAcked] = useState(false);

  if (!isOpen) return null;

  const isBreach = sensor.status === 'BREACH' || sensor.temperature > sensor.tempMax || sensor.temperature < sensor.tempMin;
  const tempText = sensor.temperature.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const handleAcknowledge = () => {
    setIsAcked(true);
    onAcknowledge('alt-001');
  };

  const handleReset = () => {
    setIsAcked(false);
    if (onReset) onReset();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-[380px] bg-white rounded-3xl shadow-2xl border-4 border-slate-800 overflow-hidden flex flex-col h-[740px]">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 z-20 text-slate-400 hover:text-white bg-slate-800/80 p-1.5 rounded-full transition-colors"
          title="Đóng giao diện xem trước"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="bg-[#0e2439] text-white px-5 pt-6 pb-4 shrink-0">
          <h1 className="font-bold text-lg leading-tight tracking-tight">ColdChain Monitor</h1>
          <p className="text-xs text-slate-300 mt-0.5">Minh · Kỹ thuật viên · trực tiếp</p>
        </div>

        <div className="flex-1 bg-[#f0f4f8] p-4 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-4">
            <div
              className={`border-2 rounded-2xl p-5 shadow-sm ${
                isBreach ? 'bg-[#fef2f2] border-[#b91c1c]' : 'bg-emerald-50 border-emerald-600'
              }`}
            >
              <div
                className={`font-bold text-xs uppercase tracking-wider ${
                  isBreach ? 'text-[#b91c1c]' : 'text-emerald-700'
                }`}
              >
                {isBreach ? 'VƯỢT NGƯỠNG' : 'TRONG NGƯỠNG AN TOÀN'} · {sensor.lastReadingTime || '10:40'}
              </div>
              <div
                className={`text-5xl font-black tracking-tight my-2 font-mono tabular-nums ${
                  isBreach ? 'text-[#b91c1c]' : 'text-emerald-700'
                }`}
              >
                {tempText} °C
              </div>
              <div className="font-bold text-slate-900 text-sm mt-3">
                {sensor.code} · {sensor.zoneName}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                Ngưỡng {sensor.tempMin} đến {sensor.tempMax} °C · Độ ẩm hiện tại {sensor.humidity} % ({sensor.humidityMin}–{sensor.humidityMax} %)
              </div>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm">
              <div className="font-bold text-slate-900 text-sm">
                {isBreach ? (isAcked ? 'Đã xác nhận' : 'Chưa xác nhận') : 'Vận hành bình thường'}
              </div>
              <div className="text-xs text-slate-600 mt-1">
                {isBreach
                  ? isAcked
                    ? 'Bạn đã tiếp nhận cảnh báo này.'
                    : 'Hãy xác nhận để quản lý biết bạn đã nhận.'
                  : 'Nhiệt độ và độ ẩm bảo quản thực phẩm đang ở mức đạt chuẩn.'}
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4">
            {isBreach ? (
              <button
                onClick={handleAcknowledge}
                disabled={isAcked}
                className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm transition-all shadow-sm cursor-pointer ${
                  isAcked
                    ? 'bg-emerald-600 text-white cursor-default'
                    : 'bg-[#b91c1c] hover:bg-red-800 text-white'
                }`}
              >
                {isAcked ? '✓ Đã xác nhận cảnh báo' : 'Xác nhận cảnh báo'}
              </button>
            ) : (
              <button
                onClick={onClose}
                className="w-full py-3.5 px-4 rounded-xl font-bold text-sm bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-sm cursor-pointer"
              >
                ✓ Hệ thống an toàn · Đóng
              </button>
            )}

            <button
              onClick={handleReset}
              className="w-full py-3 px-4 rounded-xl border border-[#0052cc] text-[#0052cc] bg-white hover:bg-blue-50 font-semibold text-xs transition-colors cursor-pointer"
            >
              Xem lại từ đầu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
