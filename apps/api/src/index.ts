export function startApiService() {
  console.log('[API] Cold chain REST API service initialized');
}

if (require.main === module) {
  startApiService();
}
