/** Batería mínima para reiniciar hacia Download Mode / Recovery. */
export const MIN_BATTERY_FOR_REBOOT = 60;

export class SafetyGateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SafetyGateError';
  }
}

/** Devuelve el motivo del bloqueo, o null si el nivel es suficiente. Sin lectura también bloquea. */
export function getBatteryBlockReason(level: number | null): string | null {
  if (level === null) {
    return `Reinicio bloqueado: no se pudo leer la batería. Se necesita una lectura de al menos ${MIN_BATTERY_FOR_REBOOT} %.`;
  }
  if (level < MIN_BATTERY_FOR_REBOOT) {
    return `Reinicio bloqueado: la batería está en ${level} % y se necesita al menos ${MIN_BATTERY_FOR_REBOOT} %.`;
  }
  return null;
}
