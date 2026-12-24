# Albor

Herramienta local para dar segunda vida a un Samsung antiguo. El equipo objetivo es el Galaxy A10 (SM-A105M), como reproductor de música y transporte Hi-Fi dedicado.

## Uso local

Requiere Windows, Node.js 22.12 o posterior y el driver USB de Samsung.

1. Descarga [platform-tools](https://developer.android.com/tools/releases/platform-tools) de Google y extráelo en `tools/`, de modo que exista `tools/platform-tools/adb.exe`.
2. Ejecuta:

```
npm install
npm run dev
```

3. Abre http://localhost:3000, conecta el teléfono con la depuración USB activa y pulsa «Conectar USB».

Otros comandos: `npm run lint` (revisión de tipos), `npm run build` y `npm start` (sirve la versión compilada).

## Cómo funciona

- `server/`: servidor local que ejecuta `adb.exe`. Solo escucha en `127.0.0.1`, exige un token que cambia en cada arranque y rechaza peticiones de otras páginas.
- `firmware/`: carpeta local (fuera de Git) para comprobar firmware y Magisk: modelo, binario, MD5 de Samsung y SHA256.
- `src/services/adbClient.ts`: lecturas del teléfono; las ejecuta el servidor.
- `src/services/localSession.ts`: sesión del navegador contra ese servidor.

## Seguridad

- Por ahora Albor es de solo lectura: el servidor acepta una lista cerrada de consultas y no tiene rutas para borrar, desinstalar ni reiniciar.
- Albor no flashea nada: ese proceso se hace aparte, con Odin.
- Cuando se habiliten los reinicios, pedirán confirmación y al menos 60 % de batería.

## Privacidad

`.aistudio/` y `public/assets/aistudio/` contienen capturas personales. Están excluidas de Git y no deben publicarse.
