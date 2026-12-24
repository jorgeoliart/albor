import type {
  RootDiagnosticsResult,
  TransformRoleSpec,
  TransformStepSpec,
} from '../types';

/**
 * Perfil de referencia real del Samsung Galaxy A10 (SM-A105M) obtenido de la
 * última lectura compartida por el usuario (batería en 0% · Android 10 · 1.7 GB RAM).
 */
export const SM_A105M_REFERENCE_DIAG: RootDiagnosticsResult = {
  serial: null,
  checkedAt: 'Referencia SM-A105M',
  model: 'SM-A105M',
  deviceCode: 'a10',
  board: 'exynos7884B',
  platform: 'Exynos 7884',
  abi: 'armeabi-v7a (32 bits)',
  bootloader: 'A105MUBS...',
  binaryBit: null,
  flashLocked: 'unknown',
  verifiedBootState: 'Requiere lectura USB',
  trebleEnabled: true,
  vndkVersion: '29',
  rootDetected: false,
  suPath: null,
  oemUnlockProp: null,
  bluetoothA2dpCodecs: 'SBC · AAC (sin aptX)',
  hasUsbHostFeature: true,
  hasIrFeature: false,
  batteryLevel: 0,
  batteryStatus: 'Cargando',
  batteryTempC: 22.2,
  ramTotalMb: 1740,
  ramAvailableMb: 635,
  storageFreeGb: 17.1,
  storageTotalGb: 24.0,
  sdCardChecked: false,
  sdCardPath: null,
  sdFreeGb: null,
  sdTotalGb: null,
  isReference: true,
};

export const TRANSFORM_ROLES: TransformRoleSpec[] = [
  {
    id: 'hifi',
    title: 'Reproductor Hi-Fi y transporte de audio',
    shortLabel: 'Reproductor Hi-Fi',
    summary:
      'Convierte el Galaxy A10 en una fuente dedicada de música local (FLAC/MP3 en microSD), radio web y streaming sin distracciones ni apps de teléfono.',
    osRecommendation: 'Android 10 oficial recortado + Magisk',
    a10Fit: 'Excelente como transporte',
    a10FitTone: 'ok',
    keyNotes: [
      'Conector 3.5 mm físico y ranura microSD dedicada hasta 512 GB.',
      'Pantalla 6.2" LCD sin riesgo de marcado (burn-in) para carátulas fijas.',
      'El DAC integrado del Exynos 7884 es básico: con un DAC USB externo por Micro-USB OTG da el salto real a Hi-Fi.',
      'Con root puedes usar JamesDSP / Viper4Android y limitar la carga al 60% si queda enchufado.',
    ],
    active: true,
  },
  {
    id: 'home_panel',
    title: 'Panel de control del hogar (Home Assistant)',
    shortLabel: 'Panel de hogar',
    summary:
      'Pantalla táctil fija en pared o mueble en modo kiosko para luces, enchufes, clima, rutinas y cámaras privadas sin suscripciones.',
    osRecommendation: 'Android 10 stock recortado o GSI ligera + Kiosko + Root',
    a10Fit: 'Muy bueno (LCD sin burn-in)',
    a10FitTone: 'ok',
    keyNotes: [
      'Al ser panel IPS/PLS LCD tolera mostrar el mismo tablero todo el día.',
      'Imprescindible activar límite de carga al 50%–60% mediante root para proteger la batería.',
    ],
    active: false,
  },
  {
    id: 'mini_server',
    title: 'Mini servidor doméstico 24/7',
    shortLabel: 'Mini servidor',
    summary:
      'Pequeño servidor silencioso con batería de respaldo para bloqueador de anuncios (AdGuard Home), archivos locales o bots ligeros.',
    osRecommendation: 'Android recortado + Termux + Root (mejor que postmarketOS en Exynos 7884)',
    a10Fit: 'Viable para tareas ligeras',
    a10FitTone: 'copper',
    keyNotes: [
      'Los 1.7 GB de RAM reales alcanzan bien para AdGuard Home, Samba/HTTP o automatizaciones simples.',
      'Linux nativo (postmarketOS) aún es inmaduro en Exynos 7884.',
    ],
    active: false,
  },
  {
    id: 'wifi_remote',
    title: 'Control remoto universal por Wi-Fi',
    shortLabel: 'Control remoto',
    summary:
      'Mando de botones grandes para Smart TV, Chromecast, Spotify y equipos en red local, con atajos en los botones de volumen.',
    osRecommendation: 'Android ligero + Root + mapeo de botones físicos',
    a10Fit: 'Solo Wi-Fi / Bluetooth (sin IR)',
    a10FitTone: 'copper',
    keyNotes: [
      'El SM-A105M no incluye puerto infrarrojo (IR Blaster).',
      'Para televisores o aires antiguos necesitarías un pequeño puente Wi-Fi a IR externo.',
    ],
    active: false,
  },
];

export const AUDIO_HARDWARE_FACTS = [
  {
    label: 'Salida de audífonos 3.5 mm',
    verdict: 'Disponible',
    tone: 'ok' as const,
    detail:
      'Conexión por cable directa a parlantes activos o amplificador. Calidad correcta y limpia para uso diario, aunque sin potencia para audífonos exigentes de alta impedancia.',
  },
  {
    label: 'DAC interno (Exynos 7884)',
    verdict: 'Básico',
    tone: 'copper' as const,
    detail:
      'Chip de gama de entrada. Mejora bastante con JamesDSP / Viper4Android (root) o saltando a un DAC externo por Micro-USB OTG.',
  },
  {
    label: 'Puerto Micro-USB con OTG',
    verdict: 'Requiere hub',
    tone: 'copper' as const,
    detail:
      'Permite conectar un DAC USB externo como transporte bit-perfect (HiBy Music / UAPP). Para cargar y sacar audio a la vez necesitas un hub OTG con entrada de energía.',
  },
  {
    label: 'Bluetooth (SBC / AAC)',
    verdict: 'Limitado',
    tone: 'copper' as const,
    detail:
      'Estable con SBC y AAC. Sin aptX por ser chip Exynos; LDAC puede producir microcortes en este procesador. Para calidad máxima prioriza cable 3.5 mm o DAC OTG.',
  },
  {
    label: 'Ranura microSD dedicada',
    verdict: 'Hasta 512 GB',
    tone: 'ok' as const,
    detail:
      'Independiente de la SIM, ideal para almacenar una biblioteca entera en FLAC o MP3 sin ocupar la memoria interna (24 GB útiles).',
  },
  {
    label: 'Pantalla LCD 6.2" (720×1520)',
    verdict: 'Sin burn-in',
    tone: 'ok' as const,
    detail:
      'Ventaja frente a pantallas AMOLED: puedes dejar carátulas o controles de reproducción fijos sin miedo a marcas permanentes.',
  },
];

export const TRANSFORM_STEPS: TransformStepSpec[] = [
  {
    id: 'step-battery',
    phase: 'Fase 1',
    title: 'Estabilizar y verificar la batería (≥ 60%)',
    summary:
      'Tu lectura previa mostró 0% · Cargando. Nunca desbloquees el bootloader ni uses Odin mientras el porcentaje no sea estable.',
    details: [
      'Carga el SM-A105M con un cargador de pared de 5V (1A–2A), no desde el puerto USB del PC.',
      'Comprueba después de 30–60 minutos que el nivel sube de 0% de forma normal.',
      'Si permanece clavado en 0% o se apaga al desconectar el cable, la batería o el sensor de carga requieren revisión antes de flashear.',
    ],
    warning:
      'Un corte de energía durante el flasheo en Odin puede dejar el teléfono bloqueado (brick).',
  },
  {
    id: 'step-backup-binary',
    phase: 'Fase 2',
    title: 'Respaldar y confirmar el binario exacto (U-bit)',
    summary:
      'Samsung impide instalar un firmware con un número binario inferior al instalado actualmente.',
    details: [
      'Pulsa «Diagnosticar para Root» arriba o ejecuta el script de auditoría para Windows y guarda el informe.',
      'Anota el valor exacto de «ro.bootloader» (ejemplo: A105MUBS6CUA1 → binario 6).',
      'Si algo del teléfono te importa, cópialo antes: desbloquear el bootloader o instalar firmware puede borrarlo todo.',
    ],
    commandSnippet: 'adb shell getprop ro.bootloader',
  },
  {
    id: 'step-oem-unlock',
    phase: 'Fase 3',
    title: 'Activar Desbloqueo OEM y entrar a Download Mode',
    summary:
      'Si la ficha indica «Estado del bootloader: Desbloqueado», este paso ya está hecho: no cambies el ajuste ni vuelvas a bloquearlo.',
    details: [
      'En el teléfono: Ajustes → Opciones de desarrollador → activa «Desbloqueo de OEM» (si no aparece, conéctalo a Wi-Fi y espera unos minutos).',
      'Apaga el equipo por completo. Mantén pulsados Volumen arriba + Volumen abajo y conecta el cable USB al PC.',
      'En la pantalla celeste, mantén pulsado Volumen arriba para confirmar el desbloqueo (esto restablece de fábrica el equipo).',
      'Tras reiniciar, vuelve a conectarlo a Wi-Fi brevemente para evitar el bloqueo temporal KG/RMM de Samsung y reactiva Depuración USB.',
    ],
    warning:
      'Este paso borra todos los datos del usuario y activa el contador Knox de Samsung de forma permanente.',
  },
  {
    id: 'step-magisk-odin',
    phase: 'Fase 4',
    title: 'Preparar Root con Magisk y Odin en Windows',
    summary:
      'El Galaxy A10 (Exynos 7884) usa partición de recuperación / vbmeta que deben verificarse juntas al parchear con Magisk.',
    details: [
      'Descarga el firmware stock oficial exacto de SM-A105M para tu región y mismo número binario.',
      'Comprueba los archivos en «Verificar archivos». En este modelo Magisk se instala en la partición recovery, no en boot: al parchear hay que marcar «Modo recovery».',
      'Para que el root esté activo, el teléfono debe arrancar siempre por recovery.',
      'Parchea el archivo en la app oficial de Magisk, cópialo de vuelta al PC e instálalo con Odin (sin «Auto Reboot» activado en el primer flasheo).',
      'En esta consola no ejecutamos flasheo directo por seguridad: todo el proceso de Odin se realiza en Windows con cable de datos directo al puerto trasero.',
    ],
  },
  {
    id: 'step-light-os-audio',
    phase: 'Fase 5',
    title: 'Optimizar como reproductor Hi-Fi dedicado (y GSI opcional)',
    summary:
      'Libera memoria RAM (de 1.7 GB reales) y protege la batería para uso conectado.',
    details: [
      'Opción ligera, si el sistema oficial va lento: una ROM específica del A10 o una GSI de tipo «a64». El teléfono usa Android de 32 bits; una GSI ARM64 no sirve.',
      'Opción simple: quédate en Android 10 stock con root y elimina apps no esenciales usando la sección «Limpiar bloatware» (perfil de audio).',
      'Activa modo avión + Wi-Fi para apagar la radio celular y ganar estabilidad y batería.',
      'Con root, instala un limitador de carga (ej. ACC al 60%) para evitar que la batería se infle si lo dejas fijo junto a tu equipo de audio.',
      'Para calidad de audio: usa salida 3.5 mm + JamesDSP/Viper4Android, o un DAC USB externo por adaptador Micro-USB OTG con HiBy Music.',
    ],
  },
];

/**
 * Paquetes seguros adicionales sugeridos para un dispositivo dedicado a música
 * (reutiliza los IDs del catálogo existente de bloatware).
 */
export const HIFI_MINIMAL_PACKAGE_PRESET_IDS: string[] = [
  'com.samsung.android.bixby.agent',
  'com.samsung.android.bixby.service',
  'com.samsung.android.bixby.wakeup',
  'com.samsung.android.app.spage',
  'com.samsung.android.visionintelligence',
  'com.facebook.katana',
  'com.facebook.system',
  'com.facebook.appmanager',
  'com.facebook.services',
  'com.microsoft.skydrive',
  'com.microsoft.office.excel',
  'com.microsoft.office.word',
  'com.microsoft.office.powerpoint',
  'com.samsung.android.game.gamehome',
  'com.samsung.android.game.gametools',
  'com.samsung.android.arzone',
  'com.samsung.android.aremoji',
  'com.sec.android.app.sbrowser',
  'com.samsung.android.app.notes',
  'com.samsung.android.calendar',
  'com.samsung.android.email.provider',
  'com.samsung.android.messaging',
  'com.samsung.android.app.tips',
  'com.samsung.android.rubin.app',
  'com.sec.android.diagmonagent',
  'com.samsung.android.app.reminder',
];
