let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, durationSec, type = 'sine', gainVal = 0.08, delaySec = 0) {
  const ctx = getCtx();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + delaySec;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(gainVal, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec);
}

function isGlobalSoundMuted() {
  if (typeof document !== 'undefined' && document.documentElement.dataset.muted === 'true') {
    return true;
  }
  return false;
}

export function playSound(event, enabled) {
  const active = enabled !== undefined ? enabled : !isGlobalSoundMuted();
  if (!active) return;

  try {
    switch (event) {
      case 'click':
        playTone(720, 0.04, 'triangle', 0.04, 0);
        break;
      case 'matchFound':
        playTone(392, 0.09, 'sawtooth', 0.07, 0);
        playTone(587.33, 0.14, 'triangle', 0.09, 0.08);
        playTone(783.99, 0.22, 'triangle', 0.1, 0.18);
        break;
      case 'countdown':
        playTone(520, 0.09, 'square', 0.055, 0);
        break;
      case 'matchStart':
        playTone(440, 0.12, 'triangle', 0.085, 0);
        playTone(659.25, 0.12, 'triangle', 0.095, 0.1);
        playTone(880, 0.22, 'sawtooth', 0.08, 0.2);
        break;
      case 'solve':
        playTone(523.25, 0.1, 'sine', 0.09, 0);
        playTone(659.25, 0.1, 'sine', 0.09, 0.08);
        playTone(1046.5, 0.22, 'triangle', 0.11, 0.16);
        break;
      case 'rankUp':
        playTone(523.25, 0.1, 'triangle', 0.09, 0);
        playTone(659.25, 0.1, 'triangle', 0.09, 0.09);
        playTone(783.99, 0.1, 'triangle', 0.1, 0.18);
        playTone(1046.5, 0.14, 'triangle', 0.11, 0.27);
        playTone(1318.5, 0.38, 'triangle', 0.12, 0.38);
        break;
      case 'rankDown':
        playTone(392, 0.14, 'sawtooth', 0.055, 0);
        playTone(311.13, 0.24, 'sawtooth', 0.055, 0.14);
        break;
      case 'tick30':
        playTone(880, 0.08, 'square', 0.05, 0);
        break;
      case 'victory':
        playTone(523.25, 0.12, 'triangle', 0.09, 0);
        playTone(659.25, 0.12, 'triangle', 0.09, 0.1);
        playTone(783.99, 0.12, 'triangle', 0.09, 0.2);
        playTone(1046.5, 0.35, 'triangle', 0.11, 0.32);
        break;
      case 'defeat':
        playTone(330, 0.18, 'sawtooth', 0.06, 0);
        playTone(246.94, 0.28, 'sawtooth', 0.06, 0.18);
        break;
      default:
        break;
    }
  } catch {
    // Ignore audio errors when blocked by autoplay policy
  }
}
