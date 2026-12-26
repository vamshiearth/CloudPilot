import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Cpu, Database, Globe, History, Send, Zap } from 'lucide-react'
import type { DemoServer, PartId } from '../demo/server'
import { prefersCalm } from './motion'

type Part = { id: PartId; name: string; icon: typeof Globe; x: number; y: number; off: string }

const PARTS: Part[] = [
  { id: 'web', name: 'Website', icon: Globe, x: 13, y: 16, off: 'The website is off, so nobody can open the app until it’s back.' },
  { id: 'core', name: 'Core API', icon: Cpu, x: 13, y: 54, off: 'The Core API is off. Saves are refused, and nothing is half saved.' },
  { id: 'postgres', name: 'Database', icon: Database, x: 13, y: 88, off: 'The database is off. Saves are refused with a clear message, and nothing is half saved.' },
  { id: 'redis', name: 'Fast cache', icon: Zap, x: 87, y: 16, off: 'The cache is off. Try a save: it still works.' },
  { id: 'kafka', name: 'Message queue', icon: Send, x: 87, y: 54, off: 'The message queue is off. Try a save: it still works.' },
  { id: 'audit', name: 'History service', icon: History, x: 87, y: 88, off: 'The history service is off. Try a save: it still works.' },
]
const NEEDED: PartId[] = ['web', 'core', 'postgres']
const NAMES = ['Spring lookbook', 'Gift card redesign', 'Store map', 'Holiday hours', 'Supplier list']
const ROSA = 1

/** The parts CloudPilot runs on. Switching one off here also affects the app in the "Try it" section. */
export default function Reliability({ server }: { server: DemoServer }) {
  const system = useSyncExternalStore(server.subscribe, server.snapshot)
  const [message, setMessage] = useState('Everything is on.')
  const saves = useRef(0)
  const waiting = system.entries.filter((entry) => entry.stage !== 'recorded').length
  const held = useRef(false)

  // Say so once the history that had to wait has arrived.
  useEffect(() => {
    if (waiting > 0 && (!system.parts.kafka || !system.parts.audit)) held.current = true
    else if (waiting === 0 && held.current) {
      held.current = false
      setMessage('All history has arrived. Nothing was lost.')
    }
  }, [waiting, system.parts])

  function flip(part: Part) {
    const on = !system.parts[part.id]
    server.setPart(part.id, on)
    setMessage(!on ? part.off : waiting ? `Back on. ${waiting} waiting ${waiting === 1 ? 'entry goes' : 'entries go'} out now.` : 'Back on.')
  }

  async function save() {
    const missing = PARTS.find((part) => NEEDED.includes(part.id) && !system.parts[part.id])
    if (missing?.id === 'web') return setMessage('Not saved: the website is off, so the app can’t be opened.')
    const round = Math.floor(saves.current / NAMES.length)
    const name = NAMES[saves.current++ % NAMES.length] + (round ? ` ${round + 1}` : '')
    const reply = await server.handle('POST', '/api/projects', { name, description: 'Added from the front page.' }, ROSA)
    if (missing) return setMessage(`Not saved: the ${missing.id === 'core' ? 'Core API' : 'database'} is off. Nothing was half saved.`)
    if (!reply.ok) return setMessage(((await reply.json()) as { message?: string }).message ?? 'Not saved.')
    const { parts, entries } = server.snapshot()
    const queued = entries.filter((entry) => entry.stage !== 'recorded').length
    setMessage(parts.kafka && parts.audit ? `“${name}” is saved, and its history is on its way.` : `“${name}” is saved. Its history is waiting safely (${queued}).`)
  }

  return (
    <section id="reliability" className="reliability" data-dark>
      <div className="wrap">
        <div className="heading">
          <h2 className="rise">Parts fail. Your work doesn’t.</h2>
          <p className="lead">Switch off a part CloudPilot runs on, then save a project. Your work is saved together with its history, so if the history can’t be delivered yet, it waits and arrives later.</p>
        </div>
        <div className="hub">
          <Wires parts={system.parts} />
          {PARTS.map((part) => {
            const Icon = part.icon
            const on = system.parts[part.id]
            return (
              <button type="button" key={part.id} className="part" role="switch" aria-checked={on} style={{ left: `${part.x}%`, top: `${part.y}%` }} onClick={() => flip(part)}>
                <span><Icon size={34} strokeWidth={1.6} aria-hidden="true" /></span>{part.name}<small>{on ? 'On' : 'Off'}</small>
              </button>
            )
          })}
          <button type="button" className="chip" onClick={() => void save()}><i aria-hidden="true" /><b>Save a project</b></button>
        </div>
        <p className="says" role="status">{message}</p>
        <p className="small">This runs the app’s own rules in your browser. A script breaks the real system the same way on every code change. <a href="https://github.com/vamshiearth/CloudPilot/blob/main/docs/failure-drill.md">See the drill</a></p>
      </div>
    </section>
  )
}

/** Lines from every part to the middle, with a dot travelling along each one that is on. */
function Wires({ parts }: { parts: Record<PartId, boolean> }) {
  const svg = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0, chip: 0 })
  const [calm] = useState(prefersCalm)
  const measure = useCallback(() => {
    const hub = svg.current?.parentElement
    if (hub) setSize({ width: hub.clientWidth, height: hub.clientHeight, chip: (hub.querySelector('.chip')?.clientWidth ?? 0) / 2 })
  }, [])
  useLayoutEffect(() => {
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(svg.current!.parentElement!)
    return () => observer.disconnect()
  }, [measure])

  const { width, height, chip } = size
  const small = width < 700
  return (
    <svg ref={svg} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {width > 0 && PARTS.map(({ id, x, y }, i) => {
        const side = x < 50 ? 1 : -1
        const row = (i % 3) - 1
        const from = { x: (x / 100) * width + side * (small ? 34 : 48), y: row === 0 ? height / 2 : (y / 100) * height - 24 }
        const to = { x: width / 2 - side * chip, y: height / 2 + row * chip * 0.5 }
        const bend = from.x + (to.x - from.x) * (small ? 0.4 : 0.55)
        const round = Math.min(20, Math.abs(to.y - from.y) / 2, Math.abs(to.x - from.x) * 0.4)
        const down = Math.sign(to.y - from.y)
        const path = row === 0 ? `M${from.x} ${from.y}H${to.x}`
          : `M${from.x} ${from.y}H${bend - side * round}Q${bend} ${from.y} ${bend} ${from.y + down * round}V${to.y - down * round}Q${bend} ${to.y} ${bend + side * round} ${to.y}H${to.x}`
        return (
          <g key={id}>
            <path d={path} data-on={parts[id]} />
            {parts[id] && !calm && <circle r="4"><animateMotion dur={`${2.4 + i * 0.3}s`} repeatCount="indefinite" path={path} keyPoints={side === 1 ? '0;1' : '1;0'} keyTimes="0;1" calcMode="linear" /></circle>}
          </g>
        )
      })}
    </svg>
  )
}
