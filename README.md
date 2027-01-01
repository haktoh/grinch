# 🎄 El Juicio del Grinch — Especial Día de Reyes

App web interactiva pensada para **iPad (Safari iOS/iPadOS)**, **móvil Android (Chrome)** y **escritorio PC** donde **Sari** habla por voz con el Grinch para desbloquear 4 regalos físicos numerados del 1 al 4 el Día de Reyes.

Toda la documentación y las decisiones de diseño están en [DISENO_GRINCH.md](./DISENO_GRINCH.md).

## Funcionalidades destacadas

- **Diseño adaptable (móvil, iPad y PC)**: layout compacto en móvil y centrado en bloque (Grinch + subtítulos amplios sin cortes innecesarios) en iPad y pantallas de escritorio.

- **Conversación manos libres por voz** con detección local de voz (VAD adaptativo) que se ajusta al ruido ambiente, tolera pausas naturales (~1,45 s) sin cortar a mitad de frase, evita descartes silenciosos y libera automáticamente el micrófono mientras habla el Grinch para mantener el volumen multimedia al máximo en iPad, Android y Bluetooth.
- **Voz en streaming (Gemini TTS SSE)** con respaldo automático y animación labial reactiva al audio.
- **Conversación real con memoria**: guarda la transcripción breve de lo que dice Sari (`user_transcript`) en el historial, evita repetir frases o argumentos dentro del mismo paquete, usa `thinkingLevel: 'low'` (y `temperature: 0.85`) para mayor ingenio y ortografía correcta en español de España.
- **Progreso guardado (`localStorage`)**: si la pestaña se recarga o la pantalla se bloquea, el juego permite continuar donde se quedó sin perder paquetes desbloqueados.
- **Screen Wake Lock**: mantiene la pantalla encendida en iPad y Android durante la partida.
- **Celebración visual y háptica**: confeti festivo al desbloquear cada paquete (más intenso en el #4), vibración suave en Android y aviso claro para reactivar el micro tras abrir el regalo físico.

## Requisitos

- Node.js 18+
- Una API Key gratuita de **Google Gemini** (`https://aistudio.google.com/apikey`)

## Probar en local

```bash
npm install
cp .env.example .env
# Rellena VITE_GEMINI_API_KEY en .env (opcional: también puedes meterla en el iPad)
npm run dev
```

> **Nota para iPad:** Safari bloquea el micrófono en `http://192.168.x.x`. Para probarlo en el iPad con micrófono real, súbelo a **Vercel** (gratis, con HTTPS automático) o usa un túnel HTTPS (`cloudflared tunnel`).

## Desplegar en Vercel (2 minutos)

1. Ve a [vercel.com](https://vercel.com) e importa el repo `haktoh/grinch` (cada push a `main` despliega automáticamente si ya está conectado).
2. En **Environment Variables**, añade:
   - `GEMINI_API_KEY` = tu clave de Gemini (recomendada: se queda privada en los endpoints `/api/gemini` y `/api/gemini-stream`).
   - *(Alternativa opcional)* `VITE_GEMINI_API_KEY` = tu clave de Gemini si prefieres llamar a Gemini desde el cliente.
   - *(Opcional)* `VITE_GEMINI_TTS_VOICE` = `Algenib` (o `Charon`, `Fenrir`, `Orus`).
3. Pulsa **Deploy** (o **Redeploy** tras cambiar variables de entorno).
4. Abre la URL HTTPS desde Safari en el iPad o Chrome en Android. Puedes usar *"Compartir → Añadir a pantalla de inicio"* para que vaya a pantalla completa como una app.

## Panel secreto de emergencia

Haz **3 toques rápidos en la esquina superior izquierda** para:
- Desbloquear el siguiente regalo manualmente si el Grinch se pone cabezota o falla el micro.
- Ver diagnósticos rápidos de chat, voz y micrófono (ruido base, último envío y último descarte si lo hubo).
- Abrir la configuración (API Key, voz de TTS, sensibilidad de lip-sync).
- Reiniciar la partida.
