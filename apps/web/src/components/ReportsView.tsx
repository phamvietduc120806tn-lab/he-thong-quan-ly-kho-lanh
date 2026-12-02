import React, { useState } from 'react';
import { INITIAL_REPORTS_DAY, INITIAL_REPORTS_MONTH } from '../data/mockData';

export const ReportsView: React.FC = () => {
  const [filterType, setFilterType] = useState<'day' | 'month'>('day');

  const reportData = filterType === 'day' ? INITIAL_REPORTS_DAY : INITIAL_REPORTS_MONTH;

  // Xuất file CSV thật
  const handleExportCSV = () => {
    const headers = ['Kho', 'Thap nhat', 'Trung binh', 'Cao nhat', 'Do am TB', 'Phut vuot nguong', 'Mau nhan du'];
    const rows = reportData.map((r) => [
      `"${r.zoneName}"`,
      `"${r.minTemp}"`,
      `"${r.avgTemp}"`,
      `"${r.maxTemp}"`,
      `"${r.avgHumidity}"`,
      r.breachMinutes,
      `"${r.sampleCompleteness}"`,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Bao_cao_kho_lanh_thuc_pham_${filterType === 'day' ? '29-11-2026' : 'Thang-10-2026'}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Xuất PDF / In
  const handleExportPDF = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Tiêu đề & Subtitle */}
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Báo cáo</h2>
        <p className="text-xs text-slate-500 mt-1">
          Dữ liệu mẫu · tổng hợp nhiệt độ &amp; độ ẩm kho lạnh thực phẩm, không ảnh hưởng luồng cảnh báo
        </p>
      </div>

      {/* Action Bar: Filter & Export buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Bộ lọc khoảng thời gian */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setFilterType('day')}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
              filterType === 'day'
                ? 'bg-[#0052cc] text-white shadow-sm font-semibold'
                : 'border border-[#0052cc] text-[#0052cc] hover:bg-blue-50'
            }`}
          >
            Ngày 29/11/2026
          </button>
          <button
            onClick={() => setFilterType('month')}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
              filterType === 'month'
                ? 'bg-[#0052cc] text-white shadow-sm font-semibold'
                : 'border border-[#0052cc] text-[#0052cc] hover:bg-blue-50'
            }`}
          >
            Tháng 10/2026
          </button>
        </div>

        {/* Nút Xuất file */}
        <div className="flex items-center space-x-2">
          <button
            onClick={handleExportCSV}
            className="bg-[#0052cc] hover:bg-blue-700 text-white font-medium text-xs px-4 py-2 rounded-lg transition-colors shadow-sm cursor-pointer"
          >
            Xuất CSV
          </button>
          <button
            onClick={handleExportPDF}
            className="bg-[#0052cc] hover:bg-blue-700 text-white font-medium text-xs px-4 py-2 rounded-lg transition-colors shadow-sm cursor-pointer"
          >
            Xuất PDF
          </button>
        </div>
      </div>

      {/* Bảng báo cáo */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-white">
                <th className="py-3 px-4 font-semibold">Kho thực phẩm</th>
                <th className="py-3 px-4 font-semibold">Thấp nhất</th>
                <th className="py-3 px-4 font-semibold">Trung bình</th>
                <th className="py-3 px-4 font-semibold">Cao nhất</th>
                <th className="py-3 px-4 font-semibold">Độ ẩm TB</th>
                <th className="py-3 px-4 font-semibold">Phút vượt ngưỡng</th>
                <th className="py-3 px-4 font-semibold">Mẫu nhận đủ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reportData.map((item) => (
                <tr key={item.zoneKey} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-slate-900">{item.zoneName}</td>
                  <td className="py-3.5 px-4 text-slate-700">{item.minTemp}</td>
                  <td className="py-3.5 px-4 text-slate-700">{item.avgTemp}</td>
                  <td className="py-3.5 px-4 text-slate-700">{item.maxTemp}</td>
                  <td className="py-3.5 px-4 text-slate-700">{item.avgHumidity}</td>
                  <td className="py-3.5 px-4 text-slate-700">{item.breachMinutes}</td>
                  <td className="py-3.5 px-4 text-slate-700">{item.sampleCompleteness}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
