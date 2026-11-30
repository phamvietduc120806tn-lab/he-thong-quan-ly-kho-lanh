import * as dotenv from 'dotenv';
import * as path from 'node:path';
import { GatewaySimulator } from './simulator';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export * from './buffer';
export * from './simulator';

export async function run() {
  const sensorCount = parseInt(process.env.SIM_SENSORS || '100', 10);
  const intervalMs = parseInt(process.env.SIM_INTERVAL_MS || '30000', 10);
  const mqttHost = process.env.MQTT_HOST || 'localhost';
  const mqttPort = process.env.MQTT_PORT || '1883';
  const mqttUrl = `mqtt://${mqttHost}:${mqttPort}`;

  console.log(`[Simulator] Khởi động với ${sensorCount} cảm biến, chu kỳ ${intervalMs}ms...`);
  const simulator = new GatewaySimulator({
    gatewayId: 'b0000000-0000-0000-0000-000000000001',
    gatewayCode: 'GW-KHO-DONG-A',
    sensorCount,
    intervalMs,
    mqttUrl,
    dbPath: './data/simulator-buffer.sqlite',
  });

  await simulator.connect();
  simulator.start();

  process.on('SIGINT', () => {
    console.log('[Simulator] Đang dừng trình giả lập...');
    simulator.stop();
    process.exit(0);
  });
}

if (require.main === module) {
  run().catch(console.error);
}
