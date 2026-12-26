import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { money } from './format'

/** A line without words, for a tile. */
export function Spark({ values }: { values: number[] }) {
  const top = Math.max(...values) * 1.08 || 1
  const x = (i: number) => (i / (values.length - 1)) * 100
  const y = (value: number) => 26 - (value / top) * 23
  const line = values.map((value, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(value).toFixed(2)}`).join('')
  return (
    <span className="spark" aria-hidden="true">
      <svg viewBox="0 0 100 28" preserveAspectRatio="none"><path className="wash" d={`${line}V28H0Z`} /><path className="line" d={line} /></svg>
      <i style={{ top: `${(y(values[values.length - 1]) / 28) * 100}%` }} />
    </span>
  )
}

export type ChartLine = { points: (number | null)[]; look: 'line' | 'ahead'; wash?: boolean }
type Limit = { value: number; name: string }

/** Round steps for an axis that has to reach a value. */
function ticks(top: number) {
  const size = 10 ** Math.floor(Math.log10(top / 4))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * size).find((n) => top / n <= 5) ?? size * 10
  return Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step)
}

/**
 * Amounts over days. Point at a day, or use the arrow keys, to read it. The same numbers are in
 * the table under the chart.
 */
export function Chart({ label, days, lines, limit, tip, start, quiet = false }: { label: string; days: string[]; lines: ChartLine[]; limit?: Limit; tip: (index: number) => ReactNode; start: number; /** Shows no amount until someone points at a day. */ quiet?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [at, setAt] = useState<number | null>(null)
  const height = 270
  const left = 44
  const right = 14
  const base = height - 30

  useEffect(() => {
    if (!box.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  const all = lines.flatMap((line) => line.points).filter((value) => value !== null)
  const top = Math.max(...all, limit?.value ?? 0) * 1.12 || 1
  const x = (i: number) => left + (days.length > 1 ? i / (days.length - 1) : 0.5) * (width - left - right)
  const y = (value: number) => base - (value / top) * (base - 16)
  const path = (points: (number | null)[]) => points.reduce<string>((d, value, i) => (value === null ? d : `${d}${d ? 'L' : 'M'}${x(i).toFixed(1)} ${y(value).toFixed(1)}`), '')
  const shown = at ?? start
  const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor((width - left) / 92))))
  const marked = lines.map((line) => line.points[shown]).filter((value) => value !== null && value !== undefined)

  function point(event: PointerEvent<HTMLDivElement>) {
    const from = event.currentTarget.getBoundingClientRect().left
    setAt(Math.max(0, Math.min(days.length - 1, Math.round(((event.clientX - from - left) / (width - left - right)) * (days.length - 1)))))
  }
  function keys(event: KeyboardEvent) {
    const to = { ArrowLeft: shown - 1, ArrowRight: shown + 1, Home: 0, End: days.length - 1 }[event.key]
    if (to === undefined) return
    event.preventDefault()
    setAt(Math.max(0, Math.min(days.length - 1, to)))
  }

  return (
    <div ref={box} className="chart" role="group" aria-label={`${label}. Use the arrow keys to read a day.`} tabIndex={0} onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)} onKeyDown={keys} onBlur={() => setAt(null)}>
      <svg width={width} height={height} aria-hidden="true">
        {ticks(top).map((value) => <g key={value}><path className="grid" d={`M${left} ${y(value)}H${width - right}`} /><text x={left - 10} y={y(value) + 4} textAnchor="end">{money(value, value % 1 ? 2 : 0)}</text></g>)}
        {days.map((day, i) => i % every === 0 && i <= days.length - 1 - every * 0.8 || i === days.length - 1 ? <text key={day} x={x(i)} y={height - 8} textAnchor={i === days.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>{day}</text> : null)}
        {limit && <g className="limit"><path d={`M${left} ${y(limit.value)}H${width - right}`} /><text x={left + 6} y={y(limit.value) - 7}>{limit.name} {money(limit.value, limit.value % 1 ? 2 : 0)}</text></g>}
        {at !== null && <path className="hair" d={`M${x(shown)} 8V${base}`} />}
        {lines.map((line, i) => (
          <g key={i}>
            {line.wash && <path className="wash" d={`${path(line.points)}L${x(line.points.findLastIndex((value) => value !== null))} ${base}L${x(line.points.findIndex((value) => value !== null))} ${base}Z`} />}
            <path className={line.look} d={path(line.points)} />
          </g>
        ))}
        {marked.map((value, i) => <circle key={i} cx={x(shown)} cy={y(value)} r="5" />)}
      </svg>
      {(at !== null || !quiet) && <output data-side={x(shown) > width * 0.62 ? 'left' : 'right'} style={{ left: x(shown) }}>{tip(shown)}</output>}
    </div>
  )
}
