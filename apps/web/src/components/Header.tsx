import React from 'react';
import { UserRole } from '../types';
import { Shield, Thermometer, UserCheck, Bell, Activity } from 'lucide-react';

interface HeaderProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  alertCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  currentRole,
  onRoleChange,
  activeTab,
  onTabChange,
  alertCount,
}) => {
  return (
    <header className="bg-slate-900 text-white shadow-lg sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Title */}
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => onTabChange('overview')}>
            <div className="p-2 bg-blue-600 rounded-lg text-white">
              <Thermometer className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">ColdChain Pro</h1>
              <p className="text-xs text-slate-400">Giám sát Kho lạnh Thời gian thực</p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex space-x-1">
            {[
              { id: 'overview', label: 'Tổng quan Kho', icon: Activity },
              { id: 'alerts', label: 'Cảnh báo', icon: Bell, badge: alertCount },
              { id: 'thresholds', label: 'Cấu hình Ngưỡng', icon: Shield },
              { id: 'calibration', label: 'Lịch Hiệu chuẩn', icon: Thermometer },
              { id: 'audit', label: 'Nhật ký Kiểm toán', icon: UserCheck },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex items-center space-x-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {Boolean(tab.badge && tab.badge > 0) && (
                    <span className="ml-1 px-1.5 py-0.5 text-xs bg-red-500 text-white rounded-full font-bold">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Role Switcher */}
          <div className="flex items-center space-x-3">
            <div className="text-right hidden sm:block">
              <p className="text-xs text-slate-400">Vai trò hiện tại:</p>
              <select
                value={currentRole}
                onChange={(e) => onRoleChange(e.target.value as UserRole)}
                className="bg-slate-800 text-blue-400 text-xs font-semibold rounded px-2 py-1 border border-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
              >
                <option value="ADMIN">ADMIN (Quản trị viên)</option>
                <option value="MANAGER">MANAGER (Quản lý kho)</option>
                <option value="TECHNICIAN">TECHNICIAN (Kỹ thuật viên)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Mobile Navigation bar */}
        <div className="flex md:hidden overflow-x-auto space-x-2 py-2 border-t border-slate-800">
          {[
            { id: 'overview', label: 'Tổng quan' },
            { id: 'alerts', label: `Cảnh báo (${alertCount})` },
            { id: 'thresholds', label: 'Ngưỡng' },
            { id: 'calibration', label: 'Hiệu chuẩn' },
            { id: 'audit', label: 'Kiểm toán' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`px-3 py-1 text-xs whitespace-nowrap rounded font-medium ${
                activeTab === tab.id ? 'bg-blue-600 text-white' : 'text-slate-300 bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};
