import React, { useState } from 'react';
import { AlertItem, UserRole } from '../types';
import { CheckCircle, AlertOctagon, Clock, User, MessageSquare } from 'lucide-react';

interface AlertsTableProps {
  alerts: AlertItem[];
  userRole: UserRole;
  onAcknowledge: (alertId: string) => void;
  onResolve: (alertId: string) => void;
}

export const AlertsTable: React.FC<AlertsTableProps> = ({
  alerts,
  userRole: _userRole,
  onAcknowledge,
  onResolve,
}) => {
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  const filteredAlerts = alerts.filter((a) => {
    if (filterStatus === 'ALL') return true;
    return a.status === filterStatus;
  });

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-6">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800 text-base">Danh sách Cảnh báo Thời gian thực</h3>
          <p className="text-xs text-slate-500 mt-0.5">Theo dõi, tiếp nhận xác nhận và ghi nhận xử lý sự cố kho</p>
        </div>
        <div className="flex items-center space-x-2">
          {['ALL', 'OPEN', 'ACKNOWLEDGED', 'RESOLVED'].map((st) => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                filterStatus === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' ? 'Tất cả' : st === 'OPEN' ? 'Đang mở' : st === 'ACKNOWLEDGED' ? 'Đã tiếp nhận' : 'Đã xử lý'}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-xs font-semibold uppercase tracking-wider border-b border-slate-100">
              <th className="py-3 px-4">Cảm biến / Vị trí</th>
              <th className="py-3 px-4">Loại sự cố</th>
              <th className="py-3 px-4">Giá trị đo</th>
              <th className="py-3 px-4">Thời điểm</th>
              <th className="py-3 px-4">Trạng thái</th>
              <th className="py-3 px-4">Ghi chú xử lý</th>
              <th className="py-3 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredAlerts.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8 text-slate-400 text-xs">
                  Không có cảnh báo nào trong danh mục này.
                </td>
              </tr>
            ) : (
              filteredAlerts.map((alert) => (
                <tr key={alert.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-semibold text-slate-900 block">{alert.sensorCode}</span>
                    <span className="text-xs text-slate-400">{alert.zone}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                      alert.severity === 'CRITICAL' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                    }`}>
                      <AlertOctagon className="w-3 h-3 mr-1" />
                      {alert.alertType}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-red-600">{alert.triggerValue}°C</span>
                    <span className="text-xs text-slate-400 block">Ngưỡng: {alert.thresholdValue}°C</span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">
                    <div className="flex items-center space-x-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{new Date(alert.raisedAt || Date.now()).toLocaleTimeString('vi-VN')}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                      alert.status === 'OPEN'
                        ? 'bg-red-100 text-red-700 animate-pulse'
                        : alert.status === 'ACKNOWLEDGED'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {alert.status === 'OPEN' ? 'Đang mở' : alert.status === 'ACKNOWLEDGED' ? 'Đã nhận' : 'Đã giải quyết'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                    {alert.note ? (
                      <div className="flex items-center space-x-1 text-slate-700">
                        <MessageSquare className="w-3 h-3 text-slate-400 flex-shrink-0" />
                        <span className="truncate">{alert.note}</span>
                      </div>
                    ) : (
                      <span className="text-slate-300 italic">Chưa có ghi chú</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {alert.status === 'OPEN' && (
                      <button
                        onClick={() => onAcknowledge(alert.id)}
                        className="px-2.5 py-1 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 shadow-sm transition-colors inline-flex items-center space-x-1"
                      >
                        <User className="w-3 h-3" />
                        <span>Tiếp nhận</span>
                      </button>
                    )}
                    {alert.status === 'ACKNOWLEDGED' && (
                      <button
                        onClick={() => onResolve(alert.id)}
                        className="px-2.5 py-1 text-xs font-medium rounded bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-colors inline-flex items-center space-x-1"
                      >
                        <CheckCircle className="w-3 h-3" />
                        <span>Giải quyết</span>
                      </button>
                    )}
                    {alert.status === 'RESOLVED' && (
                      <span className="text-xs text-emerald-600 font-semibold inline-flex items-center">
                        <CheckCircle className="w-3.5 h-3.5 mr-1" /> Hoàn tất
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
