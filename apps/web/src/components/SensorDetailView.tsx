import React from 'react';
import { Radio, Thermometer, Droplets } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import { SensorItem, SensorHistoryPoint } from '../types';

interface SensorDetailViewProps {
  sensors: SensorItem[];
  selectedSensorCode: string;
  chartData: SensorHistoryPoint[];
  lastUpdated: string;
  isLive: boolean;
  onToggleLive: () => void;
  onSelectSensorCode: (code: string) => void;
  onOpenAlert: (sensorCode: string) => void;
}

interface RealtimeMetricChartProps {
  title: string;
  unit: '°C' | '%';
  dataKey: 'temp' | 'humidity';
  data: SensorHistoryPoint[];
  minBound: number;
  maxBound: number;
  currentValue: number;
  isBreach: boolean;
  isLost: boolean;
  lineColor: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ZONE_LABELS: Record<'A' | 'B' | 'C', string> = {
  A: 'Kho A · Thực phẩm mát',
  B: 'Kho B · Đông lạnh',
  C: 'Kho C · Rau quả',
};

const formatVi = (num: number, decimals = 1) =>
  num.toLocaleString('vi-VN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

const formatMetric = (val: number, unit: '°C' | '%') =>
  formatVi(val, unit === '°C' || !Number.isInteger(val) ? 1 : 0);

const RealtimeMetricChart: React.FC<RealtimeMetricChartProps> = ({
  title,
  unit,
  dataKey,
  data,
  minBound,
  maxBound,
  currentValue,
  isBreach,
  isLost,
  lineColor,
  icon: Icon,
}) => {
  const values = data.map((d) => d[dataKey]);
  const rawMin = values.length > 0 ? Math.min(minBound, ...values) : minBound;
  const rawMax = values.length > 0 ? Math.max(maxBound, ...values) : maxBound;
  const pad = unit === '°C' ? 2 : 5;
  const domainMin = unit === '°C' ? Math.floor(rawMin - pad) : Math.max(0, Math.floor(rawMin - pad));
  const domainMax = unit === '°C' ? Math.ceil(rawMax + pad) : Math.min(100, Math.ceil(rawMax + pad));

  const renderLastDot = (props: any) => {
    const { cx, cy, index, payload } = props;
    if (index !== data.length - 1 || cx === undefined || cy === undefined) {
      return <g key={`dot-${dataKey}-${index}`} />;
    }
    const dotColor = isLost ? '#d97706' : isBreach ? '#b91c1c' : lineColor;
    const val = payload[dataKey];
    return (
      <g key={`dot-${dataKey}-${index}`}>
        <circle cx={cx} cy={cy} r={6} fill={dotColor} stroke="#fff" strokeWidth={2} />
        <text
          x={cx - 6}
          y={cy - 12}
          fill={dotColor}
          fontSize={12}
          fontWeight="bold"
          textAnchor="middle"
        >
          {formatMetric(val, unit)}
        </text>
      </g>
    );
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-sm flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Icon className={`w-4 h-4 ${isBreach ? 'text-[#b91c1c]' : 'text-[#0052cc]'}`} />
          <h3 className="text-sm sm:text-base font-bold text-slate-900">{title}</h3>
        </div>
        <span
          className={`font-mono tabular-nums text-sm font-bold px-2.5 py-0.5 rounded-md border ${
            isLost
              ? 'bg-amber-50 text-amber-700 border-amber-200'
              : isBreach
              ? 'bg-red-50 text-[#b91c1c] border-red-200'
              : 'bg-slate-900 text-emerald-400 border-slate-700'
          }`}
        >
          {isLost ? '--' : `${formatMetric(currentValue, unit)} ${unit}`}
        </span>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 24, right: 24, left: -8, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis
              dataKey="time"
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
              minTickGap={28}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[domainMin, domainMax]}
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              formatter={(val: number) => [
                `${formatMetric(val, unit)} ${unit}`,
                unit === '°C' ? 'Nhiệt độ' : 'Độ ẩm',
              ]}
              labelFormatter={(lbl) => `Thời gian: ${lbl}`}
              contentStyle={{
                backgroundColor: '#0f172a',
                color: '#fff',
                borderRadius: '6px',
                fontSize: '12px',
              }}
            />

            <ReferenceArea y1={minBound} y2={maxBound} fill="#e6f4ea" fillOpacity={0.8} />

            <ReferenceLine
              y={maxBound}
              stroke="#b91c1c"
              strokeDasharray="4 4"
              label={{
                value: `Ngưỡng trên (${maxBound}${unit})`,
                position: 'top',
                fill: '#b91c1c',
                fontSize: 11,
                offset: 4,
              }}
            />

            <ReferenceLine
              y={minBound}
              stroke="#0284c7"
              strokeDasharray="4 4"
              label={{
                value: `Ngưỡng dưới (${minBound}${unit})`,
                position: 'bottom',
                fill: '#0284c7',
                fontSize: 11,
                offset: 4,
              }}
            />

            <Line
              type="monotone"
              dataKey={dataKey}
              stroke={lineColor}
              strokeWidth={2.5}
              isAnimationActive={false}
              dot={renderLastDot}
              activeDot={{ r: 5, fill: isBreach ? '#b91c1c' : lineColor }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export const SensorDetailView: React.FC<SensorDetailViewProps> = ({
  sensors,
  selectedSensorCode,
  chartData,
  lastUpdated,
  isLive,
  onToggleLive,
  onSelectSensorCode,
  onOpenAlert,
}) => {
  const isZoneAverage = selectedSensorCode.startsWith('AVG_');
  const zoneKey = isZoneAverage ? (selectedSensorCode.replace('AVG_', '') as 'A' | 'B' | 'C') : null;

  const sensor: SensorItem = React.useMemo(() => {
    if (zoneKey) {
      const zoneSensors = sensors.filter((s) => s.zoneId === zoneKey);
      const ref = zoneSensors[0] || sensors[0];
      const avgTemp = zoneSensors.reduce((sum, s) => sum + s.temperature, 0) / Math.max(1, zoneSensors.length);
      const avgHum = zoneSensors.reduce((sum, s) => sum + s.humidity, 0) / Math.max(1, zoneSensors.length);
      return {
        ...ref,
        id: `avg-${zoneKey}`,
        code: `AVG_${zoneKey}`,
        name: `Trung bình ${ZONE_LABELS[zoneKey]}`,
        zoneName: ZONE_LABELS[zoneKey],
        temperature: Number(avgTemp.toFixed(1)),
        humidity: Number(avgHum.toFixed(1)),
        status: 'NORMAL',
      };
    }
    return sensors.find((s) => s.code === selectedSensorCode) || sensors[0];
  }, [sensors, selectedSensorCode, zoneKey]);

  const isLost = sensor.status === 'LOST_SIGNAL';
  const isTempBreach = !isLost && (sensor.status === 'BREACH' || sensor.temperature > sensor.tempMax || sensor.temperature < sensor.tempMin);
  const isHumBreach = !isLost && (sensor.humidity > sensor.humidityMax || sensor.humidity < sensor.humidityMin);
  const zoneSensorCount = zoneKey ? sensors.filter((s) => s.zoneId === zoneKey).length : 0;

  return (
    <div className="space-y-6">
      {/* Tiêu đề & Chọn cảm biến + Trạng thái đồng bộ trực tiếp */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center flex-wrap gap-3">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              {isZoneAverage ? `Trung bình ${sensor.zoneName}` : `${sensor.code} · ${sensor.zoneName}`}
            </h2>
            <select
              value={selectedSensorCode}
              onChange={(e) => onSelectSensorCode(e.target.value)}
              className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1 text-slate-700 cursor-pointer focus:ring-1 focus:ring-blue-500 font-medium"
            >
              <optgroup label="Trung bình theo kho">
                <option value="AVG_A">Trung bình Kho A · Thực phẩm mát</option>
                <option value="AVG_B">Trung bình Kho B · Đông lạnh</option>
                <option value="AVG_C">Trung bình Kho C · Rau quả</option>
              </optgroup>
              <optgroup label="Cảm biến chi tiết">
                {sensors.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} ({s.zoneName})
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              type="button"
              onClick={onToggleLive}
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                isLive
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
              title="Đồng bộ thời gian thực với màn hình số tại Tổng quan"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isLive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <Radio className="w-3 h-3" />
              <span>{isLive ? `Đồng bộ trực tiếp · ${lastUpdated}` : 'Đã tạm dừng'}</span>
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {isZoneAverage
              ? `Trung bình cộng ${zoneSensorCount} cảm biến · Gateway ${sensor.gateway || 'GW-A1'} · đồng bộ theo màn hình số`
              : `Gateway ${sensor.gateway || 'GW-A1'} · chu kỳ gửi ${sensor.intervalSec || 30} giây · đồng bộ theo màn hình số`}
          </p>
        </div>
      </div>

      {/* 4 Card thông số phía trên */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className={`rounded-xl border p-5 shadow-sm transition-colors ${
            isTempBreach ? 'border-red-300 bg-[#fff5f5]' : 'border-slate-200/90 bg-white'
          }`}
        >
          <p className="text-xs text-slate-600 font-medium">
            {isZoneAverage ? 'Nhiệt độ trung bình' : 'Nhiệt độ hiện tại'}
          </p>
          <div
            className={`mt-2 text-3xl font-bold font-mono tabular-nums ${
              isTempBreach ? 'text-[#b91c1c]' : 'text-slate-800'
            }`}
          >
            {isLost ? '--' : `${formatVi(sensor.temperature, 1)} °C`}
          </div>
          <p className={`mt-1 text-xs ${isTempBreach ? 'text-red-600 font-medium' : 'text-slate-500'}`}>
            {isLost
              ? 'Mất tín hiệu'
              : isTempBreach
              ? `Vượt ngưỡng (${sensor.tempMin} đến ${sensor.tempMax} °C)`
              : `Ngưỡng ${sensor.tempMin} đến ${sensor.tempMax} °C`}
          </p>
        </div>

        <div
          className={`rounded-xl border p-5 shadow-sm transition-colors ${
            isHumBreach ? 'border-red-300 bg-[#fff5f5]' : 'border-slate-200/90 bg-white'
          }`}
        >
          <p className="text-xs text-slate-500 font-medium">
            {isZoneAverage ? 'Độ ẩm trung bình' : 'Độ ẩm hiện tại'}
          </p>
          <div
            className={`mt-2 text-3xl font-bold font-mono tabular-nums ${
              isHumBreach ? 'text-[#b91c1c]' : 'text-slate-800'
            }`}
          >
            {isLost ? '--' : `${formatVi(sensor.humidity, isZoneAverage ? 1 : 0)} %`}
          </div>
          <p className={`mt-1 text-xs ${isHumBreach ? 'text-red-600 font-medium' : 'text-slate-500'}`}>
            Ngưỡng {sensor.humidityMin} đến {sensor.humidityMax} %
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Mẫu cuối nhận</p>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-800">
            {sensor.lastReadingTime || lastUpdated}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {isLost ? 'Mất kết nối quá 3 chu kỳ' : 'Kết nối ổn định'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Hiệu chuẩn tiếp theo</p>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-800">
            {sensor.calibrationDueDate}
          </div>
          <p className="mt-1 text-xs text-slate-500">Còn {sensor.daysRemaining || 15} ngày</p>
        </div>
      </div>

      {/* 2 Biểu đồ Nhiệt độ & Độ ẩm chạy song song theo thời gian thực */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RealtimeMetricChart
          title="Nhiệt độ theo thời gian thực (°C)"
          unit="°C"
          dataKey="temp"
          data={chartData}
          minBound={sensor.tempMin}
          maxBound={sensor.tempMax}
          currentValue={sensor.temperature}
          isBreach={isTempBreach}
          isLost={isLost}
          lineColor="#1e293b"
          icon={Thermometer}
        />

        <RealtimeMetricChart
          title="Độ ẩm theo thời gian thực (%)"
          unit="%"
          dataKey="humidity"
          data={chartData}
          minBound={sensor.humidityMin}
          maxBound={sensor.humidityMax}
          currentValue={sensor.humidity}
          isBreach={isHumBreach}
          isLost={isLost}
          lineColor="#0284c7"
          icon={Droplets}
        />
      </div>

      {/* Nút mở cảnh báo */}
      <div>
        <button
          onClick={() => onOpenAlert(sensor.code)}
          className="bg-[#0052cc] hover:bg-blue-700 text-white font-medium text-sm px-5 py-2.5 rounded-lg transition-colors cursor-pointer shadow-sm"
        >
          Mở cảnh báo của cảm biến này
        </button>
      </div>
    </div>
  );
};
