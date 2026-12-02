import React from 'react';
import { UserRole } from '../types';
import { Smartphone, RefreshCw } from 'lucide-react';

interface HeaderProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  alertCount: number;
  onOpenMobileView?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentRole,
  onRoleChange,
  activeTab,
  onTabChange,
  alertCount,
  onOpenMobileView,
}) => {
  const tabs = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'alerts', label: `Cảnh báo (${alertCount})` },
    { id: 'sensor-detail', label: 'Cảm biến' },
    { id: 'thresholds', label: 'Ngưỡng & hiệu chuẩn' },
    { id: 'audit', label: 'Nhật ký' },
    { id: 'reports', label: 'Báo cáo' },
  ];

  return (
    <header className="bg-[#0e2439] text-white shadow-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">
          {/* Brand Logo */}
          <div
            className="flex items-center space-x-2 cursor-pointer select-none"
            onClick={() => onTabChange('overview')}
          >
            <span className="font-bold text-lg tracking-tight text-white">ColdChain Monitor</span>
          </div>

          {/* Navigation Menu */}
          <nav className="hidden md:flex items-center space-x-1 lg:space-x-2">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`px-3 py-1.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-white text-[#0e2439] rounded-md shadow-sm font-semibold'
                      : 'text-slate-200 hover:text-white rounded-md'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* User profile / Role Switcher & Mobile button */}
          <div className="flex items-center space-x-3">
            {/* Quick Mobile Alert preview button */}
            {onOpenMobileView && (
              <button
                onClick={onOpenMobileView}
                className="hidden sm:inline-flex items-center space-x-1 bg-slate-800/80 hover:bg-slate-700 text-xs text-sky-300 px-2.5 py-1 rounded-md border border-slate-700 transition-colors"
                title="Mở giao diện cảnh báo trên điện thoại (Ảnh 7)"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Xem Mobile (Ảnh 7)</span>
              </button>
            )}

            {/* Role dropdown/display */}
            <div className="relative group">
              <button
                onClick={() => onRoleChange(currentRole === 'MANAGER' ? 'TECHNICIAN' : 'MANAGER')}
                className="flex items-center space-x-1.5 text-xs text-slate-200 hover:text-white bg-slate-800/60 px-3 py-1.5 rounded-md border border-slate-700 hover:border-slate-500 transition-colors cursor-pointer"
                title="Bấm để đổi vai trò giữa Quản lý và Kỹ thuật viên"
              >
                <span className="font-medium">
                  {currentRole === 'MANAGER' ? 'Lan · Quản lý kho' : 'Minh · Kỹ thuật viên'}
                </span>
                <RefreshCw className="w-3 h-3 text-slate-400 group-hover:rotate-180 transition-transform duration-300" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Horizontal Subnav */}
        <div className="flex md:hidden overflow-x-auto space-x-2 py-2 border-t border-slate-800 scrollbar-none">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`px-3 py-1 text-xs whitespace-nowrap rounded font-medium ${
                  isActive ? 'bg-white text-[#0e2439]' : 'text-slate-200 bg-slate-800/60'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
