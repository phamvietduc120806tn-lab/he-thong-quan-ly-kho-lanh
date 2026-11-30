import { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { OverviewCards } from './components/OverviewCards';
import { RealtimeChart } from './components/RealtimeChart';
import { SensorList } from './components/SensorList';
import { AlertsTable } from './components/AlertsTable';
import { CalibrationTab } from './components/CalibrationTab';
import { AuditLogTab } from './components/AuditLogTab';
import { ThresholdConfigModal } from './components/ThresholdConfigModal';
import { ActionModal } from './components/ActionModal';
import { SimulationBar } from './components/SimulationBar';
import { SensorItem, AlertItem, AuditItem, UserRole } from './types';

// Dữ liệu mẫu ban đầu trực quan
const INITIAL_SENSORS: SensorItem[] = [
  {
    id: 's-001',
    code: 'SENSOR-0001',
    name: 'Cảm biến Buồng Đông A1',
    zone: 'Kho Đông A',
    temperature: -21.4,
    humidity: 65.0,
    status: 'ACTIVE',
    tempMin: -25.0,
    tempMax: -18.0,
    humidityMin: 40.0,
    humidityMax: 80.0,
    version: 1,
    calibrationDueDate: '2027-05-20T00:00:00Z',
    lastReadingAt: new Date().toISOString(),
  },
  {
    id: 's-002',
    code: 'SENSOR-0002',
    name: 'Cảm biến Buồng Đông A2',
    zone: 'Kho Đông A',
    temperature: -20.8,
    humidity: 62.0,
    status: 'ACTIVE',
    tempMin: -25.0,
    tempMax: -18.0,
    humidityMin: 40.0,
    humidityMax: 80.0,
    version: 1,
    calibrationDueDate: '2026-12-15T00:00:00Z', // Sắp đến hạn (< 30 ngày)
    lastReadingAt: new Date().toISOString(),
  },
  {
    id: 's-026',
    code: 'SENSOR-0026',
    name: 'Cảm biến Buồng Đông Sâu B1',
    zone: 'Kho Đông Sâu B',
    temperature: -32.5,
    humidity: 52.0,
    status: 'ACTIVE',
    tempMin: -40.0,
    tempMax: -25.0,
    humidityMin: 30.0,
    humidityMax: 75.0,
    version: 1,
    calibrationDueDate: '2027-02-10T00:00:00Z',
    lastReadingAt: new Date().toISOString(),
  },
  {
    id: 's-051',
    code: 'SENSOR-0051',
    name: 'Cảm biến Buồng Mát Rau Củ C1',
    zone: 'Kho Mát C',
    temperature: 4.5,
    humidity: 88.0,
    status: 'ACTIVE',
    tempMin: 2.0,
    tempMax: 8.0,
    humidityMin: 80.0,
    humidityMax: 95.0,
    version: 1,
    calibrationDueDate: '2026-12-05T00:00:00Z', // Sắp đến hạn (< 10 ngày)
    lastReadingAt: new Date().toISOString(),
  },
  {
    id: 's-076',
    code: 'SENSOR-0076',
    name: 'Cảm biến Tủ Bảo Quản Vắc-xin D1',
    zone: 'Kho Vắc-xin D',
    temperature: -19.2,
    humidity: 48.0,
    status: 'ACTIVE',
    tempMin: -22.0,
    tempMax: -15.0,
    humidityMin: 35.0,
    humidityMax: 65.0,
    version: 1,
    calibrationDueDate: '2027-08-30T00:00:00Z',
    lastReadingAt: new Date().toISOString(),
  },
];

const INITIAL_ALERTS: AlertItem[] = [
  {
    id: 'alt-01',
    sensorId: 's-001',
    sensorCode: 'SENSOR-0001',
    zone: 'Kho Đông A',
    alertType: 'TEMP_HIGH',
    severity: 'CRITICAL',
    status: 'RESOLVED',
    triggerValue: -16.5,
    thresholdValue: -18.0,
    raisedAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    acknowledgedAt: new Date(Date.now() - 3600000 * 3.8).toISOString(),
    acknowledgedBy: 'Lê Kỹ Thuật Viên',
    note: 'Đã kiểm tra ron cao su cửa và đóng kín cửa kho',
    resolvedAt: new Date(Date.now() - 3600000 * 3.5).toISOString(),
  },
];

const INITIAL_AUDIT_LOGS: AuditItem[] = [
  {
    id: 1,
    userId: 'u-admin-1',
    userName: 'Quản Trị Viên Hệ Thống',
    action: 'INIT_SYSTEM',
    entityName: 'system',
    entityId: 'root',
    newValues: { message: 'Khởi tạo hệ thống giám sát kho lạnh' },
    ipAddress: '127.0.0.1',
    createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
  },
];

export default function App() {
  const [currentRole, setCurrentRole] = useState<UserRole>('MANAGER');
  const [activeTab, setActiveTab] = useState<string>('overview');

  const [sensors, setSensors] = useState<SensorItem[]>(INITIAL_SENSORS);
  const [selectedSensor, setSelectedSensor] = useState<SensorItem>(INITIAL_SENSORS[0]);
  const [alerts, setAlerts] = useState<AlertItem[]>(INITIAL_ALERTS);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>(INITIAL_AUDIT_LOGS);

  // Time-series chart points
  const [chartData, setChartData] = useState<{ time: string; temperature: number; humidity: number }[]>([]);

  // Modals
  const [thresholdModalOpen, setThresholdModalOpen] = useState(false);
  const [sensorForThreshold, setSensorForThreshold] = useState<SensorItem | null>(null);

  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [activeActionAlertId, setActiveActionAlertId] = useState<string | null>(null);
  const [activeActionType, setActiveActionType] = useState<'ACKNOWLEDGE' | 'RESOLVE'>('ACKNOWLEDGE');

  // Khởi tạo chuỗi thời gian ban đầu cho cảm biến được chọn
  useEffect(() => {
    const points = [];
    const baseT = selectedSensor.temperature;
    const baseH = selectedSensor.humidity;
    const now = Date.now();

    for (let i = 12; i >= 0; i--) {
      const t = new Date(now - i * 60000);
      points.push({
        time: t.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        temperature: parseFloat((baseT + (Math.random() - 0.5) * 0.4).toFixed(1)),
        humidity: parseFloat((baseH + (Math.random() - 0.5) * 1.0).toFixed(1)),
      });
    }
    setChartData(points);
  }, [selectedSensor.id]);

  // Handler: Giả lập Vượt Ngưỡng (Trigger Temperature Breach)
  const handleTriggerBreach = () => {
    const breachTemp = -12.5; // Vượt quá ngưỡng max -18.0°C của Buồng Đông A1
    const breachSensorId = 's-001';

    // 1. Cập nhật trạng thái cảm biến
    setSensors((prev) =>
      prev.map((s) => (s.id === breachSensorId ? { ...s, temperature: breachTemp, status: 'CRITICAL' } : s))
    );
    if (selectedSensor.id === breachSensorId) {
      setSelectedSensor((prev) => ({ ...prev, temperature: breachTemp, status: 'CRITICAL' }));
      setChartData((prev) => [
        ...prev,
        {
          time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
          temperature: breachTemp,
          humidity: selectedSensor.humidity,
        },
      ]);
    }

    // 2. Kích hoạt cảnh báo mới (OPEN)
    const newAlertId = `alt-${Date.now()}`;
    const newAlert: AlertItem = {
      id: newAlertId,
      sensorId: breachSensorId,
      sensorCode: 'SENSOR-0001',
      zone: 'Kho Đông A',
      alertType: 'TEMP_HIGH',
      severity: 'CRITICAL',
      status: 'OPEN',
      triggerValue: breachTemp,
      thresholdValue: -18.0,
      raisedAt: new Date().toISOString(),
    };

    setAlerts((prev) => [newAlert, ...prev]);
    setActiveTab('alerts'); // Tự động chuyển sang tab Cảnh báo để kỹ thuật viên nhìn thấy ngay
  };

  // Handler: Giả lập Mất Sóng (Signal Lost sau 3 chu kỳ đo)
  const handleTriggerSignalLost = () => {
    const lostSensorId = 's-026';
    setSensors((prev) =>
      prev.map((s) => (s.id === lostSensorId ? { ...s, status: 'LOST_SIGNAL' } : s))
    );

    const newAlert: AlertItem = {
      id: `alt-lost-${Date.now()}`,
      sensorId: lostSensorId,
      sensorCode: 'SENSOR-0026',
      zone: 'Kho Đông Sâu B',
      alertType: 'SIGNAL_LOST',
      severity: 'CRITICAL',
      status: 'OPEN',
      triggerValue: 0,
      thresholdValue: 0,
      raisedAt: new Date().toISOString(),
    };
    setAlerts((prev) => [newAlert, ...prev]);
  };

  // Handler: Đặt lại an toàn
  const handleResetNormal = () => {
    setSensors(INITIAL_SENSORS);
    setSelectedSensor(INITIAL_SENSORS[0]);
  };

  // Handler: Mở modal tiếp nhận (Acknowledge)
  const handleOpenAcknowledge = (alertId: string) => {
    setActiveActionAlertId(alertId);
    setActiveActionType('ACKNOWLEDGE');
    setActionModalOpen(true);
  };

  // Handler: Mở modal xử lý (Resolve)
  const handleOpenResolve = (alertId: string) => {
    setActiveActionAlertId(alertId);
    setActiveActionType('RESOLVE');
    setActionModalOpen(true);
  };

  // Handler: Lưu tiếp nhận hoặc giải quyết kèm ghi chú & ghi AUDIT LOG
  const handleActionSubmit = (note: string) => {
    if (!activeActionAlertId) return;

    const actionTime = new Date().toISOString();
    const alertItem = alerts.find((a) => a.id === activeActionAlertId);

    if (activeActionType === 'ACKNOWLEDGE') {
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === activeActionAlertId
            ? {
                ...a,
                status: 'ACKNOWLEDGED',
                acknowledgedAt: actionTime,
                acknowledgedBy: currentRole === 'ADMIN' ? 'Quản Trị Viên' : currentRole === 'MANAGER' ? 'Trần Văn Quản Lý' : 'Lê Kỹ Thuật Viên',
                note,
              }
            : a
        )
      );

      // Ghi Audit Log trong cùng quy trình
      const newLog: AuditItem = {
        id: auditLogs.length + 1,
        userName: currentRole === 'ADMIN' ? 'Quản Trị Viên' : currentRole === 'MANAGER' ? 'Trần Văn Quản Lý' : 'Lê Kỹ Thuật Viên',
        action: 'ACKNOWLEDGE_ALERT',
        entityName: 'alerts',
        entityId: activeActionAlertId,
        oldValues: { status: 'OPEN' },
        newValues: { status: 'ACKNOWLEDGED', note },
        ipAddress: '192.168.1.100',
        createdAt: actionTime,
      };
      setAuditLogs((prev) => [newLog, ...prev]);
    } else {
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === activeActionAlertId
            ? {
                ...a,
                status: 'RESOLVED',
                resolvedAt: actionTime,
                note,
              }
            : a
        )
      );

      // Phục hồi cảm biến về an toàn
      if (alertItem) {
        setSensors((prev) =>
          prev.map((s) => (s.id === alertItem.sensorId ? { ...s, temperature: -21.4, status: 'ACTIVE' } : s))
        );
        if (selectedSensor.id === alertItem.sensorId) {
          setSelectedSensor((prev) => ({ ...prev, temperature: -21.4, status: 'ACTIVE' }));
        }
      }

      // Ghi Audit Log
      const newLog: AuditItem = {
        id: auditLogs.length + 1,
        userName: currentRole === 'ADMIN' ? 'Quản Trị Viên' : currentRole === 'MANAGER' ? 'Trần Văn Quản Lý' : 'Lê Kỹ Thuật Viên',
        action: 'RESOLVE_ALERT',
        entityName: 'alerts',
        entityId: activeActionAlertId,
        oldValues: { status: 'ACKNOWLEDGED' },
        newValues: { status: 'RESOLVED', note },
        ipAddress: '192.168.1.100',
        createdAt: actionTime,
      };
      setAuditLogs((prev) => [newLog, ...prev]);
    }

    setActionModalOpen(false);
  };

  // Handler: Cập nhật ngưỡng giám sát & ghi AUDIT LOG
  const handleSaveThreshold = (
    sensorId: string,
    values: { tempMin: number; tempMax: number; humidityMin: number; humidityMax: number; reason: string }
  ) => {
    const actionTime = new Date().toISOString();
    const curSensor = sensors.find((s) => s.id === sensorId);
    if (!curSensor) return;

    const nextVer = curSensor.version + 1;

    setSensors((prev) =>
      prev.map((s) =>
        s.id === sensorId
          ? {
              ...s,
              tempMin: values.tempMin,
              tempMax: values.tempMax,
              humidityMin: values.humidityMin,
              humidityMax: values.humidityMax,
              version: nextVer,
            }
          : s
      )
    );

    if (selectedSensor.id === sensorId) {
      setSelectedSensor((prev) => ({
        ...prev,
        tempMin: values.tempMin,
        tempMax: values.tempMax,
        humidityMin: values.humidityMin,
        humidityMax: values.humidityMax,
        version: nextVer,
      }));
    }

    // GHI NHẬT KÝ KIỂM TOÁN (AUDIT_LOG)
    const newLog: AuditItem = {
      id: auditLogs.length + 1,
      userName: currentRole === 'ADMIN' ? 'Quản Trị Viên' : 'Trần Văn Quản Lý',
      action: 'UPDATE_THRESHOLD',
      entityName: 'thresholds',
      entityId: curSensor.code,
      oldValues: {
        version: curSensor.version,
        tempMin: curSensor.tempMin,
        tempMax: curSensor.tempMax,
      },
      newValues: {
        version: nextVer,
        tempMin: values.tempMin,
        tempMax: values.tempMax,
        reason: values.reason,
      },
      ipAddress: '192.168.1.100',
      createdAt: actionTime,
    };

    setAuditLogs((prev) => [newLog, ...prev]);
  };

  const openAlertCount = alerts.filter((a) => a.status === 'OPEN').length;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* 1. Header Navigation */}
      <Header
        currentRole={currentRole}
        onRoleChange={setCurrentRole}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alertCount={openAlertCount}
      />

      {/* 2. Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Simulation Console Bar */}
        <SimulationBar
          onTriggerBreach={handleTriggerBreach}
          onTriggerSignalLost={handleTriggerSignalLost}
          onResetNormal={handleResetNormal}
        />

        {/* Overview Metric Cards (Always visible on top) */}
        <OverviewCards sensors={sensors} alerts={alerts} />

        {/* Tab 1: Tổng quan Kho (Overview) */}
        {activeTab === 'overview' && (
          <div>
            <RealtimeChart selectedSensor={selectedSensor} chartData={chartData} />
            <SensorList
              sensors={sensors}
              selectedSensorId={selectedSensor.id}
              userRole={currentRole}
              onSelectSensor={setSelectedSensor}
              onOpenThresholdModal={(s) => {
                setSensorForThreshold(s);
                setThresholdModalOpen(true);
              }}
            />
            <AlertsTable
              alerts={alerts}
              userRole={currentRole}
              onAcknowledge={handleOpenAcknowledge}
              onResolve={handleOpenResolve}
            />
          </div>
        )}

        {/* Tab 2: Cảnh báo Realtime (Alerts) */}
        {activeTab === 'alerts' && (
          <div>
            <AlertsTable
              alerts={alerts}
              userRole={currentRole}
              onAcknowledge={handleOpenAcknowledge}
              onResolve={handleOpenResolve}
            />
          </div>
        )}

        {/* Tab 3: Cấu hình Ngưỡng (Thresholds) */}
        {activeTab === 'thresholds' && (
          <div>
            <SensorList
              sensors={sensors}
              selectedSensorId={selectedSensor.id}
              userRole={currentRole}
              onSelectSensor={setSelectedSensor}
              onOpenThresholdModal={(s) => {
                setSensorForThreshold(s);
                setThresholdModalOpen(true);
              }}
            />
          </div>
        )}

        {/* Tab 4: Lịch Hiệu chuẩn (Calibration) */}
        {activeTab === 'calibration' && (
          <CalibrationTab sensors={sensors} />
        )}

        {/* Tab 5: Nhật ký Kiểm toán (Audit Logs) */}
        {activeTab === 'audit' && (
          <AuditLogTab auditLogs={auditLogs} userRole={currentRole} />
        )}
      </main>

      {/* Modal Cấu hình Ngưỡng */}
      <ThresholdConfigModal
        isOpen={thresholdModalOpen}
        sensor={sensorForThreshold}
        userRole={currentRole}
        onClose={() => setThresholdModalOpen(false)}
        onSave={handleSaveThreshold}
      />

      {/* Modal Tiếp nhận / Xử lý Cảnh báo */}
      <ActionModal
        isOpen={actionModalOpen}
        title={activeActionType === 'ACKNOWLEDGE' ? 'Tiếp Nhận Cảnh Báo Sự Cố' : 'Giải Quyết & Đóng Cảnh Báo'}
        actionType={activeActionType}
        onClose={() => setActionModalOpen(false)}
        onSubmit={handleActionSubmit}
      />

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        ColdChain Monitoring System © 2026 - Hướng sự kiện, Idempotent, Chuẩn GDP/GSP Dược phẩm & Kho Lạnh.
      </footer>
    </div>
  );
}
