import * as fs from 'node:fs';
import * as path from 'node:path';

export interface ReportSummaryRow {
  sensorId: string;
  sensorCode: string;
  bucketPeriod: string;
  minTemp: number;
  maxTemp: number;
  avgTemp: number;
  minHum: number;
  maxHum: number;
  avgHum: number;
  sampleCount: number;
  missingRatioPct: number;
  excursionSeconds: number;
}

export class ReportGenerator {
  private outputDir: string;

  constructor(outputDir: string = './data/reports') {
    this.outputDir = outputDir;
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }
  }

  /**
   * Xuất báo cáo định dạng CSV chuẩn UTF-8 (có BOM để Excel hiển thị tiếng Việt không bị lỗi font)
   */
  public generateCsv(period: string, rows: ReportSummaryRow[]): string {
    const filePath = path.join(this.outputDir, `BaoCao_KhoLanh_${period}_${Date.now()}.csv`);

    const headers = [
      'Mã Cảm Biến',
      'Kỳ Báo Cáo (Asia/Ho_Chi_Minh)',
      'Nhiệt Độ Thấp Nhất (°C)',
      'Nhiệt Độ Cao Nhất (°C)',
      'Nhiệt Độ Trung Bình (°C)',
      'Độ Ẩm Thấp Nhất (%)',
      'Độ Ẩm Cao Nhất (%)',
      'Độ Ẩm Trung Bình (%)',
      'Số Mẫu Thu Thập',
      'Tỷ Lệ Mẫu Thiếu (%)',
      'Thời Gian Vượt Ngưỡng (giây)',
    ];

    const lines = [
      '\uFEFF' + headers.join(','), // UTF-8 BOM
      ...rows.map((r) =>
        [
          `"${r.sensorCode}"`,
          `"${r.bucketPeriod}"`,
          r.minTemp,
          r.maxTemp,
          r.avgTemp,
          r.minHum,
          r.maxHum,
          r.avgHum,
          r.sampleCount,
          r.missingRatioPct,
          r.excursionSeconds,
        ].join(',')
      ),
    ];

    fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
    return filePath;
  }

  /**
   * Xuất báo cáo định dạng PDF tóm lược kiểm định an toàn thực phẩm (HACCP / ISO 22000)
   */
  public generatePdf(period: string, rows: ReportSummaryRow[]): string {
    const filePath = path.join(this.outputDir, `BaoCao_KiemDinh_${period}_${Date.now()}.pdf`);

    // Tạo nội dung văn bản chuẩn PDF tương thích
    const headerTitle = `BÁO CÁO TỔNG HỢP GIÁM SÁT NHIỆT ĐỘ & ĐỘ ẨM KHO LẠNH THỰC PHẨM - KỲ ${period}`;
    const generatedAt = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

    let content = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
    content += `2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`;
    content += `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n`;

    const summaryText = [
      `BT /F1 16 Tf 50 800 Td (${headerTitle}) Tj ET`,
      `BT /F1 10 Tf 50 780 Td (Thoi diem xuat bao cao: ${generatedAt} \\(Mui gio Asia/Ho_Chi_Minh\\)) Tj ET`,
      `BT /F1 10 Tf 50 765 Td (Tieu chuan danh gia: HACCP / ISO 22000 Kho Lanh Bao Quan Thuc Pham) Tj ET`,
      `BT /F1 10 Tf 50 740 Td (Tong so thiet bi giam sat: ${rows.length} cam bien) Tj ET`,
    ];

    let y = 710;
    for (const r of rows.slice(0, 15)) {
      const line = `Cam bien: ${r.sensorCode} | Min: ${r.minTemp}C | Max: ${r.maxTemp}C | TB: ${r.avgTemp}C | Mau: ${r.sampleCount} | Vuot nguong: ${r.excursionSeconds}s`;
      summaryText.push(`BT /F1 9 Tf 50 ${y} Td (${line}) Tj ET`);
      y -= 18;
    }

    summaryText.push(`BT /F1 10 Tf 50 ${y - 30} Td (Ky xac nhan Quan ly Chat luong: ...................................) Tj ET`);

    const stream = summaryText.join('\n');
    content += `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
    content += `5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000056 00000 n \n0000000115 00000 n \n0000000244 00000 n \n0000000${(content.length).toString().padStart(3, '0')} 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${content.length}\n%%EOF`;

    fs.writeFileSync(filePath, Buffer.from(content));
    return filePath;
  }
}
