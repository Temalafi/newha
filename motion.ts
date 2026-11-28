import { DeviceMotion } from "expo-sensors";

/** A raw sample stamped with wall-clock time; converted to video time after recording. */
export interface RawMotion {
  wall: number;
  alpha: number;
  beta: number;
  gamma: number;
}

const RAD = 180 / Math.PI;

function pstdev(v: number[]): number {
  if (v.length < 2) return 0;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
}

/**
 * Same arithmetic as the server's check_motion (pipeline/injection.py), for the demo view only:
 * rate = samples / duration >= 10, and max(std alpha, std gamma) during the "turn" steps >= 2 degrees.
 */
export function previewMotionCheck(
  samples: { t: number; alpha: number; gamma: number }[],
  steps: string[],
  stamps: number[],
  durationMs: number,
): { rateHz: number; stdDeg: number; ok: boolean } {
  const windows: [number, number][] = [];
  steps.forEach((s, i) => {
    if (s.includes("turn") && i < stamps.length) {
      windows.push([stamps[i], i + 1 < stamps.length ? stamps[i + 1] : stamps[i] + 1500]);
    }
  });
  let picked = samples.filter((s) => windows.some(([a, b]) => s.t >= a && s.t <= b));
  if (!picked.length) picked = samples;
  const stdDeg = Math.max(pstdev(picked.map((s) => s.alpha)), pstdev(picked.map((s) => s.gamma)));
  const rateHz = durationMs > 0 ? samples.length / (durationMs / 1000) : 0;
  return { rateHz, stdDeg, ok: rateHz >= 10 && stdDeg >= 2 };
}

/**
 * Records phone rotation at 20 Hz, in DEGREES (expo-sensors reports radians).
 * Call start() right before recordAsync() and stop() when recording ends.
 * A stop() during start()'s availability check cancels it: no listener is left behind.
 */
export class MotionRecorder {
  private samples: RawMotion[] = [];
  private sub: { remove: () => void } | null = null;
  private gen = 0;

  async start(): Promise<boolean> {
    this.stop();
    const my = this.gen;
    this.samples = [];
    const available = await DeviceMotion.isAvailableAsync().catch(() => false);
    if (!available || my !== this.gen) return false;
    DeviceMotion.setUpdateInterval(50);
    this.sub = DeviceMotion.addListener(({ rotation }) => {
      if (!rotation) return;
      this.samples.push({
        wall: Date.now(),
        alpha: rotation.alpha * RAD,
        beta: rotation.beta * RAD,
        gamma: rotation.gamma * RAD,
      });
    });
    return true;
  }

  stop(): RawMotion[] {
    this.gen += 1;
    this.sub?.remove();
    this.sub = null;
    return this.samples;
  }
}
