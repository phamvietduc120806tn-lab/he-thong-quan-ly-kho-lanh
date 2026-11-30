import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Legend,
} from 'recharts';
import { SensorItem } from '../types';

interface RealtimeChartProps {
  selectedSensor: SensorItem;
  chartData: { time: string; temperature: number; humidity: number }[];
}

export const RealtimeChart: React.FC<RealtimeChartProps> = ({ selectedSensor, chartData }) => {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-2">
        <div>
          <div className="flex items-center space-x-2">
            <h3 className="font-bold text-slate-800 text-base">
              Biểu đồ Giám sát: {selectedSensor.name} ({selectedSensor.code})
            </h3>
            <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-medium">
              Khu: {selectedSensor.zone}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Ngưỡng cho phép: {selectedSensor.tempMin}°C đến {selectedSensor.tempMax}°C | Độ ẩm: {selectedSensor.humidityMin}% - {selectedSensor.humidityMax}%
          </p>
        </div>
        <div className="flex items-center space-x-4">
          <div className="text-right">
            <span className="text-xs text-slate-400 block">Hiện tại</span>
            <span className={`text-lg font-bold ${
              selectedSensor.temperature > selectedSensor.tempMax || selectedSensor.temperature < selectedSensor.tempMin
                ? 'text-red-600'
                : 'text-emerald-600'
            }`}>
              {selectedSensor.temperature.toFixed(1)}°C
            </span>
          </div>
          <div className="text-right border-l pl-4 border-slate-200">
            <span className="text-xs text-slate-400 block">Độ ẩm</span>
            <span className="text-lg font-bold text-blue-600">
              {selectedSensor.humidity.toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      <div className="h-72 w-full pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} tickLine={false} />
            <YAxis yAxisId="temp" domain={[selectedSensor.tempMin - 5, selectedSensor.tempMax + 5]} stroke="#ef4444" fontSize={11} tickLine={false} unit="°C" />
            <YAxis yAxisId="hum" orientation="right" domain={[0, 100]} stroke="#3b82f6" fontSize={11} tickLine={false} unit="%" />
            <Tooltip
              contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
            />
            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />

            {/* Threshold Reference Lines */}
            <ReferenceLine yAxisId="temp" y={selectedSensor.tempMax} label={{ value: `Max ${selectedSensor.tempMax}°C`, fill: '#dc2626', fontSize: 10 }} stroke="#dc2626" strokeDasharray="4 4" />
            <ReferenceLine yAxisId="temp" y={selectedSensor.tempMin} label={{ value: `Min ${selectedSensor.tempMin}°C`, fill: '#2563eb', fontSize: 10 }} stroke="#2563eb" strokeDasharray="4 4" />

            <Line yAxisId="temp" type="monotone" dataKey="temperature" name="Nhiệt độ (°C)" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 6 }} />
            <Line yAxisId="hum" type="monotone" dataKey="humidity" name="Độ ẩm (%)" stroke="#3b82f6" strokeWidth={1.5} dot={false} strokeDasharray="3 3" />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
