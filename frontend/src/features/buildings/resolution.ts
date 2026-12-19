import type { Settings } from '@/types/model'

type Quality = Settings['quality']
export const presets = {
  Performance: { scale: 0.65, samples: 1, cache: 48, sse: 16 },
  Low: { scale: 0.85, samples: 1, cache: 64, sse: 12 },
  Medium: { scale: 1, samples: 2, cache: 96, sse: 8 },
  Automatic: { scale: 1, samples: 2, cache: 96, sse: 8 },
  High: { scale: 1, samples: 4, cache: 128, sse: 6 },
  Native: { scale: 1, samples: 2, cache: 128, sse: 6 },
} satisfies Record<Quality, object>

// Scale relative to physical pixels. Keep very large displays within a 4K pixel budget.
export function renderScale(request: number, width: number, height: number, dpr: number) {
  return Math.min(request, Math.sqrt(3840 * 2160 / Math.max(1, width * height)) / dpr,
    8192 / (Math.max(1, width, height) * dpr))
}

const steps = [
  { detail: 1, scale: 1 },
  { detail: 0.65, scale: 1 },
  { detail: 0.65, scale: 0.92 },
  { detail: 0.65, scale: 0.85 },
]

export class AdaptiveQuality {
  private step = 0
  private changed = -Infinity
  private elapsed = 0
  private count = 0
  private fast = 0

  sample(now: number, interval: number) {
    // Ignore idle gaps in Cesium's on-demand render loop.
    if(interval <= 0 || interval >= 500)return
    // Use a bounded average. One fast frame must not mask a run of slow frames.
    this.elapsed += Math.min(100,interval)
    if (++this.count < 10) return
    const mean = this.elapsed / this.count
    this.count = this.elapsed = 0
    this.fast = mean < 24 ? this.fast + 10 : 0
    if (mean > 33 && this.step < steps.length - 1 && now - this.changed >= 3000) {
      this.step++
    } else if (this.fast >= 90 && this.step > 0 && now - this.changed >= 8000) {
      this.step--
    } else return
    this.changed = now
    this.fast = 0
    return steps[this.step]
  }
}
