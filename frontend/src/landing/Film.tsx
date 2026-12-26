import { useEffect, useRef } from 'react'
import { everyFrame } from './loop'
import { clamp, ease, prefersCalm } from './motion'
import type { Room } from './room'
import { scrollToY } from './scroll'

const STEPS = [
  { name: 'Plan', title: 'Plan the work.', text: 'Every project keeps its tasks, priorities and due dates in one place. Finish a task, and the whole team sees it.' },
  { name: 'Team', title: 'Choose who can do what.', text: 'Invite people with a link. Owners, admins and members each get their own level of access.' },
  { name: 'Costs', title: 'Catch costs early.', text: 'Set a monthly budget. CloudPilot compares each day with a normal one and tells you when something jumps.' },
  { name: 'Activity', title: 'Know who changed what.', text: 'New projects, invites, people leaving and plan changes are written down, with a name and a time.' },
]
const LAST = STEPS.length + 1
/** The film ends this many screens before its section does, so the next section slides in right away. */
const TAIL = 1.38

/** The opening: a laptop in a dark room. Scrolling moves the camera, and the last stop flies into the screen. */
export default function Film({ onStart }: { onStart: () => void }) {
  const film = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const marks = useRef<HTMLDivElement>(null)
  const light = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const [section, screen] = [film.current!, stage.current!]
    const lines = [...words.current!.children].map((node) => ({ node: node as HTMLElement, buttons: node.querySelector<HTMLElement>('.actions') }))
    const steps = [...marks.current!.children] as HTMLElement[]
    const calm = prefersCalm()
    const pointer = { x: 0, y: 0, slowX: 0, slowY: 0 }
    let room: Room | null = null
    const leaving = new AbortController()
    let seen = true
    let length = 1
    let before = performance.now()
    let p = 0
    let written = -1

    const measure = () => { length = section.offsetHeight - window.innerHeight * TAIL }
    measure()
    const size = new ResizeObserver(measure)
    size.observe(section)

    /** Which stop the page is at. Each one holds for a moment before the camera moves on. */
    function stop() {
      const at = clamp(window.scrollY / length) * LAST
      const i = Math.min(LAST - 1, Math.floor(at))
      return i + (i === LAST - 1 ? ease(0.14, 1, at - i) : ease(0.2, 0.8, at - i))
    }

    function write() {
      if (p === written) return
      written = p
      for (const [i, { node, buttons }] of lines.entries()) {
        const shown = i === 0 ? 1 - ease(0.12, 0.36, p) : 1 - ease(0.2, 0.4, Math.abs(p - i))
        node.style.opacity = String(shown)
        // The words stay readable for screen readers. Only the buttons go away.
        if (buttons) buttons.style.visibility = shown < 0.01 ? 'hidden' : 'visible'
        if (!calm) node.style.transform = `translate3d(0, ${(i - p) * 46 * (1 - shown)}px, 0)`
      }
      for (const [i, step] of steps.entries()) {
        step.style.setProperty('--done', clamp(p - i - 0.5).toFixed(3))
        step.toggleAttribute('data-now', Math.round(p) === i + 1)
      }
      const listed = ease(0.45, 0.8, p) * (1 - ease(4.3, 4.6, p))
      marks.current!.style.opacity = String(listed)
      marks.current!.style.visibility = listed < 0.01 ? 'hidden' : 'visible'
      const bright = ease(4.72, 4.98, p)
      light.current!.style.opacity = String(bright)
      light.current!.style.visibility = bright === 0 ? 'hidden' : 'visible'
    }

    const stopLoop = everyFrame((now) => {
      const dt = Math.min(0.1, (now - before) / 1000)
      before = now
      if (!seen) return
      const to = stop()
      p = calm || Math.abs(to - p) < 0.0004 ? to : p + (to - p) * (1 - Math.exp(-dt * 9))
      const follow = 1 - Math.exp(-dt * 3.4)
      pointer.slowX += (pointer.x - pointer.slowX) * follow
      pointer.slowY += (pointer.y - pointer.slowY) * follow
      write()
      if (p < LAST - 0.005) room?.draw(p, dt, now / 1000, pointer.slowX, pointer.slowY)
    })

    const point = (event: PointerEvent) => {
      pointer.x = event.clientX / window.innerWidth - 0.5
      pointer.y = event.clientY / window.innerHeight - 0.5
    }
    if (!calm) window.addEventListener('pointermove', point, { passive: true })
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting })
    watch.observe(section)

    // Without WebGL a still picture takes the place of the scene.
    import('./room')
      .then(({ buildRoom }) => buildRoom(screen, calm, leaving.signal))
      .then((built) => {
        if (leaving.signal.aborted) return built.dispose()
        room = built
        screen.dataset.live = ''
      })
      .catch((error) => {
        if (leaving.signal.aborted) return
        screen.dataset.still = ''
        console.info('Showing a still picture instead of the 3D scene.', error)
      })

    return () => {
      leaving.abort()
      stopLoop()
      size.disconnect()
      window.removeEventListener('pointermove', point)
      watch.disconnect()
      room?.dispose()
    }
  }, [])

  const go = (step: number) => scrollToY(((film.current!.offsetHeight - window.innerHeight * TAIL) * step) / LAST)

  return (
    <section className="film" ref={film} aria-label="What CloudPilot does">
      <div className="stage" ref={stage} />
      <div className="words" ref={words}>
        <div className="opening">
          <h1>Ship software, not spreadsheets.</h1>
          <div>
            <p>One workspace for your projects, your people and your cloud costs.</p>
            <p className="actions"><button type="button" className="go" onClick={onStart}>Start free</button><button type="button" className="glass" onClick={() => go(1)}>See it work</button></p>
          </div>
        </div>
        {STEPS.map(({ name, title, text }) => <div key={name}><h2>{title}</h2><p>{text}</p></div>)}
      </div>
      <div className="marks" ref={marks}>{STEPS.map(({ name }, i) => <button type="button" key={name} onClick={() => go(i + 1)}>{name}</button>)}</div>
      <div className="light" ref={light} aria-hidden="true" />
    </section>
  )
}
