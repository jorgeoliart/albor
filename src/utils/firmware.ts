import type { RootDiagnosticsResult } from '../types';

export interface FirmwareInfo {
  /** Código sin el prefijo SM-, por ejemplo A105M. */
  model: string;
  binaryBit: string;
  version: string;
}

export interface FirmwareVerdict {
  tone: 'ok' | 'copper' | 'accent';
  word: string;
  detail: string;
}

/** Lee la versión Samsung del nombre: A105M + UBS + 6 + BUC2 (o A105M + OWO + 6 + BUC1 en CSC). */
export function parseFirmwareName(name: string): FirmwareInfo | null {
  const m = name.toUpperCase().match(/([A-Z]\d{3}[A-Z]?)[A-Z]{3}([0-9A-Z])[A-Z]{3}[0-9A-Z](?![0-9A-Z])/);
  return m ? { model: m[1], binaryBit: m[2], version: m[0] } : null;
}

/** Los binarios avanzan 1–9 y luego A–Z. */
const binaryOrder = (bit: string) => Number.parseInt(bit, 36);

/** Compara el nombre del archivo con una lectura real del teléfono, nunca con la referencia. */
export function checkFirmware(
  name: string,
  diag: RootDiagnosticsResult | null,
): FirmwareVerdict {
  const info = parseFirmwareName(name);
  if (!info) {
    return {
      tone: 'copper',
      word: 'Sin versión',
      detail: 'El nombre no indica modelo ni binario. Compara su SHA256 con el que publica el autor.',
    };
  }
  if (!diag || diag.isReference || !diag.binaryBit) {
    return {
      tone: 'copper',
      word: 'Falta lectura',
      detail: 'Conecta el teléfono para comparar el modelo y el binario.',
    };
  }
  const deviceModel = diag.model.replace(/^SM-/i, '').toUpperCase();
  if (info.model !== deviceModel) {
    return {
      tone: 'accent',
      word: 'No usar',
      detail: `Es para ${info.model} y tu teléfono es ${deviceModel}.`,
    };
  }
  if (binaryOrder(info.binaryBit) < binaryOrder(diag.binaryBit)) {
    return {
      tone: 'accent',
      word: 'No usar',
      detail: `Binario U${info.binaryBit}, inferior al U${diag.binaryBit} del teléfono: Samsung lo rechaza.`,
    };
  }
  return {
    tone: 'ok',
    word: 'Compatible',
    detail:
      info.binaryBit === diag.binaryBit
        ? `Modelo ${info.model} y binario U${info.binaryBit}, igual al del teléfono.`
        : `Modelo ${info.model} y binario U${info.binaryBit}. Al instalarlo no podrás volver al U${diag.binaryBit}.`,
  };
}
