import Lenis from 'lenis'
import { everyFrame } from './loop'
import { prefersCalm } from './motion'

let lenis: Lenis | null = null

/** Turns the steps of a mouse wheel into one long glide. Touch and the keyboard keep the browser's own scrolling. */
export function startSmoothScroll() {
  if (prefersCalm()) return () => {}
  const scroll = lenis = new Lenis({ lerp: 0.11, anchors: true })
  // Before everything else in the frame, so the 3D scene and the page always agree on where they are.
  const stop = everyFrame((now) => scroll.raf(now), 0)
  return () => {
    stop()
    scroll.destroy()
    if (lenis === scroll) lenis = null
  }
}

export function scrollToY(top: number) {
  if (lenis) lenis.scrollTo(top, { duration: 1.6 })
  else window.scrollTo({ top })
}
