import { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { OverviewView } from './components/OverviewView';
import { AlertsView } from './components/AlertsView';
import { SensorDetailView } from './components/SensorDetailView';
import { ThresholdCalibrationView } from './components/ThresholdCalibrationView';
import { AuditLogView } from './components/AuditLogView';
import { ReportsView } from './components/ReportsView';
import { MobileAlertModal } from './components/MobileAlertModal';
import {
  generateInitialSensors,
  getSensorChartData,
  INITIAL_ALERTS,
  INITIAL_CALIBRATIONS,
  INITIAL_AUDIT_LOGS,
} from './data/mockData';
import { UserRole, SensorItem, AlertItem, AuditItem, CalibrationItem, SensorHistoryPoint } from './types';

const ZONE_KEYS: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];

function computeZoneAveragePoint(
  sensors: SensorItem[],
  zoneId: 'A' | 'B' | 'C',
  time: string
): SensorHistoryPoint {
  const zoneSensors = sensors.filter((s) => s.zoneId === zoneId && s.status !== 'LOST_SIGNAL');
  if (zoneSensors.length === 0) return { time, temp: 0, humidity: 0 };
  const avgTemp = zoneSensors.reduce((sum, s) => sum + s.temperature, 0) / zoneSensors.length;
  const avgHum = zoneSensors.reduce((sum, s) => sum + s.humidity, 0) / zoneSensors.length;
  return {
    time,
    temp: Number(avgTemp.toFixed(1)),
    humidity: Number(avgHum.toFixed(1)),
  };
}

export default function App() {
  const [currentRole, setCurrentRole] = useState<UserRole>('MANAGER');
  const [activeTab, setActiveTab] = useState<string>('overview');

  const [sensors, setSensors] = useState<SensorItem[]>(generateInitialSensors());
  const [sensorHistories, setSensorHistories] = useState<Record<string, SensorHistoryPoint[]>>(() => {
    const initialSensors = generateInitialSensors();
    const map: Record<string, SensorHistoryPoint[]> = {};
    for (const s of initialSensors) {
      map[s.code] = getSensorChartData(s);
    }
    for (const z of ZONE_KEYS) {
      const zoneSensors = initialSensors.filter((s) => s.zoneId === z);
      const sampleLen = zoneSensors[0] ? map[zoneSensors[0].code].length : 0;
      map[`AVG_${z}`] = Array.from({ length: sampleLen }, (_, idx) => {
        const time = map[zoneSensors[0].code][idx].time;
        const avgT = zoneSensors.reduce((sum, s) => sum + map[s.code][idx].temp, 0) / zoneSensors.length;
        const avgH = zoneSensors.reduce((sum, s) => sum + map[s.code][idx].humidity, 0) / zoneSensors.length;
        return {
          time,
          temp: Number(avgT.toFixed(1)),
          humidity: Number(avgH.toFixed(1)),
        };
      });
    }
    return map;
  });
  const [alerts, setAlerts] = useState<AlertItem[]>(INITIAL_ALERTS);
  const [selectedAlertId, setSelectedAlertId] = useState<string>('alt-001');
  const [selectedSensorCode, setSelectedSensorCode] = useState<string>('AVG_A');
  const [calibrations] = useState<CalibrationItem[]>(INITIAL_CALIBRATIONS);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>(INITIAL_AUDIT_LOGS);
  const [lastUpdated, setLastUpdated] = useState<string>(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );
  const [isLive, setIsLive] = useState<boolean>(true);

  // Cập nhật số đo nhiệt độ & độ ẩm theo thời gian thực mỗi 2 giây, đồng bộ với lịch sử 2 biểu đồ
  useEffect(() => {
    if (!isLive) return;
    const timer = setInterval(() => {
      const nowTime = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setLastUpdated(nowTime);

      setSensors((prevSensors) => {
        const nextSensors = prevSensors.map((s) => {
          const tempDelta = (Math.random() - 0.5) * 0.4;
          const humStep = Math.floor(Math.random() * 3) - 1; // -1, 0, or +1

          const safeTempMin = Number((s.tempMin + 0.5).toFixed(1));
          const safeTempMax = Number((s.tempMax - 0.5).toFixed(1));
          const nextTemp = Number(
            Math.min(safeTempMax, Math.max(safeTempMin, s.temperature + tempDelta)).toFixed(1)
          );

          const safeHumMin = Math.round(s.humidityMin + 2);
          const safeHumMax = Math.round(s.humidityMax - 2);
          const nextHum = Math.min(safeHumMax, Math.max(safeHumMin, s.humidity + humStep));

          return {
            ...s,
            status: 'NORMAL' as const,
            temperature: nextTemp,
            humidity: nextHum,
            lastReadingTime: nowTime,
          };
        });

        setSensorHistories((prevHist) => {
          const updated: Record<string, SensorHistoryPoint[]> = { ...prevHist };
          for (const s of nextSensors) {
            const existing = updated[s.code] || [];
            updated[s.code] = [
              ...existing.slice(-23),
              { time: nowTime, temp: s.temperature, humidity: s.humidity },
            ];
          }
          for (const z of ZONE_KEYS) {
            const avgKey = `AVG_${z}`;
            const existingAvg = updated[avgKey] || [];
            updated[avgKey] = [
              ...existingAvg.slice(-23),
              computeZoneAveragePoint(nextSensors, z, nowTime),
            ];
          }
          return updated;
        });

        return nextSensors;
      });
    }, 2000);

    return () => clearInterval(timer);
  }, [isLive]);

  // Modal hiển thị mobile alert (Ảnh 7)
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);

  // Điều hướng xem cảnh báo từ banner hoặc card cảm biến
  const handleGoToAlerts = (sensorCode?: string) => {
    if (sensorCode) {
      const match = alerts.find((a) => a.sensorCode === sensorCode);
      if (match) setSelectedAlertId(match.id);
    }
    setActiveTab('alerts');
  };

  // Điều hướng xem chi tiết cảm biến khi click vào ô trong bản đồ cảm biến
  const handleSelectSensor = (sensorCode: string) => {
    setSelectedSensorCode(sensorCode);
    setActiveTab('sensor-detail');
  };

  // Xử lý xác nhận cảnh báo
  const handleAcknowledgeAlert = (alertId: string) => {
    const timeStr = '10:35';
    const actorName = currentRole === 'MANAGER' ? 'Lan (Quản lý)' : 'Minh (KTV)';

    setAlerts((prev) =>
      prev.map((a) => {
        if (a.id === alertId) {
          return {
            ...a,
            status: 'IN_PROGRESS',
            history: [
              ...a.history,
              {
                time: timeStr,
                action: `${actorName} đã xác nhận cảnh báo`,
                actor: actorName,
              },
            ],
          };
        }
        return a;
      })
    );

    const alertItem = alerts.find((a) => a.id === alertId);
    if (alertItem) {
      const newAuditLog: AuditItem = {
        id: auditLogs.length + 1,
        time: `30/11 ${timeStr}`,
        actor: actorName,
        action: 'Xác nhận',
        target: alertItem.sensorCode,
        details: 'Chưa xác nhận → Đang xử lý',
      };
      setAuditLogs((prev) => [newAuditLog, ...prev]);
    }
  };

  // Xử lý giải quyết đóng cảnh báo
  const handleResolveAlert = (alertId: string) => {
    const timeStr = '10:45';
    const actorName = currentRole === 'MANAGER' ? 'Lan (Quản lý)' : 'Minh (KTV)';
    const alertItem = alerts.find((a) => a.id === alertId);

    setAlerts((prev) =>
      prev.map((a) => {
        if (a.id === alertId) {
          return {
            ...a,
            status: 'RESOLVED',
            history: [
              ...a.history,
              {
                time: timeStr,
                action: `${actorName} xử lý xong, nhiệt độ ổn định`,
                actor: actorName,
              },
            ],
          };
        }
        return a;
      })
    );

    if (alertItem) {
      // Phục hồi cảm biến về NORMAL
      setSensors((prev) =>
        prev.map((s) => (s.code === alertItem.sensorCode ? { ...s, status: 'NORMAL', temperature: 5.0 } : s))
      );

      const newAuditLog: AuditItem = {
        id: auditLogs.length + 1,
        time: `30/11 ${timeStr}`,
        actor: actorName,
        action: 'Xử lý xong',
        target: alertItem.sensorCode,
        details: 'Đã khắc phục sự cố, nhiệt độ ổn định',
      };
      setAuditLogs((prev) => [newAuditLog, ...prev]);
    }
  };

  // Xử lý lưu ngưỡng nhiệt độ & độ ẩm mới
  const handleSaveThreshold = (values: {
    zone: string;
    tempMin: number;
    tempMax: number;
    humidityMin: number;
    humidityMax: number;
    reason: string;
  }) => {
    const timeStr = '10:42';
    const actorName = currentRole === 'MANAGER' ? 'Lan (Quản lý)' : 'Minh (KTV)';
    const zoneCode = values.zone.replace('Kho ', '') as 'A' | 'B' | 'C';

    setSensors((prev) =>
      prev.map((s) =>
        s.zoneId === zoneCode
          ? {
              ...s,
              tempMin: values.tempMin,
              tempMax: values.tempMax,
              humidityMin: values.humidityMin,
              humidityMax: values.humidityMax,
              version: s.version + 1,
            }
          : s
      )
    );

    const newAuditLog: AuditItem = {
      id: auditLogs.length + 1,
      time: `30/11 ${timeStr}`,
      actor: actorName,
      action: 'Đổi ngưỡng',
      target: values.zone,
      details: `Nhiệt độ ${values.tempMin}–${values.tempMax} °C, Độ ẩm ${values.humidityMin}–${values.humidityMax} % (${values.reason})`,
    };

    setAuditLogs((prev) => [newAuditLog, ...prev]);
  };

  // Đếm cảnh báo đang mở (chưa xác nhận hoặc đang xử lý)
  const openAlertsCount = alerts.filter((a) => a.status !== 'RESOLVED').length;

  return (
    <div className="min-h-screen bg-[#f0f4f8] flex flex-col font-sans text-slate-800">
      {/* 1. Header Navigation */}
      <Header
        currentRole={currentRole}
        onRoleChange={setCurrentRole}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alertCount={openAlertsCount}
        onOpenMobileView={() => setIsMobileModalOpen(true)}
      />

      {/* 2. Nội dung chính tương ứng các Tab */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Tab 1: Tổng quan (Ảnh 1) */}
        {activeTab === 'overview' && (
          <OverviewView
            sensors={sensors}
            alerts={alerts}
            lastUpdated={lastUpdated}
            isLive={isLive}
            onToggleLive={() => setIsLive((prev) => !prev)}
            onSelectSensor={handleSelectSensor}
            onGoToAlerts={handleGoToAlerts}
          />
        )}

        {/* Tab 2: Cảnh báo (Ảnh 2) */}
        {activeTab === 'alerts' && (
          <AlertsView
            alerts={alerts.filter((a) => a.status !== 'RESOLVED')}
            selectedAlertId={selectedAlertId}
            onSelectAlert={setSelectedAlertId}
            onAcknowledgeAlert={handleAcknowledgeAlert}
            onResolveAlert={handleResolveAlert}
          />
        )}

        {/* Tab 3: Cảm biến & Biểu đồ (Ảnh 3) */}
        {activeTab === 'sensor-detail' && (
          <SensorDetailView
            sensors={sensors}
            selectedSensorCode={selectedSensorCode}
            chartData={sensorHistories[selectedSensorCode] || []}
            lastUpdated={lastUpdated}
            isLive={isLive}
            onToggleLive={() => setIsLive((prev) => !prev)}
            onSelectSensorCode={setSelectedSensorCode}
            onOpenAlert={handleGoToAlerts}
          />
        )}

        {/* Tab 4: Ngưỡng & hiệu chuẩn (Ảnh 4) */}
        {activeTab === 'thresholds' && (
          <ThresholdCalibrationView
            calibrations={calibrations}
            onSaveThreshold={handleSaveThreshold}
          />
        )}

        {/* Tab 5: Nhật ký kiểm toán (Ảnh 5) */}
        {activeTab === 'audit' && (
          <AuditLogView logs={auditLogs} />
        )}

        {/* Tab 6: Báo cáo (Ảnh 6) */}
        {activeTab === 'reports' && (
          <ReportsView />
        )}
      </main>

      {/* 3. Modal xem trước Mobile Alert dạng thiết bị di động (Ảnh 7) */}
      <MobileAlertModal
        isOpen={isMobileModalOpen}
        sensor={sensors.find((s) => s.code === selectedSensorCode) || sensors[0]}
        onClose={() => setIsMobileModalOpen(false)}
        onAcknowledge={handleAcknowledgeAlert}
      />
    </div>
  );
}
