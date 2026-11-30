import React from 'react';
import { RotateCcw, AlertTriangle, WifiOff } from 'lucide-react';

interface SimulationBarProps {
  onTriggerBreach: () => void;
  onTriggerSignalLost: () => void;
  onResetNormal: () => void;
}

export const SimulationBar: React.FC<SimulationBarProps> = ({
  onTriggerBreach,
  onTriggerSignalLost,
  onResetNormal,
}) => {
  return (
    <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-xl shadow-md p-4 mb-6 border border-indigo-900/50">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-500 text-white rounded uppercase tracking-wider">
              Simulation Console
            </span>
            <h4 className="font-bold text-sm">Bảng Điều Khiển Giả Lập Trực Tiếp (Live Testing)</h4>
          </div>
          <p className="text-xs text-slate-300 mt-0.5">
            Mô phỏng các tình huống thực tế để kiểm tra luồng cảnh báo, xác nhận, xử lý và kiểm toán ngay trên màn hình.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onTriggerBreach}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white flex items-center space-x-1 shadow-sm transition-all"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Giả lập Vượt ngưỡng (-12°C)</span>
          </button>

          <button
            onClick={onTriggerSignalLost}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white flex items-center space-x-1 shadow-sm transition-all"
          >
            <WifiOff className="w-3.5 h-3.5" />
            <span>Mất sóng 3 chu kỳ</span>
          </button>

          <button
            onClick={onResetNormal}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-700 hover:bg-slate-600 text-white flex items-center space-x-1 transition-all"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại An toàn</span>
          </button>
        </div>
      </div>
    </div>
  );
};
