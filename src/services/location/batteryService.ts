import * as Battery from 'expo-battery';

export interface BatteryReading {
  batteryPercentage: number;
  batterySimulated: boolean;
}

export async function readDeviceBattery(): Promise<BatteryReading> {
  try {
    const level = await Battery.getBatteryLevelAsync();
    if (typeof level === 'number' && level > 0 && level <= 1) {
      return {
        batteryPercentage: Math.round(level * 100),
        batterySimulated: false,
      };
    }
  } catch {
    // Fallback below on unsupported web/simulator environments
  }

  return {
    batteryPercentage: 84,
    batterySimulated: true,
  };
}
