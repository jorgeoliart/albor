/** Comandos de lectura que la consola puede enviar. El servidor local valida esta misma lista. */
export const QUICK_COMMANDS: { label: string; command: string }[] = [
  { label: 'Modelo', command: 'getprop ro.product.model' },
  { label: 'Android', command: 'getprop ro.build.version.release' },
  { label: 'Batería', command: 'dumpsys battery' },
  { label: 'Espacio /data', command: 'df -h /data' },
  { label: 'Apps de usuario', command: 'pm list packages -3' },
  { label: 'Inhabilitadas', command: 'pm list packages -d' },
];

/** Solo los comandos rápidos exactos o `getprop <propiedad>`; cualquier otra cosa se rechaza. */
export function isAllowedConsoleCommand(command: string): boolean {
  return (
    QUICK_COMMANDS.some((q) => q.command === command) ||
    /^getprop [A-Za-z0-9._-]+$/.test(command)
  );
}
