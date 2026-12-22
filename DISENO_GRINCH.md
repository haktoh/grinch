# 🎄 El Juicio del Grinch — Especial Día de Reyes

Documento de diseño con todo lo hablado y acordado para la experiencia interactiva de **Sari** el Día de Reyes Magos.

---

## 1. Concepto general

- **Título:** El Juicio del Grinch (Especial Día de Reyes)
- **Protagonista:** Sari (no usar ningún mote)
- **Anfitrión / víctima de sus manías:** Héctor
- **Ocasión:** **Día de Reyes Magos** (6 de enero). Aunque Sari no celebra la Navidad, el propio Grinch se queja teatralmente de que Melchor, Gaspar y Baltasar le han obligado a salir de su cueva para hacer de portero gruñón de los 4 paquetes.
- **Dispositivo objetivo:** iPad (Safari iOS/iPadOS), tanto en horizontal como en vertical, conectado por Bluetooth a un altavoz externo.
- **Modo de voz:** Anti-eco con botón grande de **"Mantén pulsado para hablar"** (nunca micrófono siempre abierto).
- **Coste:** **100% gratuito** (capa gratuita de Gemini API para chat + voz TTS + Vercel para HTTPS).

---

## 2. Los 4 regalos físicos (⚠️ SOLO REFERENCIA PARA HÉCTOR)

> **REGLA DE ORO:** El Grinch **NO sabe qué hay dentro de ningún paquete** y **NO tiene permitido mencionar** ninguna pista relacionada con ellos (ni Galicia, ni paraguas, ni gatitos, ni dulces, ni *El viaje de Chihiro* / Ghibli, ni *Just Dance* / Nintendo Switch, ni bachata).

1. Dulces de Galicia (del viaje que hicieron juntos).
2. Paraguas de gatitos (para reponer el que perdió en ese viaje).
3. Libro de *El viaje de Chihiro* (*La aldea más allá de la niebla*).
4. *Just Dance* para Nintendo Switch 1.

*(Pendiente por Héctor: pegar el número físico `1`, `2`, `3` y `4` en cada paquete antes del día de Reyes).*

---

## 3. Personalidad, tono y "munición" del Grinch

- **Personalidad:** El Grinch clásico: sarcástico, teatral, picón, exagerado y sin filtros, aunque gracioso y entrañable en el fondo. Habla en **español de España** muy natural y coloquial.
- **Temática Reyes Magos:** Referencias a **Melchor, Gaspar y Baltasar**, los pajes, el roscón, la Noche de Reyes y la amenaza de **carbón**.
- **Comida que odia Sari (amenaza perfecta):** **Lentejas y garbanzos**. El Grinch amenaza con cambiarle el paquete por carbón y un buen táper de lentejas con garbanzos.

### Anécdotas y pruebas del "juicio" (incluidas en el System Prompt)

1. **Los plomos de casa:** Siempre pone los radiadores y ya le ha pasado **dos veces** ponerlos a la vez que el horno y hacer saltar todos los plomos.
2. **Despertares mañaneros:** Hace ruido por las mañanas cuando se despierta y despierta al pobre **Héctor** antes de su hora.
3. **El móvil perdido:** Siempre se deja el móvil tirado por ahí y luego nunca lo encuentra.
4. **Manías sin vergüenza:** Le arranca las pieles de las uñas y los granitos a Héctor, y hasta le mete el dedo en la oreja **dándole igual quién esté delante**.
5. **Trabajo en investigación:** Es enfermera y trabaja para una empresa de investigación en el **Hospital Clínico Universitario**.
6. **Sin filtros con Sara y Teresa:**
   - **Sara:** Compañera de trabajo que odia a Sari. El Grinch la usa como arma arrojadiza (*"a este paso le doy la razón a Sara"*, *"le mando tu paquete a Sara"*).
   - **Teresa:** La secretaria que les cae mal a ambos. Otra amenaza recurrente (*"o peor, se lo regalo a Teresa"*).

---

## 4. Cómo funciona el juicio por cada regalo (2–3 intercambios)

La dinámica está pensada para que sea ágil, divertida y no se haga eterna (~2–3 turnos de Sari por regalo, es decir, unos 10–15 minutos en total contando abrir los paquetes):

- **Regalo #1 — El Caso Eléctrico y Mañanero:** El Grinch abre el juicio acusándola de dejar sin luz a media casa con los radiadores + horno y de despertar a Héctor antes de hora. Para ceder el #1, Sari tiene que defenderse o prometer una tregua eléctrica/silenciosa (o hacerle la pelota al Grinch).
- **Regalo #2 — El Caso del Móvil Perdido y las Manías:** Le echa en cara lo de perder el móvil cada dos por tres y, sobre todo, arrancarle pellejos/granitos a Héctor y meterle el dedo en la oreja delante de todo el mundo. Le pide una confesión o excusa graciosa.
- **Regalo #3 — El Tribunal del Clínico (Sara y Teresa):** Saca el comodín del Hospital Clínico Universitario y amenaza sin filtros con entregarle el paquete #3 a **Sara** o a **Teresa**. Sari tiene que convencerle de que se lo merece mil veces más que ellas.
- **Regalo #4 — La Prueba Final de los Reyes:** Última ronda dramática con amenaza de **carbón + lentejas y garbanzos**. Cuando Sari supera la última prueba, el Grinch refunfuña, le cede el #4 y le suelta una despedida de **¡Felices Reyes!** a regañadientes.

En cualquier momento, Héctor tiene un **botón secreto de emergencia**: triple toque rápido en la esquina superior izquierda para abrir un mini panel (desbloquear el siguiente regalo manualmente, cambiar la API Key o voz, o reiniciar la sesión).

---

## 5. Modelos, respaldo automático y voz del Grinch (TTS)

- **Chat (escuchar a Sari → JSON):** empieza por **`gemini-helium`** (gratis en Google AI Studio). Si algún modelo falla o alcanza límite, salta automáticamente al siguiente en cadena:
  `gemini-helium` → `gemini-4-hydrogen` → `gemini-2.5-flash` → `gemini-2.5-flash-lite`.
- **¿Se puede poner voz de Grinch con Gemini?** **Sí, bastante conseguida.** La app usa **`gemini-3.8-flash-tts`** (con respaldo automático a `gemini-3.8-flash-lite-tts` y `gemini-2.5-flash-preview-tts`), que permite:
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
