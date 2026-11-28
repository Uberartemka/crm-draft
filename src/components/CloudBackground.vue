<template>
  <div class="sky" aria-hidden="true">
    <div class="sun"></div>
    <div class="cloud c1"></div>
    <div class="cloud c2"></div>
    <div class="cloud c3"></div>
    <div class="cloud c4"></div>
    <div class="cloud c5"></div>
    <div class="cloud c6"></div>
    <svg class="facets" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="prism" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffd0c4" stop-opacity="0.45" />
          <stop offset="0.55" stop-color="#d7ecff" stop-opacity="0.16" />
          <stop offset="1" stop-color="#ffe6c4" stop-opacity="0.35" />
        </linearGradient>
      </defs>
      <polygon points="1240,28 1410,96 1336,196" fill="url(#prism)" />
      <polygon points="70,700 190,756 46,820" fill="url(#prism)" opacity="0.65" />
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
    radial-gradient(880px 520px at 8% -12%, var(--sun), transparent 70%),
    linear-gradient(180deg, var(--bg-1) 0%, var(--bg-2) 32%, var(--bg-3) 66%, var(--bg-4) 100%);
  transition: background 1000ms ease;
}

.sun {
  position: absolute;
  width: 46vw;
  height: 46vw;
  left: -12vw;
  top: -18vw;
  background: radial-gradient(circle, var(--sun) 0%, transparent 68%);
}

.cloud {
  position: absolute;
  width: var(--w);
  height: 54px;
  border-radius: 40px;
  background: var(--cloud);
  box-shadow:
    46px 12px 0 -8px var(--cloud),
    92px 2px 0 -6px var(--cloud),
    -36px 10px 0 -10px var(--cloud);
  filter: blur(var(--b, 8px));
  animation: drift var(--d, 120s) ease-in-out infinite;
  animation-delay: var(--delay, 0s);
}

.c1 { --w: 240px; --d: 140s; --b: 16px; left: -2%; top: 12%; }
.c2 { --w: 180px; --d: 110s; --delay: -30s; left: 64%; top: 8%; }
.c3 { --w: 150px; --d: 96s; --delay: -12s; --b: 14px; left: 36%; top: 18%; }
.c4 { --w: 420px; --d: 170s; --b: 22px; left: -8%; bottom: 4%; }
.c5 { --w: 360px; --d: 150s; --delay: -40s; left: 30%; bottom: 2%; }
.c6 { --w: 300px; --d: 160s; --delay: -20s; right: -4%; bottom: 8%; }

.facets {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

@keyframes drift {
  0% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(26px, -8px, 0); }
  100% { transform: translate3d(0, 0, 0); }
}

@media (prefers-reduced-motion: reduce) {
  .sky { transition: none; }
  .cloud { animation: none; }
}
</style>
