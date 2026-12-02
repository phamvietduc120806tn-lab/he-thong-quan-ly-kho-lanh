import React from 'react';
import { AlertItem } from '../types';

interface AlertsViewProps {
  alerts: AlertItem[];
  selectedAlertId?: string;
  onSelectAlert: (id: string) => void;
  onAcknowledgeAlert: (alertId: string) => void;
  onResolveAlert?: (alertId: string) => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  alerts,
  selectedAlertId,
  onSelectAlert,
  onAcknowledgeAlert,
  onResolveAlert,
}) => {
  const currentSelectedId = selectedAlertId || (alerts.length > 0 ? alerts[0].id : '');
  const activeAlert = alerts.find((a) => a.id === currentSelectedId) || alerts[0];

  return (
    <div className="space-y-6">
      {/* Tiêu đề */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Cảnh báo đang mở</h2>
      </div>

      {alerts.length === 0 ? (
        <div className="bg-white rounded-xl border border-emerald-200 p-10 text-center shadow-sm space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 font-bold text-xl mb-1">
            ✓
          </div>
          <h3 className="text-base font-bold text-slate-900">Không có cảnh báo đang mở</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Tất cả 100 cảm biến tại các kho lạnh thực phẩm đang hoạt động ổn định trong ngưỡng nhiệt độ và độ ẩm an toàn.
          </p>
        </div>
      ) : (
        /* Bố cục 2 cột Master-Detail */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Cột trái: Danh sách các cảnh báo (4 card) */}
        <div className="lg:col-span-7 space-y-3">
          {alerts.map((item) => {
            const isSelected = item.id === activeAlert?.id;
            const isUnacknowledged = item.status === 'UNACKNOWLEDGED';

            return (
              <div
                key={item.id}
                onClick={() => onSelectAlert(item.id)}
                className={`bg-white rounded-xl border p-4 cursor-pointer transition-all ${
                  isSelected
                    ? 'border-[#0052cc] ring-1 ring-[#0052cc] shadow-sm'
                    : 'border-slate-200/90 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center space-x-3">
                    <span className="font-bold text-slate-900 text-sm">{item.sensorCode}</span>
                    <span className="text-xs text-slate-600">{item.title}</span>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0">
                    <span className="text-xs text-slate-400">{item.time}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-xs font-medium ${
                        isUnacknowledged
                          ? 'bg-[#fee2e2] text-[#b91c1c]'
                          : 'bg-[#fef3c7] text-[#b45309]'
                      }`}
                    >
                      {isUnacknowledged ? 'Chưa xác nhận' : 'Đang xử lý'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Cột phải: Chi tiết cảnh báo */}
        <div className="lg:col-span-5">
          {activeAlert ? (
            <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-sm space-y-5">
              {/* Header chi tiết */}
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {activeAlert.sensorCode} ·{' '}
                  <span
                    className={
                      activeAlert.status === 'UNACKNOWLEDGED' ? 'text-[#b91c1c]' : 'text-[#b45309]'
                    }
                  >
                    {activeAlert.status === 'UNACKNOWLEDGED' ? 'Chưa xác nhận' : 'Đang xử lý'}
                  </span>
                </h3>
                <p className="text-xs text-slate-600 mt-1">{activeAlert.title}</p>
              </div>

              {/* Mục Gửi thông báo */}
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                  Gửi thông báo
                </h4>
                <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50/70 p-3 rounded-lg border border-slate-100">
                  {activeAlert.notifications.map((notif, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <span>
                        {notif.channel} → {notif.recipient}:
                      </span>
                      <span className="font-medium text-slate-700">đã gửi {notif.sentAt}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mục Lịch sử xử lý */}
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                  Lịch sử xử lý
                </h4>
                <div className="space-y-1.5 text-xs text-slate-700">
                  {activeAlert.history.map((hist, idx) => (
                    <div key={idx} className="flex items-start space-x-2">
                      <span className="text-slate-400 shrink-0">{hist.time}</span>
                      <span>{hist.action}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Nút thao tác */}
              <div className="pt-2">
                {activeAlert.status === 'UNACKNOWLEDGED' ? (
                  <button
                    onClick={() => onAcknowledgeAlert(activeAlert.id)}
                    className="w-full bg-[#b91c1c] hover:bg-red-800 text-white font-medium text-sm py-2.5 px-4 rounded-lg transition-colors shadow-sm cursor-pointer"
                  >
                    Xác nhận đã nhận cảnh báo
                  </button>
                ) : (
                  <div className="space-y-2">
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs p-2.5 rounded-lg text-center font-medium">
                      ✓ Đã tiếp nhận cảnh báo. Đang tiến hành xử lý kỹ thuật.
                    </div>
                    {onResolveAlert && (
                      <button
                        onClick={() => onResolveAlert(activeAlert.id)}
                        className="w-full border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium text-xs py-2 px-4 rounded-lg transition-colors cursor-pointer"
                      >
                        Đóng và hoàn tất sự cố
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-400 text-sm">
              Không có cảnh báo nào được chọn.
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
