export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x))
export const lerp = (from: number, to: number, t: number) => from + (to - from) * t
/** 0 before `from`, 1 after `to`, and a smooth step between them. */
export const ease = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from))
  return t * t * (3 - 2 * t)
}
/** Starts fast and settles. */
export const settle = (from: number, to: number, x: number) => 1 - (1 - clamp((x - from) / (to - from))) ** 3

/** A smooth path through a list of stops. `p` is 0 at the first one, 1 at the second, and so on. */
export function along(stops: number[][], p: number) {
  const last = stops.length - 1
  const i = clamp(Math.floor(p), 0, last - 1)
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((k) => stops[clamp(k, 0, last)])
  const t = ease(0, 1, p - i)
  const t2 = t * t
  const t3 = t2 * t
  return b.map((_, k) =>
    (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * (c[k] - a[k]) * 0.22 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * (d[k] - b[k]) * 0.22)
}

/** Lets the page draw a frame before the next piece of work. A page in the background draws none, so it doesn't wait long. */
export const pause = () => new Promise<void>((next) => {
  const limit = setTimeout(next, 60)
  requestAnimationFrame(() => { clearTimeout(limit); setTimeout(next) })
})

export const prefersCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
