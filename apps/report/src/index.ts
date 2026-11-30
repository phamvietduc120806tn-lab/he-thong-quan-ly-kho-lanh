export function startReportService() {
  console.log('[Report] Cold chain background reporting worker initialized');
}

if (require.main === module) {
  startReportService();
}
