import React from 'react';
import { AuditItem, UserRole } from '../types';
import { ShieldCheck, Lock, User, Clock } from 'lucide-react';

interface AuditLogTabProps {
  auditLogs: AuditItem[];
  userRole: UserRole;
}

export const AuditLogTab: React.FC<AuditLogTabProps> = ({ auditLogs, userRole }) => {
  const isAllowed = userRole === 'ADMIN' || userRole === 'MANAGER';

  if (!isAllowed) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center max-w-md mx-auto my-12">
        <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-3">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="font-bold text-slate-800 text-base mb-1">Quyền truy cập bị hạn chế (403)</h3>
        <p className="text-xs text-slate-500">
          Chỉ có vai trò <b>ADMIN</b> và <b>MANAGER</b> mới có quyền tra cứu nhật ký kiểm toán hệ thống. Vai trò <b>{userRole}</b> không được phép xem thông tin này.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-6">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
        <div>
          <div className="flex items-center space-x-2">
            <h3 className="font-bold text-slate-800 text-base">Nhật ký Kiểm toán Hệ thống (Audit Log)</h3>
            <span className="inline-flex items-center text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-semibold">
              <ShieldCheck className="w-3 h-3 mr-1" />
              INSERT-ONLY (Bất biến)
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Lưu vết vĩnh viễn mọi hành vi đổi ngưỡng, tiếp nhận và xử lý sự cố. Tuyệt đối không thể sửa hoặc xóa.
          </p>
        </div>
        <span className="text-xs text-slate-400 font-medium">{auditLogs.length} bản ghi</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-xs font-semibold uppercase tracking-wider border-b border-slate-100">
              <th className="py-3 px-4">Thời điểm (UTC)</th>
              <th className="py-3 px-4">Người thực hiện</th>
              <th className="py-3 px-4">Hành động</th>
              <th className="py-3 px-4">Thực thể</th>
              <th className="py-3 px-4">Giá trị Cũ (Old)</th>
              <th className="py-3 px-4">Giá trị Mới (New)</th>
              <th className="py-3 px-4">Địa chỉ IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs font-mono">
            {auditLogs.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8 text-slate-400 text-xs font-sans">
                  Chưa có sự kiện kiểm toán nào được ghi nhận.
                </td>
              </tr>
            ) : (
              auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap font-sans text-xs">
                    <div className="flex items-center space-x-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{new Date(log.createdAt || Date.now()).toLocaleString('vi-VN')}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-800 font-sans whitespace-nowrap">
                    <div className="flex items-center space-x-1 font-medium">
                      <User className="w-3.5 h-3.5 text-blue-500" />
                      <span>{log.userName}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold text-[11px]">
                      {log.action}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {log.entityName} <span className="text-slate-400">({log.entityId})</span>
                  </td>
                  <td className="py-3 px-4 text-slate-500 max-w-xs truncate text-[11px]">
                    {log.oldValues ? JSON.stringify(log.oldValues) : <span className="text-slate-300">null</span>}
                  </td>
                  <td className="py-3 px-4 text-emerald-700 max-w-xs truncate text-[11px] font-semibold">
                    {log.newValues ? JSON.stringify(log.newValues) : <span className="text-slate-300">null</span>}
                  </td>
                  <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                    {log.ipAddress}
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
