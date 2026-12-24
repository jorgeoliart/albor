# Albor

Herramienta local para dar segunda vida a un Samsung antiguo. El equipo objetivo es el Galaxy A10 (SM-A105M), como reproductor de música y transporte Hi-Fi dedicado.

## Uso local

Requiere Node.js 22.12 o posterior y Chrome o Edge (la conexión actual usa WebUSB).

```
npm install
npm run dev
```

Abre http://localhost:3000.

Otros comandos: `npm run lint` (revisión de tipos) y `npm run build`.

## Seguridad

- Albor no flashea nada: ese proceso se hace aparte, con Odin.
- Los reinicios a Download Mode y Recovery piden confirmación y se bloquean si la batería está por debajo del 60 % o no se puede leer.

## Privacidad

`.aistudio/` y `public/assets/aistudio/` contienen capturas personales. Están excluidas de Git y no deben publicarse.
