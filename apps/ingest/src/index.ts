export function startIngest() {
  console.log('[Ingest] Cold chain MQTT ingestion service initialized');
}

if (require.main === module) {
  startIngest();
}
