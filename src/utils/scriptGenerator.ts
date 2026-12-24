import type {
  PackageActionMode,
  PackageCatalogItem,
  PerformanceSettings,
} from '../types';

export function buildUninstallCommand(id: string, mode: PackageActionMode): string {
  if (mode === 'disable') {
    return `pm disable-user --user 0 ${id}`;
  }
  return `pm uninstall -k --user 0 ${id}`;
}

export function buildRestoreCommand(id: string, mode: PackageActionMode): string {
  if (mode === 'disable') {
    return `pm enable ${id}`;
  }
  return `cmd package install-existing ${id}`;
}

export function sanitizePackageId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9._]/g, '');
}

export function generatePowerShellCleanupScript(
  packages: PackageCatalogItem[],
  mode: PackageActionMode,
  perf: PerformanceSettings,
): string {
  const safePackages = packages.filter((p) => p.risk !== 'critical');
  const lines: string[] = [
    '# Script de limpieza y optimización para Samsung (Windows PowerShell)',
    '# Generado por Consola Samsung ADB — Todos los cambios son reversibles.',
    '$ErrorActionPreference = "Continue"',
    'Write-Host "=== Consola Samsung ADB: Limpieza y Optimizacion ===" -ForegroundColor Cyan',
    '',
    'if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {',
    '  Write-Host "ERROR: No se encontro adb.exe en el PATH." -ForegroundColor Red',
    '  Write-Host "Descarga platform-tools de Android, extrae la carpeta y copia este script dentro." -ForegroundColor Yellow',
    '  if (Test-Path ".\\adb.exe") {',
    '    $adb = ".\\adb.exe"',
    '    Write-Host "Usando .\\adb.exe local encontrado en esta carpeta." -ForegroundColor Green',
    '  } else {',
    '    Read-Host "Presiona Enter para salir"',
    '    exit 1',
    '  }',
    '} else {',
    '  $adb = "adb"',
    '}',
    '',
    'Write-Host "Verificando conexion con el telefono Samsung..." -ForegroundColor Cyan',
    '& $adb wait-for-device',
    '$model = (& $adb shell getprop ro.product.model).Trim()',
    '$android = (& $adb shell getprop ro.build.version.release).Trim()',
    '$sdk = (& $adb shell getprop ro.build.version.sdk).Trim()',
    'Write-Host ("Dispositivo detectado: {0} (Android {1}, API {2})" -f $model, $android, $sdk) -ForegroundColor Green',
    '',
    '# Respaldo de paquetes instalados antes de realizar cambios',
    '$stamp = Get-Date -Format "yyyyMMdd-HHmmss"',
    '$backupFile = "respaldo-paquetes-samsung-$stamp.txt"',
    '& $adb shell pm list packages -u > $backupFile',
    'Write-Host "Respaldo creado en: $backupFile" -ForegroundColor DarkGray',
    '',
  ];

  if (safePackages.length > 0) {
    lines.push(
      `Write-Host "Procesando ${safePackages.length} paquete(s) (${mode === 'uninstall' ? 'desinstalacion reversible --user 0' : 'inhabilitar'})..." -ForegroundColor Cyan`,
    );
    safePackages.forEach((pkg) => {
      const safeId = sanitizePackageId(pkg.id);
      const cmd = buildUninstallCommand(safeId, mode);
      lines.push(`Write-Host "-> ${pkg.name} (${safeId})"`);
      lines.push(`& $adb shell ${cmd}`);
    });
    lines.push('');
  } else {
    lines.push('Write-Host "No hay paquetes seleccionados para limpiar." -ForegroundColor Yellow');
    lines.push('');
  }

  if (perf.includeAnimationScalesInScript) {
    lines.push('Write-Host "Aplicando escalas de animacion..." -ForegroundColor Cyan');
    lines.push(`& $adb shell settings put global window_animation_scale ${perf.windowAnimationScale}`);
    lines.push(`& $adb shell settings put global transition_animation_scale ${perf.transitionAnimationScale}`);
    lines.push(`& $adb shell settings put global animator_duration_scale ${perf.animatorDurationScale}`);
    lines.push('');
  }

  if (perf.includeTrimCacheInScript) {
    lines.push('Write-Host "Liberando caches temporales del sistema..." -ForegroundColor Cyan');
    lines.push('& $adb shell pm trim-caches 999G');
    lines.push('');
  }

  if (perf.includeDexoptInScript) {
    lines.push('Write-Host "Optimizando compilacion ART en segundo plano (puede tardar 1-5 min)..." -ForegroundColor Cyan');
    lines.push('& $adb shell cmd package bg-dexopt-job');
    lines.push('');
  }

  lines.push('Write-Host "Proceso finalizado. Puedes reiniciar el Samsung para notar el cambio." -ForegroundColor Green');
  lines.push('Read-Host "Presiona Enter para cerrar"');
  return lines.join('\r\n');
}

export function generateBatchCleanupScript(
  packages: PackageCatalogItem[],
  mode: PackageActionMode,
  perf: PerformanceSettings,
): string {
  const safePackages = packages.filter((p) => p.risk !== 'critical');
  const lines: string[] = [
    '@echo off',
    'chcp 65001 >nul',
    'title Consola Samsung ADB - Limpieza',
    'echo === Consola Samsung ADB: Limpieza y Optimizacion ===',
    '',
    'set ADB_CMD=adb',
    'where adb >nul 2>nul',
    'if errorlevel 1 (',
    '  if exist "%~dp0adb.exe" (',
    '    set ADB_CMD="%~dp0adb.exe"',
    '  ) else (',
    '    echo ERROR: No se encontro adb.exe. Coloca este archivo dentro de la carpeta platform-tools.',
    '    pause',
    '    exit /b 1',
    '  )',
    ')',
    '',
    'echo Esperando dispositivo Samsung con Depuracion USB activa...',
    '%ADB_CMD% wait-for-device',
    'echo Modelo detectado:',
    '%ADB_CMD% shell getprop ro.product.model',
    'echo Version de Android:',
    '%ADB_CMD% shell getprop ro.build.version.release',
    '',
    'echo Creando respaldo de la lista de paquetes...',
    '%ADB_CMD% shell pm list packages -u > "%~dp0respaldo-paquetes-samsung.txt"',
    '',
  ];

  if (safePackages.length > 0) {
    lines.push(`echo Procesando ${safePackages.length} paquete(s)...`);
    safePackages.forEach((pkg) => {
      const safeId = sanitizePackageId(pkg.id);
      const cmd = buildUninstallCommand(safeId, mode);
      lines.push(`echo -^> ${pkg.name} (${safeId})`);
      lines.push(`%ADB_CMD% shell ${cmd}`);
    });
    lines.push('');
  } else {
    lines.push('echo No hay paquetes seleccionados para limpiar.');
    lines.push('');
  }

  if (perf.includeAnimationScalesInScript) {
    lines.push('echo Aplicando escalas de animacion...');
    lines.push(`%ADB_CMD% shell settings put global window_animation_scale ${perf.windowAnimationScale}`);
    lines.push(`%ADB_CMD% shell settings put global transition_animation_scale ${perf.transitionAnimationScale}`);
    lines.push(`%ADB_CMD% shell settings put global animator_duration_scale ${perf.animatorDurationScale}`);
    lines.push('');
  }

  if (perf.includeTrimCacheInScript) {
    lines.push('echo Liberando caches temporales...');
    lines.push('%ADB_CMD% shell pm trim-caches 999G');
    lines.push('');
  }

  if (perf.includeDexoptInScript) {
    lines.push('echo Optimizando compilacion ART en segundo plano...');
    lines.push('%ADB_CMD% shell cmd package bg-dexopt-job');
    lines.push('');
  }

  lines.push('echo Proceso completado. Reinicia el telefono para aplicar cambios.');
  lines.push('pause');
  return lines.join('\r\n');
}

export function generatePowerShellRestoreScript(
  packages: PackageCatalogItem[],
  mode: PackageActionMode,
  resetAnimations: boolean,
): string {
  const safePackages = packages.filter((p) => p.risk !== 'critical');
  const lines: string[] = [
    '# Script de restauracion para Samsung (Windows PowerShell)',
    '# Revierte los cambios realizados con Consola Samsung ADB.',
    '$ErrorActionPreference = "Continue"',
    'Write-Host "=== Consola Samsung ADB: Restauracion ===" -ForegroundColor Yellow',
    '',
    'if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {',
    '  if (Test-Path ".\\adb.exe") { $adb = ".\\adb.exe" } else {',
    '    Write-Host "ERROR: No se encontro adb.exe." -ForegroundColor Red',
    '    Read-Host "Presiona Enter para salir"',
    '    exit 1',
    '  }',
    '} else { $adb = "adb" }',
    '',
    '& $adb wait-for-device',
    '',
  ];

  if (safePackages.length > 0) {
    lines.push(`Write-Host "Restaurando ${safePackages.length} paquete(s)..." -ForegroundColor Cyan`);
    safePackages.forEach((pkg) => {
      const safeId = sanitizePackageId(pkg.id);
      const cmd = buildRestoreCommand(safeId, mode);
      lines.push(`Write-Host "<- ${pkg.name} (${safeId})"`);
      lines.push(`& $adb shell ${cmd}`);
    });
    lines.push('');
  }

  if (resetAnimations) {
    lines.push('Write-Host "Restableciendo escalas de animacion a 1.0x..." -ForegroundColor Cyan');
    lines.push('& $adb shell settings put global window_animation_scale 1.0');
    lines.push('& $adb shell settings put global transition_animation_scale 1.0');
    lines.push('& $adb shell settings put global animator_duration_scale 1.0');
    lines.push('');
  }

  lines.push('Write-Host "Restauracion completada." -ForegroundColor Green');
  lines.push('Read-Host "Presiona Enter para cerrar"');
  return lines.join('\r\n');
}

export function generateBatchRestoreScript(
  packages: PackageCatalogItem[],
  mode: PackageActionMode,
  resetAnimations: boolean,
): string {
  const safePackages = packages.filter((p) => p.risk !== 'critical');
  const lines: string[] = [
    '@echo off',
    'chcp 65001 >nul',
    'title Consola Samsung ADB - Restauracion',
    'echo === Consola Samsung ADB: Restauracion ===',
    '',
    'set ADB_CMD=adb',
    'where adb >nul 2>nul',
    'if errorlevel 1 (',
    '  if exist "%~dp0adb.exe" (',
    '    set ADB_CMD="%~dp0adb.exe"',
    '  ) else (',
    '    echo ERROR: No se encontro adb.exe.',
    '    pause',
    '    exit /b 1',
    '  )',
    ')',
    '',
    '%ADB_CMD% wait-for-device',
    '',
  ];

  if (safePackages.length > 0) {
    lines.push(`echo Restaurando ${safePackages.length} paquete(s)...`);
    safePackages.forEach((pkg) => {
      const safeId = sanitizePackageId(pkg.id);
      const cmd = buildRestoreCommand(safeId, mode);
      lines.push(`echo ^<- ${pkg.name} (${safeId})`);
      lines.push(`%ADB_CMD% shell ${cmd}`);
    });
    lines.push('');
  }

  if (resetAnimations) {
    lines.push('echo Restableciendo animaciones a 1.0x...');
    lines.push('%ADB_CMD% shell settings put global window_animation_scale 1.0');
    lines.push('%ADB_CMD% shell settings put global transition_animation_scale 1.0');
    lines.push('%ADB_CMD% shell settings put global animator_duration_scale 1.0');
    lines.push('');
  }

  lines.push('echo Restauracion finalizada.');
  lines.push('pause');
  return lines.join('\r\n');
}

export function generatePowerShellMaintenanceScript(
  perf: PerformanceSettings,
): string {
  const lines: string[] = [
    '# Script de mantenimiento mensual para Samsung (Windows PowerShell)',
    '# Mide espacio antes y despues, limpia cache global, archivos Sent/Statuses de WhatsApp y optimiza ART.',
    '# Nunca borra chats (Databases), copias de seguridad ni fotos recibidas.',
    '$ErrorActionPreference = "Continue"',
    'Write-Host "=== Consola Samsung ADB: Mantenimiento Mensual ===" -ForegroundColor Cyan',
    '',
    'if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {',
    '  if (Test-Path ".\\adb.exe") { $adb = ".\\adb.exe" } else {',
    '    Write-Host "ERROR: Coloca este script dentro de platform-tools junto a adb.exe." -ForegroundColor Red',
    '    Read-Host "Presiona Enter para salir"',
    '    exit 1',
    '  }',
    '} else { $adb = "adb" }',
    '',
    '& $adb wait-for-device',
    '$model = (& $adb shell getprop ro.product.model).Trim()',
    '$android = (& $adb shell getprop ro.build.version.release).Trim()',
    'Write-Host ("Equipo: {0} (Android {1})" -f $model, $android) -ForegroundColor Green',
    '',
    'Write-Host ""',
    'Write-Host "--- ESTADO ANTES ---" -ForegroundColor Yellow',
    '$beforeDf = & $adb shell df -h /data',
    '$beforeDf | Write-Host',
    '$stamp = Get-Date -Format "yyyyMMdd-HHmmss"',
    '$report = "mantenimiento-samsung-$stamp.txt"',
    '"=== ANTES ($stamp) ===" | Out-File -FilePath $report -Encoding utf8',
    '$beforeDf | Out-File -FilePath $report -Append -Encoding utf8',
    '',
    'Write-Host ""',
    'Write-Host "1/4 Liberando cache global del sistema..." -ForegroundColor Cyan',
    '& $adb shell pm trim-caches 999G',
    '',
    'Write-Host "2/4 Limpiando solo copias enviadas (.Statuses y Sent) de WhatsApp si existen..." -ForegroundColor Cyan',
    '$waPaths = @("/sdcard/Android/media/com.whatsapp/WhatsApp/Media", "/sdcard/WhatsApp/Media")',
    'foreach ($base in $waPaths) {',
    '  & $adb shell "[ -d \'$base/.Statuses\' ] && find \'$base/.Statuses\' -maxdepth 1 -type f -delete || true"',
    '  & $adb shell "[ -d \'$base/WhatsApp Video/Sent\' ] && find \'$base/WhatsApp Video/Sent\' -maxdepth 1 -type f -delete || true"',
    '  & $adb shell "[ -d \'$base/WhatsApp Images/Sent\' ] && find \'$base/WhatsApp Images/Sent\' -maxdepth 1 -type f -delete || true"',
    '}',
    '',
  ];

  if (perf.includeAnimationScalesInScript) {
    lines.push('Write-Host "3/4 Reafirmando escalas de animacion agiles..." -ForegroundColor Cyan');
    lines.push(`& $adb shell settings put global window_animation_scale ${perf.windowAnimationScale}`);
    lines.push(`& $adb shell settings put global transition_animation_scale ${perf.transitionAnimationScale}`);
    lines.push(`& $adb shell settings put global animator_duration_scale ${perf.animatorDurationScale}`);
    lines.push('');
  } else {
    lines.push('Write-Host "3/4 Escalas de animacion omitidas por configuracion." -ForegroundColor DarkGray');
    lines.push('');
  }

  lines.push('Write-Host "4/4 Optimizando compilacion ART (puede tardar 1-5 min)..." -ForegroundColor Cyan');
  lines.push('& $adb shell cmd package bg-dexopt-job');
  lines.push('');
  lines.push('Write-Host ""');
  lines.push('Write-Host "--- ESTADO DESPUES ---" -ForegroundColor Green');
  lines.push('$afterDf = & $adb shell df -h /data');
  lines.push('$afterDf | Write-Host');
  lines.push('"=== DESPUES ===" | Out-File -FilePath $report -Append -Encoding utf8');
  lines.push('$afterDf | Out-File -FilePath $report -Append -Encoding utf8');
  lines.push('Write-Host ("Reporte guardado en: {0}" -f $report) -ForegroundColor Green');
  lines.push('Read-Host "Presiona Enter para cerrar"');
  return lines.join('\r\n');
}

export function generateBatchMaintenanceScript(
  perf: PerformanceSettings,
): string {
  const lines: string[] = [
    '@echo off',
    'chcp 65001 >nul',
    'title Consola Samsung ADB - Mantenimiento Mensual',
    'echo === Consola Samsung ADB: Mantenimiento Mensual ===',
    '',
    'set ADB_CMD=adb',
    'where adb >nul 2>nul',
    'if errorlevel 1 (',
    '  if exist "%~dp0adb.exe" (',
    '    set ADB_CMD="%~dp0adb.exe"',
    '  ) else (',
    '    echo ERROR: No se encontro adb.exe. Coloca este archivo en platform-tools.',
    '    pause',
    '    exit /b 1',
    '  )',
    ')',
    '',
    '%ADB_CMD% wait-for-device',
    'echo.',
    'echo --- ESTADO ANTES ---',
    '%ADB_CMD% shell df -h /data',
    '',
    'echo 1/4 Liberando cache global...',
    '%ADB_CMD% shell pm trim-caches 999G',
    '',
    'echo 2/4 Limpiando Estados (.Statuses) y Sent de WhatsApp...',
    '%ADB_CMD% shell "[ -d /sdcard/Android/media/com.whatsapp/WhatsApp/Media/.Statuses ] && find /sdcard/Android/media/com.whatsapp/WhatsApp/Media/.Statuses -maxdepth 1 -type f -delete || true"',
    '%ADB_CMD% shell "[ -d /sdcard/WhatsApp/Media/.Statuses ] && find /sdcard/WhatsApp/Media/.Statuses -maxdepth 1 -type f -delete || true"',
    '%ADB_CMD% shell "[ -d \'/sdcard/Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Video/Sent\' ] && find \'/sdcard/Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Video/Sent\' -maxdepth 1 -type f -delete || true"',
    '%ADB_CMD% shell "[ -d \'/sdcard/WhatsApp/Media/WhatsApp Video/Sent\' ] && find \'/sdcard/WhatsApp/Media/WhatsApp Video/Sent\' -maxdepth 1 -type f -delete || true"',
    '',
  ];

  if (perf.includeAnimationScalesInScript) {
    lines.push('echo 3/4 Aplicando escalas de animacion...');
    lines.push(`%ADB_CMD% shell settings put global window_animation_scale ${perf.windowAnimationScale}`);
    lines.push(`%ADB_CMD% shell settings put global transition_animation_scale ${perf.transitionAnimationScale}`);
    lines.push(`%ADB_CMD% shell settings put global animator_duration_scale ${perf.animatorDurationScale}`);
    lines.push('');
  } else {
    lines.push('echo 3/4 Escalas omitidas.');
    lines.push('');
  }

  lines.push('echo 4/4 Optimizando compilacion ART...');
  lines.push('%ADB_CMD% shell cmd package bg-dexopt-job');
  lines.push('');
  lines.push('echo.');
  lines.push('echo --- ESTADO DESPUES ---');
  lines.push('%ADB_CMD% shell df -h /data');
  lines.push('echo Mantenimiento finalizado.');
  lines.push('pause');
  return lines.join('\r\n');
}

export function generatePowerShellRootAuditScript(): string {
  const lines: string[] = [
    '# Auditoria y respaldo pre-Root para Samsung (Windows PowerShell)',
    '# Solo lectura: NO flashea nada ni desbloquea el bootloader.',
    '$ErrorActionPreference = "Continue"',
    'Write-Host "=== Consola Samsung: Auditoria Pre-Root ===" -ForegroundColor Cyan',
    '',
    'if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {',
    '  if (Test-Path ".\\adb.exe") { $adb = ".\\adb.exe" } else {',
    '    Write-Host "ERROR: Coloca este script dentro de platform-tools junto a adb.exe." -ForegroundColor Red',
    '    Read-Host "Presiona Enter para salir"',
    '    exit 1',
    '  }',
    '} else { $adb = "adb" }',
    '',
    '& $adb wait-for-device',
    '$stamp = Get-Date -Format "yyyyMMdd-HHmmss"',
    '$report = "auditoria-preroot-samsung-$stamp.txt"',
    '$pkgBackup = "respaldo-paquetes-preroot-$stamp.txt"',
    '',
    'Write-Host "Leyendo modelo, bootloader (binario), Project Treble y bateria..." -ForegroundColor Cyan',
    '"=== AUDITORIA PRE-ROOT ($stamp) ===" | Out-File -FilePath $report -Encoding utf8',
    'foreach ($p in @("ro.product.model","ro.product.device","ro.product.board","ro.board.platform","ro.product.cpu.abilist","ro.build.version.release","ro.build.version.security_patch","ro.bootloader","ro.boot.flash.locked","ro.boot.verifiedbootstate","ro.treble.enabled","ro.vndk.version","sys.oem_unlock_allowed")) {',
    '  $v = (& $adb shell getprop $p).Trim()',
    '  "$p = $v" | Out-File -FilePath $report -Append -Encoding utf8',
    '  Write-Host ("  {0} = {1}" -f $p, $v)',
    '}',
    '',
    '"" | Out-File -FilePath $report -Append -Encoding utf8',
    '"=== BATERIA ===" | Out-File -FilePath $report -Append -Encoding utf8',
    '& $adb shell dumpsys battery | Out-File -FilePath $report -Append -Encoding utf8',
    '"" | Out-File -FilePath $report -Append -Encoding utf8',
    '"=== ALMACENAMIENTO ===" | Out-File -FilePath $report -Append -Encoding utf8',
    '& $adb shell df -h /data | Out-File -FilePath $report -Append -Encoding utf8',
    '& $adb shell pm list packages -u > $pkgBackup',
    '',
    'Write-Host ""',
    'Write-Host ("Informe guardado en: {0}" -f $report) -ForegroundColor Green',
    'Write-Host ("Lista de paquetes guardada en: {0}" -f $pkgBackup) -ForegroundColor Green',
    'Write-Host "IMPORTANTE: Verifica bateria >= 60% y el numero binario antes de usar Odin." -ForegroundColor Yellow',
    'Read-Host "Presiona Enter para cerrar"',
  ];
  return lines.join('\r\n');
}

export function generateBatchRootAuditScript(): string {
  const lines: string[] = [
    '@echo off',
    'chcp 65001 >nul',
    'title Consola Samsung - Auditoria Pre-Root',
    'echo === Consola Samsung: Auditoria Pre-Root (solo lectura) ===',
    '',
    'set ADB_CMD=adb',
    'where adb >nul 2>nul',
    'if errorlevel 1 (',
    '  if exist "%~dp0adb.exe" (',
    '    set ADB_CMD="%~dp0adb.exe"',
    '  ) else (',
    '    echo ERROR: Coloca este archivo dentro de platform-tools.',
    '    pause',
    '    exit /b 1',
    '  )',
    ')',
    '',
    '%ADB_CMD% wait-for-device',
    'set OUT=%~dp0auditoria-preroot-samsung.txt',
    'echo === AUDITORIA PRE-ROOT === > "%OUT%"',
    'for %%P in (ro.product.model ro.product.device ro.product.board ro.board.platform ro.product.cpu.abilist ro.build.version.release ro.bootloader ro.boot.flash.locked ro.boot.verifiedbootstate ro.treble.enabled ro.vndk.version sys.oem_unlock_allowed) do (',
    '  echo %%P: >> "%OUT%"',
    '  %ADB_CMD% shell getprop %%P >> "%OUT%"',
    ')',
    'echo === BATERIA === >> "%OUT%"',
    '%ADB_CMD% shell dumpsys battery >> "%OUT%"',
    'echo === ALMACENAMIENTO === >> "%OUT%"',
    '%ADB_CMD% shell df -h /data >> "%OUT%"',
    '%ADB_CMD% shell pm list packages -u > "%~dp0respaldo-paquetes-preroot.txt"',
    'echo.',
    'echo Informes guardados en esta misma carpeta.',
    'echo Verifica que la bateria este >= 60%% antes de tocar bootloader u Odin.',
    'pause',
  ];
  return lines.join('\r\n');
}

export function generatePowerShellHiFiPrepScript(
  keepAwakeOnCharge: boolean,
  perf: PerformanceSettings,
): string {
  const lines: string[] = [
    '# Preparacion reversible para modo Reproductor Hi-Fi (Windows PowerShell)',
    '# No requiere root. Crea carpeta Music/HiFi, limpia caches y optimiza respuesta.',
    '$ErrorActionPreference = "Continue"',
    'Write-Host "=== Consola Samsung: Preparacion Reproductor Hi-Fi ===" -ForegroundColor Cyan',
    '',
    'if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {',
    '  if (Test-Path ".\\adb.exe") { $adb = ".\\adb.exe" } else {',
    '    Write-Host "ERROR: Coloca este script dentro de platform-tools." -ForegroundColor Red',
    '    Read-Host "Presiona Enter para salir"',
    '    exit 1',
    '  }',
    '} else { $adb = "adb" }',
    '',
    '& $adb wait-for-device',
    'Write-Host "1/4 Creando carpeta /sdcard/Music/HiFi y buscando tarjeta microSD..." -ForegroundColor Cyan',
    '& $adb shell "mkdir -p /sdcard/Music/HiFi"',
    '$sd = (& $adb shell "ls -1 /storage 2>/dev/null | grep -E \'^[0-9A-F]{4}-[0-9A-F]{4}$\' | head -n 1").Trim()',
    'if ($sd) {',
    '  Write-Host ("MicroSD detectada en /storage/{0}. Creando Music/HiFi..." -f $sd) -ForegroundColor Green',
    '  & $adb shell "mkdir -p /storage/$sd/Music/HiFi"',
    '} else {',
    '  Write-Host "Sin microSD montada. Usando memoria interna /sdcard/Music/HiFi." -ForegroundColor Yellow',
    '}',
    '',
    'Write-Host "2/4 Aplicando escalas de animacion agiles..." -ForegroundColor Cyan',
    `& $adb shell settings put global window_animation_scale ${perf.windowAnimationScale}`,
    `& $adb shell settings put global transition_animation_scale ${perf.transitionAnimationScale}`,
    `& $adb shell settings put global animator_duration_scale ${perf.animatorDurationScale}`,
    '',
    keepAwakeOnCharge
      ? 'Write-Host "3/4 Mantener pantalla activa al cargar (AC + USB = 3)..." -ForegroundColor Cyan'
      : 'Write-Host "3/4 Restaurando comportamiento normal de pantalla al cargar (0)..." -ForegroundColor DarkGray',
    keepAwakeOnCharge
      ? '& $adb shell settings put global stay_on_while_plugged_in 3'
      : '& $adb shell settings put global stay_on_while_plugged_in 0',
    '',
    'Write-Host "4/4 Liberando caches temporales..." -ForegroundColor Cyan',
    '& $adb shell pm trim-caches 999G',
    '',
    'Write-Host "Listo. Recomendacion: activa Modo Avion y enciende solo Wi-Fi para uso dedicado." -ForegroundColor Green',
    'Read-Host "Presiona Enter para cerrar"',
  ];
  return lines.join('\r\n');
}

export function generateBatchHiFiPrepScript(
  keepAwakeOnCharge: boolean,
  perf: PerformanceSettings,
): string {
  const lines: string[] = [
    '@echo off',
    'chcp 65001 >nul',
    'title Consola Samsung - Modo Reproductor Hi-Fi',
    'echo === Consola Samsung: Preparacion Reproductor Hi-Fi ===',
    '',
    'set ADB_CMD=adb',
    'where adb >nul 2>nul',
    'if errorlevel 1 (',
    '  if exist "%~dp0adb.exe" (',
    '    set ADB_CMD="%~dp0adb.exe"',
    '  ) else (',
    '    echo ERROR: Coloca este archivo dentro de platform-tools.',
    '    pause',
    '    exit /b 1',
    '  )',
    ')',
    '',
    '%ADB_CMD% wait-for-device',
    'echo 1/4 Creando carpeta /sdcard/Music/HiFi...',
    '%ADB_CMD% shell mkdir -p /sdcard/Music/HiFi',
    'echo 2/4 Aplicando animaciones agiles...',
    `%ADB_CMD% shell settings put global window_animation_scale ${perf.windowAnimationScale}`,
    `%ADB_CMD% shell settings put global transition_animation_scale ${perf.transitionAnimationScale}`,
    `%ADB_CMD% shell settings put global animator_duration_scale ${perf.animatorDurationScale}`,
    keepAwakeOnCharge
      ? '%ADB_CMD% shell settings put global stay_on_while_plugged_in 3'
      : '%ADB_CMD% shell settings put global stay_on_while_plugged_in 0',
    'echo 4/4 Liberando caches temporales...',
    '%ADB_CMD% shell pm trim-caches 999G',
    'echo Listo. Activa Modo Avion y luego enciende Wi-Fi en el Samsung.',
    'pause',
  ];
  return lines.join('\r\n');
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
