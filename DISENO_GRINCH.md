# 🎄 El Juicio del Grinch — Especial Día de Reyes

Documento de diseño con todo lo hablado y acordado para la experiencia interactiva de **Sari** el Día de Reyes Magos.

---

## 1. Concepto general

- **Título:** El Juicio del Grinch (Especial Día de Reyes)
- **Protagonista:** Sari (no usar ningún mote)
- **Anfitrión / víctima de sus manías:** Héctor
- **Ocasión:** **Día de Reyes Magos** (6 de enero). Aunque Sari no celebra la Navidad, el propio Grinch se queja teatralmente de que Melchor, Gaspar y Baltasar le han obligado a salir de su cueva para hacer de portero gruñón de los 4 paquetes.
- **Dispositivo objetivo:** iPad (Safari iOS/iPadOS), tanto en horizontal como en vertical, conectado por Bluetooth a un altavoz externo.
- **Modo de voz:** Manos libres con detección de voz local (**VAD**) en el navegador: un solo botón para activar/silenciar el micro, envío automático al callarse (~1,25 s) con opción de pulsar para enviar al instante, pausa automática mientras el Grinch piensa/habla (anti-eco) y auto-silencio al desbloquear cada paquete. **0 tokens en silencio.**
- **Coste:** **100% gratuito** (capa gratuita de Gemini API para chat + voz TTS + Vercel para HTTPS).

---

## 2. Los 4 regalos físicos (⚠️ SOLO REFERENCIA PARA HÉCTOR)

> **REGLA DE ORO (doble blindaje):** El Grinch **NO sabe qué hay dentro de ningún paquete** y **NO tiene permitido mencionar** ninguna pista relacionada con ellos (ni Galicia, ni paraguas, ni gatitos, ni dulces, ni *El viaje de Chihiro* / Ghibli, ni *Just Dance* / Nintendo Switch, ni bachata). Además del prompt, hay un **filtro antispoilers en código** (`FORBIDDEN_SPOILER_PATTERNS` en `grinchConfig.js` / `geminiService.js`) que bloquea cualquier respuesta prohibida antes de mostrarla o reproducirla.

1. Dulces de Galicia (del viaje que hicieron juntos).
2. Paraguas de gatitos (para reponer el que perdió en ese viaje).
3. Libro de *El viaje de Chihiro* (*La aldea más allá de la niebla*).
4. *Just Dance* para Nintendo Switch 1.

*(Pendiente por Héctor: pegar el número físico `1`, `2`, `3` y `4` en cada paquete antes del día de Reyes).*

---

## 3. Personalidad, tono y "munición" del Grinch

- **Personalidad:** El verdadero Grinch: travieso, malvado, teatrero, sarcástico, picón, egocéntrico y obsesionado con robar y arruinar los Reyes, aunque con chispa y humor (nunca cruel de verdad con Sari, sin filtros con Sara y Teresa). Habla en **español de España** muy natural y castizo.
- **Temática Reyes Magos:** Referencias a **Melchor, Gaspar y Baltasar**, los pajes, el roscón, la Noche de Reyes y la amenaza de **carbón**.
- **Comida que odia Sari (amenaza perfecta):** **Lentejas y garbanzos** y la **ensalada de su madre** (pura lechuga seca sin absolutamente nada más). El Grinch amenaza con cambiarle el paquete por carbón + táper de lentejas con garbanzos + un bol gigante de lechuga seca de su madre.

### Anécdotas y pruebas del "juicio" (repartidas por paquete para no repetir)

1. **Los plomos de casa:** Siempre pone los radiadores y ya le ha pasado **dos veces** ponerlos a la vez que el horno y hacer saltar todos los plomos.
2. **Despertares mañaneros:** Hace ruido por las mañanas cuando se despierta y despierta al pobre **Héctor** antes de su hora.
3. **Podcasts nocturnos:** A veces se duerme con un podcast puesto en el móvil.
4. **Furia al volante:** Conduciendo se enfada muchísimo con la gente.
5. **El móvil perdido:** Siempre se deja el móvil tirado por ahí y luego nunca lo encuentra.
6. **Manías sin vergüenza:** Le arranca las pieles de las uñas y los granitos a Héctor, y hasta le mete el dedo en la oreja **dándole igual quién esté delante**.
7. **Trabajo en investigación:** Es enfermera y trabaja para una empresa de investigación en el **Hospital Clínico Universitario**.
8. **Sin filtros con Sara y Teresa:**
   - **Sara:** Compañera de trabajo que odia a Sari. El Grinch la usa como arma arrojadiza (*"a este paso le doy la razón a Sara"*, *"le mando tu paquete a Sara"*).
   - **Teresa:** La secretaria que les cae mal a ambos. Otra amenaza recurrente (*"o peor, se lo regalo a Teresa"*).
9. **La cola infernal:** Le pone muy nerviosa que la toquen desconocidos en colas (el Grinch amenaza traviesamente con condenarla a una cola eterna de rebajas llena de gente rozándole el codo).

---

## 4. Cómo funciona el juicio por cada regalo (2–4 intercambios con pruebas)

Solo se inyecta en el prompt la munición y prueba del paquete actual para que el Grinch **nunca repita temas** entre paquetes:

- **Regalo #1 — Caos en casa y noches de podcast (2–3 turnos):** Plomos (radiadores + horno dos veces), despertar a Héctor y dormir con podcasts en el móvil. **Prueba:** juramento solemne en voz alta prometiendo no volver a fundir los plomos ni despertar a Héctor antes de hora.
- **Regalo #2 — Furia al volante y manías sin vergüenza (3–4 turnos — duro):** Enfadarse conduciendo, perder el móvil y sus manías públicas con Héctor (pieles, granitos y dedo en la oreja). **Prueba:** decirle **algo bonito y cursi a Héctor en voz alta delante del Grinch** (al Grinch le da tanto asco tanta cursilería que se rinde y suelta el paquete).
- **Regalo #3 — El Tribunal del Clínico y la Cola Infernal (3–4 turnos — duro):** Amenaza sin filtro con dar el paquete a **Sara** o a **Teresa la secretaria**, y broma traviesa de condenarla a una cola eterna llena de desconocidos pegadísimos. **Prueba:** hacerle la pelota descaradamente al Grinch en voz alta (reconociendo que es mejor que los Reyes Magos).
- **Regalo #4 — El Menú Maldito (2–3 turnos — asalto final):** Amenaza final de **carbón + lentejas con garbanzos + bol gigante de lechuga seca de su madre sin nada más**. **Prueba:** elegir entre **cantar 2 versos de un villancico** o hacer un **alegato final dramático** suplicando que no se lleve el último paquete a su cueva. Al ceder, suelta unos **¡Felices Reyes, Sari!** muy a regañadientes.

En cualquier momento, Héctor tiene un **botón secreto de emergencia**: triple toque rápido en la esquina superior izquierda para abrir un mini panel (desbloquear el siguiente regalo manualmente, cambiar la API Key o voz, o reiniciar la sesión).

---

## 5. Modelos, respaldo automático y voz del Grinch (TTS)

- **Chat (escuchar a Sari → JSON):** empieza por **`gemini-helium`** con `thinkingConfig: { thinkingLevel: 'low' }` para evitar la latencia del *thinking* `high` por defecto manteniendo ingenio y cumplimiento de reglas. Cadena de respaldo automática:
  `gemini-helium` → `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-2.5-flash` (con `thinkingBudget: 0`).
- **¿Se puede poner voz de Grinch con Gemini?** **Sí, bastante conseguida.** La app usa **`gemini-3.8-flash-tts`** con `languageCode: 'es-ES'` en `speechConfig` para forzar español de España con distinción `c`/`z` (con respaldo automático a `gemini-3.8-flash-lite-tts` y `gemini-2.5-flash-preview-tts`), que permite:
  1. Elegir una voz masculina grave/áspera (`Algenib`, `Charon`, `Fenrir` u `Orus`).
  2. Pasarle una **instrucción de estilo en lenguaje natural** junto al texto: *"Lee esto en español de España como un villano gruñón, sarcástico, teatral y con voz grave, rasposa y pícara, al estilo del Grinch"*.
- **Nota técnica importante para iPad Safari:** Gemini TTS devuelve audio PCM crudo (`audio/L16;rate=24000`). La app le añade automáticamente una cabecera **WAV (44 bytes)** en memoria para que Safari en iPad lo reproduzca sin fallos y lo pase por el `AnalyserNode` para mover la boca del personaje.
- **Fallbacks finales:**
  - Si fallan todos los modelos de Gemini TTS, cae automáticamente a `window.speechSynthesis` en español con tono grave (`pitch` reducido) y simulación de lip-sync.
  - Además queda preparado `VITE_TTS_PROVIDER=elevenlabs` por si en algún momento se quiere probar con la cuenta gratuita de ElevenLabs (~10.000 caracteres/mes).

---

## 6. Imágenes del Grinch (PNGTuber)

Ubicadas en `/public/images/`:
- `grinch-closed.png` — Boca cerrada, mirada gruñona/sarcástica.
- `grinch-open.png` — Misma pose, encuadre y fondo, con la boca abierta hablando.
- `grinch-defeated.png` — Misma pose, encuadre y fondo, con cara de resignado/derrotado cuando cede un regalo.

---

## 7. Checklist antes del Día de Reyes

- [ ] Subir el proyecto a Vercel desde el repo `https://github.com/haktoh/grinch.git`.
- [ ] Añadir `VITE_GEMINI_API_KEY` en las variables de entorno de Vercel (o pegarla en el iPad desde el modal inicial / panel secreto).
- [ ] Pegar los números `1`, `2`, `3` y `4` en los 4 paquetes físicos.
- [ ] Probar el iPad emparejado al altavoz Bluetooth en la misma habitación (comprobar volumen, micrófono y que Safari concede permiso).
- [ ] Tener a mano el truco del **triple toque arriba a la izquierda** por si el micro o la API se ponen tontos en directo.
