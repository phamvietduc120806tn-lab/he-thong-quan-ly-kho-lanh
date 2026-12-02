import React from 'react';
import { SensorItem } from '../types';
import { CalendarClock, AlertTriangle, CheckCircle } from 'lucide-react';

interface CalibrationTabProps {
  sensors: SensorItem[];
}

export const CalibrationTab: React.FC<CalibrationTabProps> = ({ sensors }) => {
  const now = Date.now();
  const sortedSensors = [...sensors].sort((a, b) => {
    return new Date(a.calibrationDueDate).getTime() - new Date(b.calibrationDueDate).getTime();
  });

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-6">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-slate-800 text-base">Lịch Hiệu Chuẩn và Kiểm Định Cảm Biến</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Nhắc hẹn kiểm định định kỳ thiết bị đo nhiệt độ & độ ẩm theo tiêu chuẩn HACCP / ISO 22000 kho lạnh thực phẩm
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-xs font-semibold uppercase tracking-wider border-b border-slate-100">
              <th className="py-3 px-4">Mã Cảm biến</th>
              <th className="py-3 px-4">Tên thiết bị</th>
              <th className="py-3 px-4">Khu vực kho</th>
              <th className="py-3 px-4">Ngày đến hạn hiệu chuẩn</th>
              <th className="py-3 px-4">Thời gian còn lại</th>
              <th className="py-3 px-4">Tình trạng</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {sortedSensors.map((sensor) => {
              const dueDate = new Date(sensor.calibrationDueDate);
              const daysRemaining = Math.ceil((dueDate.getTime() - now) / (1000 * 3600 * 24));
              const isDueSoon = daysRemaining <= 30;
              const isOverdue = daysRemaining < 0;

              return (
                <tr key={sensor.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900">{sensor.code}</td>
                  <td className="py-3 px-4 text-slate-700">{sensor.name}</td>
                  <td className="py-3 px-4 text-slate-500 text-xs">{sensor.zone}</td>
                  <td className="py-3 px-4 font-sans text-xs text-slate-600">
                    <div className="flex items-center space-x-1.5">
                      <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{dueDate.toLocaleDateString('vi-VN')}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`text-xs font-semibold ${
                      isOverdue ? 'text-red-600' : isDueSoon ? 'text-amber-600' : 'text-slate-600'
                    }`}>
                      {isOverdue ? `Quá hạn ${Math.abs(daysRemaining)} ngày` : `Còn ${daysRemaining} ngày`}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    {isOverdue ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-700">
                        <AlertTriangle className="w-3 h-3 mr-1" /> Quá hạn
                      </span>
                    ) : isDueSoon ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-700">
                        <AlertTriangle className="w-3 h-3 mr-1" /> Sắp đến hạn
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-700">
                        <CheckCircle className="w-3 h-3 mr-1" /> Đạt chuẩn
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
