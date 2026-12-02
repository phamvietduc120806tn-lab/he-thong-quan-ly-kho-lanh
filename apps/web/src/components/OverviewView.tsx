import React, { useState } from 'react';
import { Thermometer, Droplets, Radio, ArrowRight, CheckCircle2 } from 'lucide-react';
import { SensorItem, AlertItem } from '../types';

interface OverviewViewProps {
  sensors: SensorItem[];
  alerts: AlertItem[];
  lastUpdated: string;
  isLive: boolean;
  onToggleLive: () => void;
  onSelectSensor: (sensorCode: string) => void;
  onGoToAlerts: (sensorCode?: string) => void;
}

interface DigitalMetricConfig {
  id: 'temp' | 'humidity';
  label: string;
  unit: string;
  valueText: string;
  minText: string;
  maxText: string;
  rangeText: string;
  isAlert: boolean;
  isLost: boolean;
  statusLabel: string;
  accentColor: string;
  footerText: string;
  footerActionCode?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const formatVi = (num: number, decimals = 1) =>
  num.toLocaleString('vi-VN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

export const OverviewView: React.FC<OverviewViewProps> = ({
  sensors,
  alerts,
  lastUpdated,
  isLive,
  onToggleLive,
  onSelectSensor,
  onGoToAlerts,
}) => {
  const [selectedZone, setSelectedZone] = useState<'A' | 'B' | 'C'>('A');
  const [selectedSensorFilter, setSelectedSensorFilter] = useState<string>('AVG_A');

  // Tính toán số liệu thống kê toàn hệ thống
  const normalCount = sensors.filter((s) => s.status === 'NORMAL').length;
  const breachCount = sensors.filter((s) => s.status === 'BREACH').length;
  const lostSignalCount = sensors.filter((s) => s.status === 'LOST_SIGNAL').length;

  const currentZoneSensors = sensors.filter((s) => s.zoneId === selectedZone);
  const activeZoneSensors = currentZoneSensors.filter((s) => s.status !== 'LOST_SIGNAL');
  const breachingZoneSensors = currentZoneSensors.filter((s) => s.status === 'BREACH');
  const lostZoneSensors = currentZoneSensors.filter((s) => s.status === 'LOST_SIGNAL');

  const focusedSensor =
    !selectedSensorFilter.startsWith('AVG_')
      ? currentZoneSensors.find((s) => s.code === selectedSensorFilter)
      : undefined;

  const zoneInfo = {
    A: { name: 'Kho A · Thực phẩm mát', range: 'Nhiệt độ 2 đến 8 °C · Độ ẩm 55 đến 75 %', count: '40 cảm biến' },
    B: { name: 'Kho B · Đông lạnh', range: 'Nhiệt độ -25 đến -18 °C · Độ ẩm 40 đến 80 %', count: '30 cảm biến' },
    C: { name: 'Kho C · Rau quả', range: 'Nhiệt độ 2 đến 10 °C · Độ ẩm 80 đến 95 %', count: '30 cảm biến' },
  }[selectedZone];

  const handleZoneSelect = (zone: 'A' | 'B' | 'C') => {
    setSelectedZone(zone);
    setSelectedSensorFilter(`AVG_${zone}`);
  };

  const handleFilterChange = (value: string) => {
    if (value.startsWith('AVG_')) {
      const z = value.replace('AVG_', '') as 'A' | 'B' | 'C';
      setSelectedZone(z);
      setSelectedSensorFilter(value);
      return;
    }
    const found = sensors.find((s) => s.code === value);
    if (found?.zoneId) setSelectedZone(found.zoneId);
    setSelectedSensorFilter(value);
  };

  // Tính toán chỉ số hiển thị cho 2 màn hình số thời gian thực
  const refSensor = focusedSensor || currentZoneSensors[0];
  const tempMinBound = refSensor?.tempMin ?? 2;
  const tempMaxBound = refSensor?.tempMax ?? 8;
  const humMinBound = refSensor?.humidityMin ?? 55;
  const humMaxBound = refSensor?.humidityMax ?? 75;

  const isFocusedLost = focusedSensor?.status === 'LOST_SIGNAL';

  const displayTemp = focusedSensor
    ? focusedSensor.temperature
    : activeZoneSensors.length > 0
    ? activeZoneSensors.reduce((sum, s) => sum + s.temperature, 0) / activeZoneSensors.length
    : 0;

  const displayHum = focusedSensor
    ? focusedSensor.humidity
    : activeZoneSensors.length > 0
    ? activeZoneSensors.reduce((sum, s) => sum + s.humidity, 0) / activeZoneSensors.length
    : 0;

  const zoneMinTemp = activeZoneSensors.length > 0 ? Math.min(...activeZoneSensors.map((s) => s.temperature)) : 0;
  const zoneMaxTemp = activeZoneSensors.length > 0 ? Math.max(...activeZoneSensors.map((s) => s.temperature)) : 0;
  const zoneMinHum = activeZoneSensors.length > 0 ? Math.min(...activeZoneSensors.map((s) => s.humidity)) : 0;
  const zoneMaxHum = activeZoneSensors.length > 0 ? Math.max(...activeZoneSensors.map((s) => s.humidity)) : 0;

  const isTempBreach = focusedSensor
    ? !isFocusedLost && (focusedSensor.status === 'BREACH' || focusedSensor.temperature > tempMaxBound || focusedSensor.temperature < tempMinBound)
    : breachingZoneSensors.length > 0;

  const isHumBreach = focusedSensor
    ? !isFocusedLost && (focusedSensor.humidity > humMaxBound || focusedSensor.humidity < humMinBound)
    : activeZoneSensors.some((s) => s.humidity > humMaxBound || s.humidity < humMinBound);

  const primaryBreachSensor = breachingZoneSensors[0];
  const primaryLostSensor = lostZoneSensors[0];

  const screens: DigitalMetricConfig[] = [
    {
      id: 'temp',
      label: 'MÀN HÌNH SỐ 1 · NHIỆT ĐỘ THỜI GIAN THỰC',
      unit: '°C',
      valueText: isFocusedLost ? '--.-' : formatVi(displayTemp, 1),
      minText: isFocusedLost ? '--' : `${formatVi(focusedSensor ? focusedSensor.temperature : zoneMinTemp, 1)} °C`,
      maxText: isFocusedLost ? '--' : `${formatVi(focusedSensor ? focusedSensor.temperature : zoneMaxTemp, 1)} °C`,
      rangeText: `${formatVi(tempMinBound, 0)} – ${formatVi(tempMaxBound, 0)} °C`,
      isAlert: isTempBreach,
      isLost: Boolean(isFocusedLost),
      statusLabel: isFocusedLost ? 'Mất tín hiệu' : isTempBreach ? 'Vượt ngưỡng' : 'Ổn định',
      accentColor: isFocusedLost ? 'text-amber-400' : isTempBreach ? 'text-rose-400' : 'text-emerald-400',
      footerText: isFocusedLost
        ? `${focusedSensor?.code} mất tín hiệu từ ${focusedSensor?.lastReadingTime}`
        : primaryBreachSensor && !focusedSensor
        ? `Cảnh báo: ${primaryBreachSensor.code} đang ở ${formatVi(primaryBreachSensor.temperature, 1)} °C (Vượt ngưỡng)`
        : focusedSensor
        ? `Đang theo dõi trực tiếp cảm biến ${focusedSensor.code}`
        : `${currentZoneSensors.length - breachingZoneSensors.length - lostZoneSensors.length}/${currentZoneSensors.length} cảm biến trong ngưỡng an toàn`,
      footerActionCode: focusedSensor ? focusedSensor.code : `AVG_${selectedZone}`,
      icon: Thermometer,
    },
    {
      id: 'humidity',
      label: 'MÀN HÌNH SỐ 2 · ĐỘ ẨM THỜI GIAN THỰC',
      unit: '%',
      valueText: isFocusedLost ? '--' : formatVi(displayHum, focusedSensor ? 0 : 1),
      minText: isFocusedLost ? '--' : `${formatVi(focusedSensor ? focusedSensor.humidity : zoneMinHum, 0)} %`,
      maxText: isFocusedLost ? '--' : `${formatVi(focusedSensor ? focusedSensor.humidity : zoneMaxHum, 0)} %`,
      rangeText: `${humMinBound} – ${humMaxBound} %`,
      isAlert: isHumBreach,
      isLost: Boolean(isFocusedLost),
      statusLabel: isFocusedLost ? 'Mất tín hiệu' : isHumBreach ? 'Ngoài ngưỡng' : 'Ổn định',
      accentColor: isFocusedLost ? 'text-amber-400' : isHumBreach ? 'text-rose-400' : 'text-sky-400',
      footerText: isFocusedLost
        ? `Không nhận được dữ liệu độ ẩm từ ${focusedSensor?.code}`
        : primaryLostSensor && !focusedSensor
        ? `Lưu ý: ${primaryLostSensor.code} mất tín hiệu từ ${primaryLostSensor.lastReadingTime}`
        : `Độ ẩm bảo quản thực phẩm ${zoneInfo.name.toLowerCase()} đạt chuẩn`,
      footerActionCode: focusedSensor ? focusedSensor.code : `AVG_${selectedZone}`,
      icon: Droplets,
    },
  ];

  const unackAlerts = alerts.filter((a) => a.status === 'UNACKNOWLEDGED');
  const breachA = sensors.filter((s) => s.zoneId === 'A' && s.status === 'BREACH').length;
  const breachB = sensors.filter((s) => s.zoneId === 'B' && s.status === 'BREACH').length;
  const breachC = sensors.filter((s) => s.zoneId === 'C' && s.status === 'BREACH').length;
  const firstLost = sensors.find((s) => s.status === 'LOST_SIGNAL');

  return (
    <div className="space-y-6">
      {/* 1. Header Title & Subtitle */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Tổng quan hệ thống</h2>
        <span className="text-xs text-slate-500">
          Kho lạnh thực phẩm · cập nhật {lastUpdated}, 30/11/2026
        </span>
      </div>

      {/* 2. Banner Trạng thái hệ thống */}
      {unackAlerts.length > 0 ? (
        <div className="bg-[#fff1f2] border border-red-200 rounded-xl p-4 sm:p-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="text-sm font-semibold text-slate-800">
            <span className="text-red-700">{unackAlerts.length} cảnh báo chưa xác nhận:</span>{' '}
            {unackAlerts.map((a) => a.sensorCode).join(', ')}
          </div>
          <button
            onClick={() => onGoToAlerts(unackAlerts[0]?.sensorCode)}
            className="bg-[#b91c1c] hover:bg-red-800 text-white font-medium text-sm px-6 py-2 rounded-lg transition-colors shadow-sm self-start sm:self-auto cursor-pointer"
          >
            Xử lý ngay
          </button>
        </div>
      ) : (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              Hệ thống vận hành ổn định: Toàn bộ {sensors.length}/{sensors.length} cảm biến nhiệt độ &amp; độ ẩm đang chạy trong ngưỡng an toàn.
            </span>
          </div>
          <span className="text-xs font-medium text-emerald-700 bg-white/80 border border-emerald-200 px-3 py-1 rounded-full self-start sm:self-auto">
            0 cảnh báo mở
          </span>
        </div>
      )}

      {/* 3. Bốn Card số liệu tóm tắt (KPIs) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Bình thường</p>
          <div className="mt-2 text-3xl font-bold text-emerald-700">{normalCount}</div>
          <p className="mt-1 text-xs text-slate-500">trên {sensors.length} cảm biến</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Vượt ngưỡng</p>
          <div className={`mt-2 text-3xl font-bold ${breachCount > 0 ? 'text-[#b91c1c]' : 'text-slate-800'}`}>
            {breachCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Kho A: {breachA} · Kho B: {breachB} · Kho C: {breachC}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Mất tín hiệu</p>
          <div className={`mt-2 text-3xl font-bold ${lostSignalCount > 0 ? 'text-[#b45309]' : 'text-slate-800'}`}>
            {lostSignalCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {firstLost ? `${firstLost.code} từ ${firstLost.lastReadingTime}` : 'Kết nối ổn định 100%'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Sắp đến hạn hiệu chuẩn</p>
          <div className="mt-2 text-3xl font-bold text-slate-800">5</div>
          <p className="mt-1 text-xs text-slate-500">trong 30 ngày tới</p>
        </div>
      </div>

      {/* 4. Hai màn hình số hiển thị Nhiệt độ & Độ ẩm theo thời gian thực */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-sm space-y-5">
        {/* Header & Bộ chọn kho + cảm biến */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center flex-wrap gap-2.5">
              <h3 className="text-lg font-bold text-slate-900">
                Màn hình số nhiệt độ &amp; độ ẩm thời gian thực
              </h3>
              <button
                type="button"
                onClick={onToggleLive}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                  isLive
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
                title="Bấm để tạm dừng / tiếp tục cập nhật thời gian thực"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isLive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                  }`}
                />
                <Radio className="w-3 h-3" />
                <span>{isLive ? `Trực tiếp · ${lastUpdated}` : 'Đã tạm dừng'}</span>
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {zoneInfo.range} · {zoneInfo.count}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['A', 'B', 'C'] as const).map((zoneKey) => {
              const labelMap = {
                A: 'Kho A · Thực phẩm mát',
                B: 'Kho B · Đông lạnh',
                C: 'Kho C · Rau quả',
              };
              return (
                <button
                  key={zoneKey}
                  type="button"
                  onClick={() => handleZoneSelect(zoneKey)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                    selectedZone === zoneKey
                      ? 'bg-[#0052cc] text-white shadow-sm font-semibold'
                      : 'border border-[#0052cc] text-[#0052cc] hover:bg-blue-50'
                  }`}
                >
                  {labelMap[zoneKey]}
                </button>
              );
            })}

            <select
              aria-label="Chọn cảm biến hiển thị trên màn hình số"
              value={selectedSensorFilter}
              onChange={(e) => handleFilterChange(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-300 rounded-full px-3 py-1.5 text-slate-700 cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#0052cc] font-medium"
            >
              <optgroup label="Trung bình theo kho">
                <option value="AVG_A">Trung bình Kho A · Thực phẩm mát</option>
                <option value="AVG_B">Trung bình Kho B · Đông lạnh</option>
                <option value="AVG_C">Trung bình Kho C · Rau quả</option>
              </optgroup>
              <optgroup label={`Cảm biến Kho ${selectedZone}`}>
                {currentZoneSensors.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code}
                    {s.status === 'BREACH' ? ' (Vượt ngưỡng)' : s.status === 'LOST_SIGNAL' ? ' (Mất tín hiệu)' : ''}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>

        {/* 2 Màn hình số song song: Nhiệt độ & Độ ẩm */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {screens.map((scr) => {
            const Icon = scr.icon;
            const badgeStyle = scr.isLost
              ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
              : scr.isAlert
              ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
              : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30';

            return (
              <div
                key={scr.id}
                className={`rounded-2xl bg-[#0b192c] text-white p-6 border shadow-md flex flex-col justify-between transition-colors ${
                  scr.isAlert
                    ? 'border-rose-500/70'
                    : scr.isLost
                    ? 'border-amber-500/60'
                    : 'border-slate-700/80'
                }`}
              >
                {/* Top bar của màn hình số */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-300">
                    <Icon className={`w-4 h-4 ${scr.accentColor}`} />
                    <span>{scr.label}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeStyle}`}>
                    {scr.statusLabel}
                  </span>
                </div>

                {/* Số LED / Digital trung tâm */}
                <div className="my-6 flex items-baseline justify-between gap-4">
                  <div className="flex items-baseline gap-2">
                    <span
                      className={`font-mono tabular-nums text-5xl sm:text-6xl font-extrabold tracking-tight ${scr.accentColor}`}
                    >
                      {scr.valueText}
                    </span>
                    <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-300">
                      {scr.unit}
                    </span>
                  </div>
                  <div className="text-right text-xs text-slate-400">
                    <div>{focusedSensor ? focusedSensor.code : `Trung bình Kho ${selectedZone}`}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {focusedSensor ? focusedSensor.zoneName : zoneInfo.name}
                    </div>
                  </div>
                </div>

                {/* 3 ô thông số phụ bên trong màn hình số */}
                <div className="grid grid-cols-3 gap-2.5 bg-slate-900/70 border border-slate-800 rounded-xl p-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Thấp nhất</div>
                    <div className="font-mono tabular-nums text-sm font-bold text-slate-100 mt-0.5">
                      {scr.minText}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Cao nhất</div>
                    <div
                      className={`font-mono tabular-nums text-sm font-bold mt-0.5 ${
                        scr.isAlert ? 'text-rose-400' : 'text-slate-100'
                      }`}
                    >
                      {scr.maxText}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Ngưỡng chuẩn</div>
                    <div className="font-mono tabular-nums text-sm font-bold text-slate-200 mt-0.5">
                      {scr.rangeText}
                    </div>
                  </div>
                </div>

                {/* Footer trạng thái & nút xem chi tiết cảm biến */}
                <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <span className={scr.isAlert ? 'text-rose-300 font-medium' : 'text-slate-300'}>
                    {scr.footerText}
                  </span>
                  {scr.footerActionCode && (
                    <button
                      type="button"
                      onClick={() => onSelectSensor(scr.footerActionCode!)}
                      className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium shrink-0 cursor-pointer"
                    >
                      <span>Xem chi tiết</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
