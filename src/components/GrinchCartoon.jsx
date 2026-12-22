import React, { useEffect, useRef, useState } from 'react';

/**
 * Hand-crafted classic 1966 Chuck Jones / Dr. Seuss cartoon Grinch SVG
 * with real cel-animation behaviors:
 *  - Exact quadratic Bezier mouth math (zero gaps or floating teeth)
 *  - Smooth audio-driven lip-sync (upper lip flex, jaw drop, crooked teeth, tongue)
 *  - Legendary slow-creeping "wonderful, awful idea" evil grin up into his cheeks
 *  - Natural blinking, shifty yellow-and-red eyes, expressive wicked eyebrows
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

  // Natural periodic eye blinking
  useEffect(() => {
    let blinkTimeout;
    let openTimeout;
    const scheduleBlink = () => {
      const delay = 2500 + Math.random() * 3400;
      blinkTimeout = setTimeout(() => {
        setIsBlinking(true);
        openTimeout = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 140);
      }, delay);
    };
    scheduleBlink();
    return () => {
      clearTimeout(blinkTimeout);
      clearTimeout(openTimeout);
    };
  }, []);

  // Shifty, suspicious cartoon eye glances
  useEffect(() => {
    if (isRecording) {
      setEyeOffset({ x: 0, y: 1.5 });
      return;
    }
    if (isThinking) {
      setEyeOffset({ x: 6, y: -2.5 });
      return;
    }
    const interval = setInterval(() => {
      const choices = [
        { x: 0, y: 0 },
        { x: -5, y: -0.5 },
        { x: 5, y: -0.5 },
        { x: 0, y: 1 },
        { x: -3, y: 0.5 },
        { x: 3, y: -1 },
      ];
      setEyeOffset(choices[Math.floor(Math.random() * choices.length)]);
    }, 2800);
    return () => clearInterval(interval);
  }, [isRecording, isThinking]);

  // Trigger the legendary slow creeping evil grin on mocking turns & periodically while idle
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
        if (Math.random() < 0.7) {
          setGrinTarget(true);
          endTimer = setTimeout(() => setGrinTarget(false), 2900);
        }
      }, 6800);
    } else {
      setGrinTarget(false);
    }

    return () => {
      clearTimeout(startTimer);
      clearTimeout(endTimer);
      clearInterval(loopInterval);
    };
  }, [mood, isSpeaking, isRecording, forceGrin]);

  // Smooth slow creep UP (like the iconic 1966 animation!) and smooth ease back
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
      const speed = target > current ? 0.04 : 0.085;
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

  const g = grinAmount; // 0..1 creeping evil grin
  const isDefeated = mood === 'defeated' && !isSpeaking && g < 0.1;

  // === Exact quadratic Bezier mouth geometry ===
  // 1) Closed smirk -> Evil grin creeping HIGH up into the cheeks
  const smirkLeftX = 166 - g * 36; // 166 -> 130
  const smirkRightX = 334 + g * 36; // 334 -> 370
  const smirkCornerY = 304 - g * 56; // 304 -> 248 (right up next to his eyes!)
  const smirkMidY = 342 + g * 10; // exact lowest center y of smile: 342 -> 352
  const smirkCtrlY = 2 * smirkMidY - smirkCornerY; // mathematically puts midpoint at smirkMidY!
  const toothReveal = Math.max(0, (g - 0.38) / 0.62); // 0..1 wicked teeth flash at grin peak
  const grinLowerCtrlY = smirkCtrlY + 34 * toothReveal;
  const grinLowerMidY = (smirkCornerY + grinLowerCtrlY) / 2;

  // 2) Talking lip-sync mouth
  const jawDrop = mouthOpen * 40;
  const talkLeftX = 176 - mouthOpen * 6;
  const talkRightX = 324 + mouthOpen * 6;
  const talkCornerY = 308 - mouthOpen * 4;
  const talkUpperCtrlY = 348 - mouthOpen * 16;
  const talkLowerCtrlY = 356 + jawDrop * 2.25;
  const talkUpperMidY = (talkCornerY + talkUpperCtrlY) / 2;
  const talkLowerMidY = (talkCornerY + talkLowerCtrlY) / 2;

  // Exact philtrum bottom coordinate so it ALWAYS touches the upper lip cleanly
  const philtrumEndY =
    mouthOpen > 0.04 ? talkUpperMidY : isDefeated ? 324 : smirkMidY;

  // Eyebrow acting
  let leftBrowTransform = 'translate(0, 0) rotate(0 205 186)';
  let rightBrowTransform = 'translate(0, 0) rotate(0 295 186)';

  if (isDefeated) {
    leftBrowTransform = 'translate(0, 12) rotate(-18 205 186)';
    rightBrowTransform = 'translate(0, 12) rotate(18 295 186)';
  } else if (isRecording) {
    leftBrowTransform = 'translate(0, 6) rotate(6 205 186)';
    rightBrowTransform = 'translate(0, -10) rotate(-9 295 186)';
  } else if (g > 0.04) {
    const lift = (-g * 8).toFixed(1);
    const tilt = (g * 8).toFixed(1);
    leftBrowTransform = `translate(0, ${lift}) rotate(${tilt} 205 186)`;
    rightBrowTransform = `translate(0, ${lift}) rotate(${-tilt} 295 186)`;
  } else if (isSpeaking) {
    const lift = (-mouthOpen * 7).toFixed(1);
    leftBrowTransform = `translate(0, ${lift}) rotate(${(mouthOpen * 3.5).toFixed(1)} 205 186)`;
    rightBrowTransform = `translate(0, ${lift}) rotate(${(-mouthOpen * 3.5).toFixed(1)} 295 186)`;
  }

  // Eyelid squint/blink
  const squintY = isBlinking ? 38 : isDefeated ? 15 : g * 12 + (isRecording ? 7 : 0);

  // Subtle head bounce & tilt while talking/grinning
  const headY = isSpeaking ? -mouthOpen * 4.5 : 0;
  const headRot = isSpeaking ? Math.sin(mouthOpen * Math.PI) * 1.2 : g * -1.6;
  const cheekLift = g * 18 + mouthOpen * 4;

  // Talking mouth path string (reused for fill, clipPath, and crisp top stroke)
  const talkMouthPath = `M ${talkLeftX} ${talkCornerY}
    Q 250 ${talkUpperCtrlY} ${talkRightX} ${talkCornerY}
    Q 250 ${talkLowerCtrlY} ${talkLeftX} ${talkCornerY} Z`;

  // Evil grin teeth cavity path
  const grinTeethPath = `M ${smirkLeftX + 18} ${smirkCornerY + 12}
    Q 250 ${smirkCtrlY - 4} ${smirkRightX - 18} ${smirkCornerY + 12}
    Q 250 ${grinLowerCtrlY} ${smirkLeftX + 18} ${smirkCornerY + 12} Z`;

  return (
    <svg
      viewBox="0 0 500 540"
      className="grinch-cartoon-svg"
      role="img"
      aria-label="El Grinch"
    >
      <defs>
        {/* Classic 1966 TV cel twilight purple backdrop */}
        <radialGradient id="celBg" cx="50%" cy="44%" r="64%">
          <stop offset="0%" stopColor={g > 0.3 ? '#623892' : '#4d2d73'} />
          <stop offset="68%" stopColor="#2e1849" />
          <stop offset="100%" stopColor="#190c2a" />
        </radialGradient>

        {/* Subtle eerie lime glow that intensifies during the evil grin */}
        <radialGradient id="evilAura" cx="50%" cy="46%" r="48%">
          <stop offset="0%" stopColor="#9cff2e" stopOpacity={0.12 + g * 0.16} />
          <stop offset="100%" stopColor="#9cff2e" stopOpacity="0" />
        </radialGradient>

        {/* Classic Chuck Jones acid-lime Grinch fur */}
        <linearGradient id="grinchFur" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#94e420" />
          <stop offset="56%" stopColor="#7ecb14" />
          <stop offset="100%" stopColor="#65ad0c" />
        </linearGradient>

        <linearGradient id="grinchShadow" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#69b00f" />
          <stop offset="100%" stopColor="#4f8809" />
        </linearGradient>

        {/* Iconic olive-mustard shaggy chest ruff */}
        <linearGradient id="neckRuff" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#948715" />
          <stop offset="100%" stopColor="#685d0b" />
        </linearGradient>

        {/* Bright yellow cartoon sclera */}
        <radialGradient id="yellowEye" cx="50%" cy="48%" r="56%">
          <stop offset="0%" stopColor="#fff45e" />
          <stop offset="76%" stopColor="#ffd90f" />
          <stop offset="100%" stopColor="#e5a800" />
        </radialGradient>

        <clipPath id="leftEyeClip">
          <path d="M 162 214 C 178 197, 214 202, 232 225 C 214 242, 178 240, 162 214 Z" />
        </clipPath>
        <clipPath id="rightEyeClip">
          <path d="M 338 214 C 322 197, 286 202, 268 225 C 286 242, 322 240, 338 214 Z" />
        </clipPath>
        <clipPath id="talkMouthClip">
          <path d={talkMouthPath} />
        </clipPath>
        <clipPath id="grinTeethClip">
          <path d={grinTeethPath} />
        </clipPath>
      </defs>

      {/* Vintage animation cel backdrop */}
      <rect width="500" height="540" fill="url(#celBg)" />
      <circle cx="250" cy="252" r="225" fill="url(#evilAura)" />

      {/* Subtle backdrop snowflakes */}
      <g fill="#fff8e8" opacity="0.22">
        <circle cx="58" cy="74" r="2.6" />
        <circle cx="436" cy="108" r="3" />
        <circle cx="84" cy="396" r="2.2" />
        <circle cx="426" cy="342" r="2.6" />
        <circle cx="42" cy="232" r="1.8" />
        <circle cx="458" cy="218" r="2" />
      </g>

      {/* Skinny green torso + iconic shaggy olive neck ruff */}
      <g className="grinch-body-breath">
        <path
          d="M 196 540 C 198 475, 208 422, 218 395 L 282 395 C 292 422, 302 475, 304 540 Z"
          fill="url(#grinchFur)"
          stroke="#11130b"
          strokeWidth="4.2"
          strokeLinejoin="round"
        />
        <path
          d="M 218 394 Q 250 422 282 394 L 286 420 Q 250 436 214 420 Z"
          fill="url(#grinchShadow)"
        />
        <path
          d="M 216 402
             C 200 418, 178 446, 166 474
             L 196 462
             L 184 504
             L 220 478
             L 222 522
             L 254 484
             L 276 520
             L 288 478
             L 322 504
             L 312 462
             L 340 472
             C 326 442, 306 416, 286 400
             Q 250 424 216 402 Z"
          fill="url(#neckRuff)"
          stroke="#11130b"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M 210 432 L 195 460" stroke="#11130b" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M 244 438 L 234 482" stroke="#11130b" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M 278 434 L 288 476" stroke="#11130b" strokeWidth="2.4" strokeLinecap="round" />
      </g>

      {/* Main animated Grinch Head */}
      <g
        className="grinch-head-group"
        transform={`translate(0, ${headY.toFixed(2)}) rotate(${headRot.toFixed(2)} 250 380)`}
      >
        {/* Classic pear-shaped Chuck Jones head with twin top tufts & shaggy cheek edges */}
        <path
          d={`M 250 112
              C 242 74, 212 48, 146 34
              C 178 62, 206 78, 218 118
              C 192 130, 176 160, 174 196
              C 146 196, 114 212, 108 242
              C 96 266, 106 286, 116 300
              L 106 312
              C 118 326, 134 338, 148 350
              C 176 376, 208 394, 250 ${404 + jawDrop * 0.45}
              C 292 394, 324 376, 352 350
              C 366 338, 382 326, 394 312
              L 384 300
              C 394 286, 404 266, 392 242
              C 386 212, 354 196, 326 196
              C 324 160, 308 130, 282 118
              C 296 76, 326 54, 362 26
              C 302 42, 266 66, 250 112 Z`}
          fill="url(#grinchFur)"
          stroke="#11130b"
          strokeWidth="4.4"
          strokeLinejoin="round"
        />

        {/* Classic Chuck Jones sketchy forehead, cheek & chin linework */}
        <g fill="none" stroke="#11130b" strokeLinecap="round">
          <path d="M 206 136 Q 228 128 242 134" strokeWidth="2.2" />
          <path d="M 258 134 Q 272 128 294 136" strokeWidth="2.2" />
          <path d="M 218 149 Q 250 141 282 149" strokeWidth="2" opacity="0.85" />

          {/* Cheek contour lines that lift when grinning */}
          <g transform={`translate(0, ${(-cheekLift * 0.45).toFixed(1)})`}>
            <path d="M 122 232 C 118 258, 128 286, 148 308" strokeWidth="2.4" />
            <path d="M 134 238 C 132 256, 140 276, 154 292" strokeWidth="1.9" opacity="0.8" />
            <path d="M 378 232 C 382 258, 372 286, 352 308" strokeWidth="2.4" />
            <path d="M 366 238 C 368 256, 360 276, 346 292" strokeWidth="1.9" opacity="0.8" />
          </g>

          {/* Lower chin fold */}
          <path
            d={`M 216 ${382 + jawDrop * 0.4} Q 250 ${394 + jawDrop * 0.44} 284 ${382 + jawDrop * 0.4}`}
            strokeWidth="2.4"
            opacity="0.85"
          />
        </g>

        {/* LEFT EYE */}
        <g>
          <path
            d="M 162 214 C 178 197, 214 202, 232 225 C 214 242, 178 240, 162 214 Z"
            fill="url(#yellowEye)"
          />
          <g clipPath="url(#leftEyeClip)">
            <g transform={`translate(${eyeOffset.x}, ${eyeOffset.y})`}>
              <ellipse cx="203" cy="222" rx="10.5" ry="11.5" fill="#d91c1c" stroke="#5e0808" strokeWidth="1.8" />
              <ellipse cx="203" cy="222" rx="4.2" ry="6.2" fill="#120606" />
              <circle cx="206.5" cy="217.5" r="2.3" fill="#fffce0" />
            </g>
            <path
              d={`M 150 184 L 244 184 L 244 ${200 + squintY} Q 198 ${208 + squintY} 150 ${196 + squintY} Z`}
              fill="#7ecb14"
              stroke="#11130b"
              strokeWidth="3.2"
            />
            {g > 0.08 && (
              <path
                d={`M 152 ${248 - g * 12} Q 198 ${236 - g * 14} 244 ${248 - g * 10} L 244 260 L 152 260 Z`}
                fill="#7ecb14"
                stroke="#11130b"
                strokeWidth="2.6"
              />
            )}
          </g>
          <path
            d="M 162 214 C 178 197, 214 202, 232 225 C 214 242, 178 240, 162 214 Z"
            fill="none"
            stroke="#11130b"
            strokeWidth="3.6"
            strokeLinejoin="round"
          />
          <path d="M 162 214 L 147 204" stroke="#11130b" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M 166 239 Q 196 248 224 240" fill="none" stroke="#11130b" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M 176 246 Q 198 252 218 247" fill="none" stroke="#11130b" strokeWidth="1.4" opacity="0.7" strokeLinecap="round" />
        </g>

        {/* RIGHT EYE */}
        <g>
          <path
            d="M 338 214 C 322 197, 286 202, 268 225 C 286 242, 322 240, 338 214 Z"
            fill="url(#yellowEye)"
          />
          <g clipPath="url(#rightEyeClip)">
            <g transform={`translate(${eyeOffset.x}, ${eyeOffset.y})`}>
              <ellipse cx="297" cy="222" rx="10.5" ry="11.5" fill="#d91c1c" stroke="#5e0808" strokeWidth="1.8" />
              <ellipse cx="297" cy="222" rx="4.2" ry="6.2" fill="#120606" />
              <circle cx="300.5" cy="217.5" r="2.3" fill="#fffce0" />
            </g>
            <path
              d={`M 256 184 L 350 184 L 350 ${196 + squintY} Q 302 ${208 + squintY} 256 ${200 + squintY} Z`}
              fill="#7ecb14"
              stroke="#11130b"
              strokeWidth="3.2"
            />
            {g > 0.08 && (
              <path
                d={`M 256 ${248 - g * 10} Q 302 ${236 - g * 14} 348 ${248 - g * 12} L 348 260 L 256 260 Z`}
                fill="#7ecb14"
                stroke="#11130b"
                strokeWidth="2.6"
              />
            )}
          </g>
          <path
            d="M 338 214 C 322 197, 286 202, 268 225 C 286 242, 322 240, 338 214 Z"
            fill="none"
            stroke="#11130b"
            strokeWidth="3.6"
            strokeLinejoin="round"
          />
          <path d="M 338 214 L 353 204" stroke="#11130b" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M 334 239 Q 304 248 276 240" fill="none" stroke="#11130b" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M 324 246 Q 302 252 282 247" fill="none" stroke="#11130b" strokeWidth="1.4" opacity="0.7" strokeLinecap="round" />
        </g>

        {/* ICONIC SWEEPING WICKED BLACK EYEBROWS */}
        <g className="grinch-brow" transform={leftBrowTransform}>
          <path d="M 239 216 C 222 192, 186 170, 142 152 C 166 174, 198 190, 232 222 Z" fill="#11130b" />
          <path d="M 152 162 L 136 144" stroke="#11130b" strokeWidth="3.2" strokeLinecap="round" />
        </g>
        <g className="grinch-brow" transform={rightBrowTransform}>
          <path d="M 261 216 C 278 192, 314 170, 358 152 C 334 174, 302 190, 268 222 Z" fill="#11130b" />
          <path d="M 348 162 L 364 144" stroke="#11130b" strokeWidth="3.2" strokeLinecap="round" />
        </g>

        {/* Nose bridge scrunch wrinkles */}
        <path d="M 244 218 L 244 234" stroke="#11130b" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M 256 218 L 256 234" stroke="#11130b" strokeWidth="2.2" strokeLinecap="round" />

        {/* Classic scrunched button nose */}
        <path
          d="M 236 250 C 238 238, 262 238, 264 250 C 262 259, 255 262, 250 262 C 245 262, 238 259, 236 250 Z"
          fill="#6ab410"
          stroke="#11130b"
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        <path d="M 243 252 Q 246 255 248 252" fill="none" stroke="#11130b" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M 252 252 Q 254 255 257 252" fill="none" stroke="#11130b" strokeWidth="2.2" strokeLinecap="round" />

        {/* Classic long philtrum line terminating EXACTLY on the upper lip */}
        <path
          d={`M 250 262 C 248 286, 249 306, 250 ${philtrumEndY.toFixed(1)}`}
          fill="none"
          stroke="#11130b"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Subtle muzzle whisker dots */}
        <g fill="#11130b" opacity="0.7">
          <circle cx="196" cy="296" r="2.2" />
          <circle cx="212" cy="312" r="2" />
          <circle cx="304" cy="296" r="2.2" />
          <circle cx="288" cy="312" r="2" />
        </g>

        {/* === ANIMATED CARTOON MOUTH === */}
        {mouthOpen > 0.04 ? (
          /* REAL-TIME AUDIO LIP-SYNC TALKING MOUTH */
          <g>
            {/* Cheek smile corner dimples */}
            <path
              d={`M ${talkLeftX - 10} ${talkCornerY - 6} Q ${talkLeftX - 4} ${talkCornerY + 2} ${talkLeftX + 2} ${talkCornerY + 2}`}
              fill="none"
              stroke="#11130b"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d={`M ${talkRightX + 10} ${talkCornerY - 6} Q ${talkRightX + 4} ${talkCornerY + 2} ${talkRightX - 2} ${talkCornerY + 2}`}
              fill="none"
              stroke="#11130b"
              strokeWidth="3.2"
              strokeLinecap="round"
            />

            {/* Mouth interior */}
            <path d={talkMouthPath} fill="#440a12" />

            {/* Teeth + Tongue cleanly clipped inside the exact mouth path */}
            <g clipPath="url(#talkMouthClip)">
              {/* Crooked cartoon upper teeth */}
              <path
                d={`M ${talkLeftX + 6} ${talkCornerY - 4}
                    Q 250 ${talkUpperCtrlY - 6} ${talkRightX - 6} ${talkCornerY - 4}
                    L ${talkRightX - 10} ${talkUpperMidY + 13}
                    Q 250 ${talkUpperMidY + 18} ${talkLeftX + 10} ${talkUpperMidY + 13} Z`}
                fill="#f5f0cc"
                stroke="#11130b"
                strokeWidth="2.4"
              />
              {/* Subtle comic tooth dividers */}
              <path
                d={`M 222 ${talkUpperMidY - 8} L 222 ${talkUpperMidY + 15}
                    M 250 ${talkUpperMidY - 10} L 250 ${talkUpperMidY + 17}
                    M 278 ${talkUpperMidY - 8} L 278 ${talkUpperMidY + 15}`}
                stroke="#11130b"
                strokeWidth="1.9"
                opacity="0.72"
              />
              {/* Animated red tongue */}
              <ellipse
                cx="250"
                cy={talkLowerMidY - 2}
                rx={34 + mouthOpen * 16}
                ry={13 + mouthOpen * 10}
                fill="#c73545"
                stroke="#6b101b"
                strokeWidth="2.2"
              />
            </g>

            {/* Crisp outer ink lip stroke */}
            <path
              d={talkMouthPath}
              fill="none"
              stroke="#11130b"
              strokeWidth="4.2"
              strokeLinejoin="round"
            />
          </g>
        ) : isDefeated ? (
          /* DEFEATED / RESIGNED GRUMPY FROWN */
          <g fill="none" stroke="#11130b" strokeLinecap="round">
            <path d="M 188 346 Q 250 318 312 346" strokeWidth="4.5" />
            <path d="M 180 352 Q 186 344 194 344" strokeWidth="3.2" />
            <path d="M 320 352 Q 314 344 306 344" strokeWidth="3.2" />
          </g>
        ) : (
          /* CLOSED SMIRK -> SLOWLY STRETCHING INTO THE LEGENDARY 1966 EVIL GRIN! */
          <g>
            {/* Wicked sealed grinning teeth flash along the curve at grin peak */}
            {toothReveal > 0.02 && (
              <g opacity={toothReveal}>
                <path d={grinTeethPath} fill="#f5f0cc" />
                <g clipPath="url(#grinTeethClip)">
                  <path
                    d={`M 204 ${smirkMidY - 16} L 200 ${grinLowerMidY + 8}
                        M 228 ${smirkMidY - 8} L 228 ${grinLowerMidY + 8}
                        M 250 ${smirkMidY - 6} L 250 ${grinLowerMidY + 10}
                        M 272 ${smirkMidY - 8} L 272 ${grinLowerMidY + 8}
                        M 296 ${smirkMidY - 16} L 300 ${grinLowerMidY + 8}`}
                    stroke="#11130b"
                    strokeWidth="2.2"
                  />
                </g>
                <path
                  d={grinTeethPath}
                  fill="none"
                  stroke="#11130b"
                  strokeWidth="3.6"
                  strokeLinejoin="round"
                />
              </g>
            )}

            {/* Main iconic Grinch grin line sweeping smoothly all the way up into his cheeks */}
            <path
              d={`M ${smirkLeftX} ${smirkCornerY} Q 250 ${smirkCtrlY} ${smirkRightX} ${smirkCornerY}`}
              fill="none"
              stroke="#11130b"
              strokeWidth="4.8"
              strokeLinecap="round"
            />

            {/* Cheek smile dimples curving upward */}
            <path
              d={`M ${smirkLeftX - 10} ${smirkCornerY + 7} Q ${smirkLeftX - 2} ${smirkCornerY - 6} ${smirkLeftX + 10} ${smirkCornerY - 4}`}
              fill="none"
              stroke="#11130b"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
            <path
              d={`M ${smirkRightX + 10} ${smirkCornerY + 7} Q ${smirkRightX + 2} ${smirkCornerY - 6} ${smirkRightX - 10} ${smirkCornerY - 4}`}
              fill="none"
              stroke="#11130b"
              strokeWidth="3.4"
              strokeLinecap="round"
            />

            {/* Extra sinister cheek fold lines during the creeping evil grin */}
            {g > 0.18 && (
              <g fill="none" stroke="#11130b" strokeWidth="2.4" strokeLinecap="round" opacity={g}>
                <path d={`M ${smirkLeftX - 14} ${smirkCornerY - 8} Q ${smirkLeftX - 5} ${smirkCornerY - 19} ${smirkLeftX + 7} ${smirkCornerY - 16}`} />
                <path d={`M ${smirkRightX + 14} ${smirkCornerY - 8} Q ${smirkRightX + 5} ${smirkCornerY - 19} ${smirkRightX - 7} ${smirkCornerY - 16}`} />
              </g>
            )}

            {/* Lower lip chin line */}
            <path
              d={`M 232 ${Math.max(smirkMidY, grinLowerMidY) + 12} Q 250 ${Math.max(smirkMidY, grinLowerMidY) + 18} 268 ${Math.max(smirkMidY, grinLowerMidY) + 12}`}
              fill="none"
              stroke="#11130b"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </g>
        )}
      </g>
    </svg>
  );
}
