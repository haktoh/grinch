import React, { useEffect, useRef, useState } from 'react';

/**
 * Hand-crafted 1966 Chuck Jones / Dr. Seuss Grinch cel animation.
 * Sculpted to match the iconic 3/4 smug silhouette:
 *  - Long wavy S-curved top fur tufts (not stiff triangles)
 *  - Huge rounded cheeks bulging high beside his eyes, tapering to a sharp chin
 *  - Narrow, hooded, slanted yellow eyes with vertical crimson irises
 *  - Heavy sweeping feathery brows & scrunched nose close under the eyes
 *  - Big puffed Dr. Seuss muzzle with the curved philtrum
 *  - Sleek asymmetrical olive-gold shaggy neck ruff
 *  - Real-time audio-driven lip-sync + iconic creeping cheek-wide evil grin
 */
export function GrinchCartoon({
  mood = 'grumpy',
  level = 0,
  isSpeaking = false,
  isRecording = false,
  isThinking = false,
  forceGrin = null,
  forceMouth = null,
}) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [grinTarget, setGrinTarget] = useState(false);
  const [grinAmount, setGrinAmount] = useState(0);
  const grinRafRef = useRef(null);
  const grinValRef = useRef(0);

  // Natural periodic blinking
  useEffect(() => {
    let blinkTimeout;
    let openTimeout;
    const scheduleBlink = () => {
      const delay = 2600 + Math.random() * 3500;
      blinkTimeout = setTimeout(() => {
        setIsBlinking(true);
        openTimeout = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 135);
      }, delay);
    };
    scheduleBlink();
    return () => {
      clearTimeout(blinkTimeout);
      clearTimeout(openTimeout);
    };
  }, []);

  // Shifty sinister side-glances
  useEffect(() => {
    if (isRecording) {
      setEyeOffset({ x: 0.8, y: 1.2 });
      return;
    }
    if (isThinking) {
      setEyeOffset({ x: 3.5, y: -1.8 });
      return;
    }
    const interval = setInterval(() => {
      const choices = [
        { x: 0, y: 0 },
        { x: -3.2, y: 0 },
        { x: 3.2, y: -0.6 },
        { x: 0.8, y: 0.9 },
        { x: -1.8, y: 0.6 },
      ];
      setEyeOffset(choices[Math.floor(Math.random() * choices.length)]);
    }, 3000);
    return () => clearInterval(interval);
  }, [isRecording, isThinking]);

  // Iconic slow-creeping "wonderful, awful idea" grin trigger
  useEffect(() => {
    if (forceGrin !== null) return;
    if (mood === 'defeated' || isRecording) {
      setGrinTarget(false);
      return;
    }

    let startTimer;
    let endTimer;
    let loopInterval;

    if (mood === 'mocking' && !isSpeaking) {
      startTimer = setTimeout(() => {
        setGrinTarget(true);
        endTimer = setTimeout(() => setGrinTarget(false), 3200);
      }, 300);
    } else if (!isSpeaking) {
      loopInterval = setInterval(() => {
        if (Math.random() < 0.72) {
          setGrinTarget(true);
          endTimer = setTimeout(() => setGrinTarget(false), 2900);
        }
      }, 6500);
    } else {
      setGrinTarget(false);
    }

    return () => {
      clearTimeout(startTimer);
      clearTimeout(endTimer);
      clearInterval(loopInterval);
    };
  }, [mood, isSpeaking, isRecording, forceGrin]);

  // Smooth slow wicked creep UP, smooth ease down
  useEffect(() => {
    if (forceGrin !== null) {
      setGrinAmount(forceGrin);
      return;
    }
    const target = grinTarget ? 1 : 0;
    const step = () => {
      const current = grinValRef.current;
      const diff = target - current;
      if (Math.abs(diff) < 0.008) {
        grinValRef.current = target;
        setGrinAmount(target);
        grinRafRef.current = null;
        return;
      }
      const speed = target > current ? 0.042 : 0.085;
      grinValRef.current = current + diff * speed;
      setGrinAmount(grinValRef.current);
      grinRafRef.current = requestAnimationFrame(step);
    };
    grinRafRef.current = requestAnimationFrame(step);
    return () => {
      if (grinRafRef.current) cancelAnimationFrame(grinRafRef.current);
    };
  }, [grinTarget, forceGrin]);

  const mouthOpen =
    forceMouth !== null
      ? forceMouth
      : isSpeaking
      ? Math.max(0, Math.min(1, (level - 0.03) * 1.45))
      : 0;
  const g = grinAmount;
  const isDefeated = mood === 'defeated' && !isSpeaking && g < 0.1;

  // Dynamic facial mechanics anchored to the 3/4 smug silhouette
  const jawDrop = mouthOpen * 19; // keep mouth neatly tucked inside chin (never over ruff!)
  const cheekLift = g * 10 + mouthOpen * 2.5;
  const grinRightX = 326 + g * 18;
  const grinRightY = 266 - g * 28;
  const grinLeftX = 160 - g * 10;
  const grinLeftY = 278 - g * 14;
  const chinPointY = 368 + g * 6 + jawDrop * 0.2;

  // Eyelid squint & blink
  const squintDrop = isBlinking ? 26 : isDefeated ? 9 : g * 6 + (isRecording ? 4 : 0);

  // Subtle head motion
  const headY = isSpeaking ? -mouthOpen * 3.8 : 0;
  const headRot = isSpeaking ? Math.sin(mouthOpen * Math.PI) * 1.0 : g * -1.4;

  // Eyebrow acting
  let leftBrowTransform = 'translate(0, 0)';
  let rightBrowTransform = 'translate(0, 0)';
  if (isDefeated) {
    leftBrowTransform = 'translate(-2, 10) rotate(-18 205 186)';
    rightBrowTransform = 'translate(2, 10) rotate(18 282 182)';
  } else if (isRecording) {
    leftBrowTransform = 'translate(0, 5) rotate(6 205 186)';
    rightBrowTransform = 'translate(0, -8) rotate(-8 282 182)';
  } else if (g > 0.05) {
    leftBrowTransform = `translate(0, ${(-g * 6).toFixed(1)}) rotate(${(g * 5).toFixed(1)} 205 186)`;
    rightBrowTransform = `translate(0, ${(-g * 7).toFixed(1)}) rotate(${(-g * 6).toFixed(1)} 282 182)`;
  } else if (isSpeaking) {
    const lift = (-mouthOpen * 5.5).toFixed(1);
    leftBrowTransform = `translate(0, ${lift})`;
    rightBrowTransform = `translate(0, ${lift})`;
  }

  // Talking mouth cavity curve (sleek 3/4 angled cel mouth staying inside the chin)
  const talkPath = `M 188 ${320 - mouthOpen * 3}
    Q 244 ${330 - mouthOpen * 8} ${304 + mouthOpen * 8} ${292 - mouthOpen * 6}
    Q 274 ${342 + jawDrop * 0.85} 230 ${348 + jawDrop * 0.72}
    Q 204 ${344 + jawDrop * 0.45} 188 ${320 - mouthOpen * 3} Z`;

  return (
    <svg
      viewBox="0 0 500 540"
      className="grinch-cartoon-svg"
      role="img"
      aria-label="El Grinch"
    >
      <defs>
        {/* Classic moody twilight purple backdrop */}
        <radialGradient id="celBg2" cx="50%" cy="46%" r="64%">
          <stop offset="0%" stopColor={g > 0.3 ? '#5e358e' : '#4a2a70'} />
          <stop offset="68%" stopColor="#2c1747" />
          <stop offset="100%" stopColor="#180b29" />
        </radialGradient>

        {/* Authentic 1966 bright acid-lime fur */}
        <linearGradient id="seussGreen" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#93e318" />
          <stop offset="55%" stopColor="#82d10e" />
          <stop offset="100%" stopColor="#6eb60a" />
        </linearGradient>

        {/* Olive-brown shaggy neck ruff */}
        <linearGradient id="seussRuff" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#877d19" />
          <stop offset="100%" stopColor="#635b0f" />
        </linearGradient>

        {/* Classic bright yellow eye */}
        <linearGradient id="seussEye" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f5e625" />
          <stop offset="100%" stopColor="#e5b812" />
        </linearGradient>

        {/* Eye clips */}
        <clipPath id="gLeftEyeClip">
          <path d="M 182 215 C 194 205, 214 212, 224 226 C 212 235, 192 236, 182 225 Z" />
        </clipPath>
        <clipPath id="gRightEyeClip">
          <path d="M 244 226 C 258 206, 286 198, 306 206 C 302 224, 282 236, 244 232 Z" />
        </clipPath>
        <clipPath id="gTalkClip">
          <path d={talkPath} />
        </clipPath>
      </defs>

      {/* Backdrop */}
      <rect width="500" height="540" fill="url(#celBg2)" />

      {/* Skinny green torso + sleek asymmetrical 1966 olive neck ruff */}
      <g className="grinch-body-breath">
        {/* Neck / chest column */}
        <path
          d="M 240 368 C 246 396, 250 418, 246 540 L 320 540 C 316 442, 312 396, 306 364 Z"
          fill="url(#seussGreen)"
          stroke="#111209"
          strokeWidth="3.6"
          strokeLinejoin="round"
        />

        {/* Iconic drooping jagged olive ruff */}
        <path
          d="M 272 362
             C 248 378, 224 416, 214 452
             L 234 446
             L 220 492
             L 252 466
             L 246 520
             L 284 470
             L 304 510
             L 318 446
             C 316 410, 308 378, 294 360
             Q 282 366 272 362 Z"
          fill="url(#seussRuff)"
          stroke="#111209"
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        <path d="M 250 410 L 236 456" stroke="#111209" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M 282 404 L 274 468" stroke="#111209" strokeWidth="2.1" strokeLinecap="round" />
      </g>

      {/* Main animated 3/4 Chuck Jones Grinch Head */}
      <g
        className="grinch-head-group"
        transform={`translate(0, ${headY.toFixed(2)}) rotate(${headRot.toFixed(2)} 255 360)`}
      >
        {/* === SILHOUETTE: Long wavy S-curved twin tufts + huge high puffy cheeks + sharp pointed chin === */}
        <path
          d={`M 252 122
              C 250 96, 240 82, 224 72
              C 206 60, 178 68, 152 60
              C 162 72, 180 80, 198 84
              C 218 89, 232 104, 234 128
              C 204 142, 186 168, 182 196
              C 148 188, 122 204, 114 236
              C 108 264, 122 296, 146 318
              C 172 342, 200 356, 232 ${chinPointY}
              C 272 362, 314 344, 344 318
              C 374 290, 388 250, 378 214
              C 368 184, 340 166, 312 174
              C 312 146, 298 122, 276 112
              C 292 84, 316 66, 346 58
              C 368 52, 388 46, 404 34
              C 386 38, 366 40, 342 42
              C 308 46, 272 68, 252 122 Z`}
          fill="url(#seussGreen)"
          stroke="#111209"
          strokeWidth="3.8"
          strokeLinejoin="round"
        />

        {/* Delicate organic Chuck Jones ink creases (forehead + cheeks) */}
        <g fill="none" stroke="#111209" strokeLinecap="round">
          {/* Forehead ridges */}
          <path d="M 206 146 C 218 136, 230 132, 240 130" strokeWidth="1.9" />
          <path d="M 202 158 C 214 148, 226 142, 236 140" strokeWidth="1.7" />
          <path d="M 262 128 C 276 126, 290 130, 300 138" strokeWidth="1.9" />
          <path d="M 268 140 C 282 138, 294 144, 304 152" strokeWidth="1.7" />

          {/* Iconic concentric rounded cheek fur lines on both huge bulging cheeks */}
          <g transform={`translate(0, ${(-cheekLift * 0.35).toFixed(1)})`}>
            {/* Left huge cheek */}
            <path d="M 134 218 C 122 238, 126 266, 146 286" strokeWidth="1.8" />
            <path d="M 148 214 C 138 232, 140 256, 156 274" strokeWidth="1.6" />
            <path d="M 162 216 C 154 230, 156 248, 166 262" strokeWidth="1.4" opacity="0.8" />

            {/* Right huge cheek */}
            <path d="M 358 198 C 374 224, 368 262, 344 292" strokeWidth="1.8" />
            <path d="M 344 202 C 358 224, 354 256, 334 282" strokeWidth="1.6" />
            <path d="M 332 208 C 344 226, 340 252, 324 274" strokeWidth="1.4" opacity="0.8" />
          </g>

          {/* Subtle chin fold crease (only when smiling/talking, never under the defeated frown) */}
          {!isDefeated && (
            <path
              d={`M 216 ${chinPointY - 14} C 232 ${chinPointY - 8}, 248 ${chinPointY - 8}, 264 ${chinPointY - 14}`}
              strokeWidth="1.8"
              opacity="0.8"
            />
          )}
        </g>

        {/* === LEFT EYE (Narrow slanted hooded yellow eye + vertical red iris) === */}
        <g>
          <path
            d="M 182 215 C 194 205, 214 212, 224 226 C 212 235, 192 236, 182 225 Z"
            fill="url(#seussEye)"
          />
          <g clipPath="url(#gLeftEyeClip)">
            <g transform={`translate(${eyeOffset.x}, ${eyeOffset.y})`}>
              <ellipse cx="206" cy="222" rx="4.8" ry="8.8" fill="#d91e1e" stroke="#4f0606" strokeWidth="1.2" />
              <ellipse cx="206" cy="221" rx="1.6" ry="3.4" fill="#180404" />
            </g>
            {/* Heavy upper hooded eyelid */}
            <path
              d={`M 172 194 L 234 194 L 234 ${208 + squintDrop} Q 204 ${214 + squintDrop} 172 ${205 + squintDrop} Z`}
              fill="#82d10e"
              stroke="#111209"
              strokeWidth="2.4"
            />
          </g>
          <path
            d="M 182 215 C 194 205, 214 212, 224 226 C 212 235, 192 236, 182 225 Z"
            fill="none"
            stroke="#111209"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Corner eye lashes & under-eye crease */}
          <path d="M 182 215 L 172 206" stroke="#111209" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M 180 232 Q 202 242 222 236" fill="none" stroke="#111209" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M 184 240 Q 200 247 216 243" fill="none" stroke="#111209" strokeWidth="1.3" opacity="0.75" strokeLinecap="round" />
        </g>

        {/* === RIGHT EYE (Longer slanted menacing 3/4 eye + vertical red iris) === */}
        <g>
          <path
            d="M 244 226 C 258 206, 286 198, 306 206 C 302 224, 282 236, 244 232 Z"
            fill="url(#seussEye)"
          />
          <g clipPath="url(#gRightEyeClip)">
            <g transform={`translate(${eyeOffset.x}, ${eyeOffset.y})`}>
              <ellipse cx="276" cy="218" rx="5.2" ry="9.4" fill="#d91e1e" stroke="#4f0606" strokeWidth="1.2" />
              <ellipse cx="276" cy="217" rx="1.7" ry="3.6" fill="#180404" />
            </g>
            {/* Heavy upper hooded eyelid */}
            <path
              d={`M 234 190 L 316 190 L 316 ${200 + squintDrop} Q 274 ${214 + squintDrop} 234 ${210 + squintDrop} Z`}
              fill="#82d10e"
              stroke="#111209"
              strokeWidth="2.4"
            />
          </g>
          <path
            d="M 244 226 C 258 206, 286 198, 306 206 C 302 224, 282 236, 244 232 Z"
            fill="none"
            stroke="#111209"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path d="M 306 206 L 318 197" stroke="#111209" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M 248 238 Q 278 242 306 226" fill="none" stroke="#111209" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M 260 245 Q 282 246 302 236" fill="none" stroke="#111209" strokeWidth="1.3" opacity="0.75" strokeLinecap="round" />
        </g>

        {/* === FEATHERY SWEEPING WICKED EYEBROWS === */}
        <g className="grinch-brow" transform={leftBrowTransform}>
          <path
            d="M 230 220 C 212 198, 190 178, 166 154 C 180 174, 200 198, 224 222 Z"
            fill="#111209"
          />
          <path d="M 176 168 L 160 156" stroke="#111209" strokeWidth="2" strokeLinecap="round" />
          <path d="M 188 180 L 170 170" stroke="#111209" strokeWidth="1.8" strokeLinecap="round" />
        </g>
        <g className="grinch-brow" transform={rightBrowTransform}>
          <path
            d="M 238 222 C 258 190, 290 162, 324 134 C 300 164, 272 192, 246 224 Z"
            fill="#111209"
          />
          <path d="M 314 148 L 328 134" stroke="#111209" strokeWidth="2" strokeLinecap="round" />
          <path d="M 298 164 L 316 152" stroke="#111209" strokeWidth="1.8" strokeLinecap="round" />
        </g>

        {/* Tight bridge frown creases between the brows */}
        <path d="M 229 216 L 228 232" stroke="#111209" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M 236 218 L 236 234" stroke="#111209" strokeWidth="1.8" strokeLinecap="round" />

        {/* === SCRUNCHED DR. SEUSS NOSE (High up, tucked right under the eyes) === */}
        <path
          d="M 204 252 C 206 240, 222 238, 232 246 C 240 242, 250 246, 250 256 C 242 260, 214 260, 204 252 Z"
          fill="#82d10e"
          stroke="#111209"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />

        {/* === HUGE PUFFED UPPER MUZZLE PHILTRUM (Only when smiling/talking so it never crosses the frown) === */}
        {!isDefeated && (
          <path
            d={`M 216 258 C 208 286, 210 308, 228 ${mouthOpen > 0.04 ? 320 - mouthOpen * 5 : chinPointY - 14}`}
            fill="none"
            stroke="#111209"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        )}

        {/* === MOUTH & LEGENDARY 1966 EVIL GRIN === */}
        {mouthOpen > 0.04 ? (
          /* SMOOTH 3/4 LIP-SYNC TALKING MOUTH */
          <g>
            <path d={talkPath} fill="#3f0811" />
            <g clipPath="url(#gTalkClip)">
              {/* Slanted cartoon upper teeth */}
              <path
                d={`M 188 ${319 - mouthOpen * 3}
                    Q 244 ${330 - mouthOpen * 8} ${304 + mouthOpen * 8} ${290 - mouthOpen * 6}
                    L ${298 + mouthOpen * 6} ${304 - mouthOpen * 3}
                    Q 244 ${340 - mouthOpen * 4} 192 ${330 - mouthOpen * 1} Z`}
                fill="#f5f0c8"
                stroke="#111209"
                strokeWidth="2"
              />
              {/* Subtle red tongue */}
              <ellipse
                cx="244"
                cy={338 + jawDrop * 0.55}
                rx={22 + mouthOpen * 10}
                ry={8 + mouthOpen * 6}
                fill="#bf2f3f"
              />
            </g>
            <path d={talkPath} fill="none" stroke="#111209" strokeWidth="3.2" strokeLinejoin="round" />
          </g>
        ) : isDefeated ? (
          /* RESIGNED / DEFEATED GRUMPY FROWN */
          <path
            d="M 186 334 C 216 312, 266 310, 306 326"
            fill="none"
            stroke="#111209"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
        ) : (
          /* CLASSIC 1966 WRAPPED MUZZLE SMILE -> CREEPING CHEEK TEETH GRIN! */
          <g>
            {/* Iconic side wedge of slanted white teeth tucked along the right cheek curve (like the real 1966 cel!) */}
            {g > 0.25 && (
              <g opacity={Math.min(1, (g - 0.25) * 1.6)}>
                <path
                  d={`M 294 316 Q 312 290 ${grinRightX - 8} ${grinRightY + 10}
                      Q 318 308 304 322 Z`}
                  fill="#f5f2d6"
                  stroke="#111209"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                {/* Vertical comic tooth ticks along the cheek wedge */}
                <path
                  d={`M 304 300 L 314 304
                      M 310 288 L 320 292
                      M 316 276 L 324 280`}
                  stroke="#111209"
                  strokeWidth="1.6"
                  opacity={Math.min(1, (g - 0.35) * 1.8)}
                />
              </g>
            )}

            {/* Main sweeping smile line wrapping tightly around his enormous puffed muzzle */}
            <path
              d={`M ${grinLeftX} ${grinLeftY}
                  C 156 322, 186 346, 228 ${chinPointY - 14}
                  C 272 346, 314 314, ${grinRightX} ${grinRightY}`}
              fill="none"
              stroke="#111209"
              strokeWidth="3.3"
              strokeLinecap="round"
            />

            {/* Cheek smile dimple curling sharply upward on the right cheek */}
            <path
              d={`M ${grinRightX - 10} ${grinRightY - 4} Q ${grinRightX + 2} ${grinRightY - 6} ${grinRightX + 10} ${grinRightY + 4}`}
              fill="none"
              stroke="#111209"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d={`M ${grinLeftX - 8} ${grinLeftY + 2} Q ${grinLeftX} ${grinLeftY - 8} ${grinLeftX + 10} ${grinLeftY - 6}`}
              fill="none"
              stroke="#111209"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        )}
      </g>
    </svg>
  );
}
