export function startAlertService() {
  console.log('[Alert] Cold chain alert evaluation service initialized');
}

if (require.main === module) {
  startAlertService();
}
