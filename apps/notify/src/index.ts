export function startNotifyService() {
  console.log('[Notify] Cold chain multi-channel notification service initialized');
}

if (require.main === module) {
  startNotifyService();
}
