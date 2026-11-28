<template>
  <div class="sky" aria-hidden="true">
    <div class="sun"></div>
    <div class="cloud mist c1"></div>
    <div class="cloud c2"></div>
    <div class="cloud c3"></div>
    <div class="cloud mist c4"></div>
    <div class="cloud c5"></div>
    <div class="cloud c6"></div>
    <div class="cloud c7"></div>
    <svg class="facets" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="prism" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffd0c4" stop-opacity="0.45" />
          <stop offset="0.5" stop-color="#d7ecff" stop-opacity="0.18" />
          <stop offset="1" stop-color="#ffe6c4" stop-opacity="0.4" />
        </linearGradient>
      </defs>
      <polygon points="1240,28 1410,96 1336,196" fill="url(#prism)" />
      <polygon points="70,690 196,748 48,812" fill="url(#prism)" opacity="0.7" />
    </svg>
  </div>
</template>

<style scoped>
.sky {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(900px 520px at 8% -10%, rgba(255, 226, 206, 0.95), transparent 70%),
    linear-gradient(180deg, #d3e9f8 0%, #e7f3fb 30%, #fbf6ef 64%, #f7e2d3 100%);
}

.sun {
  position: absolute;
  width: 46vw;
  height: 46vw;
  left: -12vw;
  top: -18vw;
  background: radial-gradient(circle, rgba(255, 214, 188, 0.95) 0%, rgba(255, 232, 214, 0.35) 42%, transparent 70%);
}

.cloud {
  position: absolute;
  width: var(--w);
  height: 58px;
  border-radius: 40px;
  background: rgba(255, 255, 255, var(--o, 0.78));
  box-shadow:
    48px 14px 0 -8px rgba(255, 255, 255, 0.76),
    96px 4px 0 -6px rgba(255, 255, 255, 0.68),
    -38px 12px 0 -10px rgba(255, 255, 255, 0.72);
  filter: blur(var(--b, 8px));
  animation: drift var(--d, 120s) ease-in-out infinite;
  animation-delay: var(--delay, 0s);
}

.mist {
  --b: 22px;
  background: rgba(255, 250, 246, var(--o, 0.55));
}

.c1 { --w: 240px; --d: 140s; --o: 0.62; --b: 18px; left: -2%; top: 12%; }
.c2 { --w: 180px; --d: 110s; --delay: -30s; --o: 0.8; left: 62%; top: 8%; }
.c3 { --w: 150px; --d: 96s; --delay: -12s; --o: 0.55; left: 38%; top: 18%; }
.c4 { --w: 420px; --d: 170s; --o: 0.7; --b: 26px; left: -8%; bottom: 4%; }
.c5 { --w: 380px; --d: 150s; --delay: -40s; --o: 0.82; left: 28%; bottom: 1%; }
.c6 { --w: 340px; --d: 160s; --delay: -20s; --o: 0.75; right: -6%; bottom: 6%; }
.c7 { --w: 160px; --d: 124s; --delay: -50s; --o: 0.5; left: 8%; top: 42%; }

.facets {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0.85;
}

@keyframes drift {
  0% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(28px, -10px, 0); }
  100% { transform: translate3d(0, 0, 0); }
}

@media (prefers-reduced-motion: reduce) {
  .cloud {
    animation: none;
  }
}
</style>
