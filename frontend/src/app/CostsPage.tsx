import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ChartSpline, CircleDollarSign, Lightbulb, Pencil, TriangleAlert } from 'lucide-react'
import { messageOf } from '../api/client'
import { getBudget, getCostAnomaly, getCostInsights, getCostSummary, getDailyCosts, updateBudget } from '../api/costs'
import type { BudgetHealth, BudgetSummary, CostAnomalyAssessment, CostInsight, CostSummary, DailyCostSummary } from '../api/costs'
import type { Workspace } from '../types/workspace'
import { Chart } from './charts'
import { addDays, dayOf, isoDay, money, shortDate } from './format'
import { Bar, Empty, Field, Loading, Notice, PageHead, Segments, Sheet } from './ui'

type Costs = { summary: CostSummary; daily: DailyCostSummary[]; insights: CostInsight[]; anomaly: CostAnomalyAssessment; budget: BudgetSummary }
type Range = '7' | '30' | '90'

const SERVICE: Record<string, string> = { KUBERNETES: 'Kubernetes', COMPUTE: 'Compute', STORAGE: 'Storage', DATABASE: 'Database', NETWORK: 'Network', CONTAINER_REGISTRY: 'Container registry', OBSERVABILITY: 'Monitoring' }
const serviceName = (category: string) => SERVICE[category] ?? category.replaceAll('_', ' ').toLowerCase()

const HEALTH: Record<BudgetHealth, string> = { HEALTHY: 'On track', WATCH: 'Keep an eye on it', HIGH: 'Nearly spent', OVER_BUDGET: 'Over budget', NO_BUDGET: 'No budget yet' }

/** The server's sentence, in the words the rest of the app uses. */
function inWords({ type, message, measuredValue }: CostInsight) {
  const n = Math.round(measuredValue * 10) / 10
  switch (type) {
    case 'HIGH_KUBERNETES_COST': return `Kubernetes is ${n}% of this month’s costs.`
    case 'BUDGET_RISK': return `At this pace the month ends at ${Math.round(n)}% of the budget.`
    case 'NETWORK_COST_SPIKE': return `Network costs are ${n} times a normal day.`
    case 'STORAGE_GROWTH': return `Storage costs grew ${n}% in a week.`
    default: return message
  }
}

export default function CostsPage({ workspace: { token, can } }: { workspace: Workspace }) {
  const [costs, setCosts] = useState<Costs | null>(null)
  const [range, setRange] = useState<Range>('30')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [summary, daily, insights, anomaly, budget] = await Promise.all([
        getCostSummary(token), getDailyCosts(token, 90), getCostInsights(token), getCostAnomaly(token), getBudget(token),
      ])
      setCosts({ summary, daily, insights, anomaly, budget })
      setError('')
    } catch (problem) {
      setError(messageOf(problem))
    }
  }, [token])

  useEffect(() => { void load() }, [load])

  if (!costs) return <><PageHead title="Costs" />{error ? <Notice>{error} <button type="button" className="link" onClick={() => void load()}>Try again</button></Notice> : <Loading rows={4} />}</>
  const { summary, daily, insights, anomaly, budget } = costs
  const mayEdit = can('BILLING_UPDATE')
  const edit = mayEdit && <button type="button" className="button" onClick={() => setEditing(true)}><Pencil size={16} aria-hidden="true" />{budget.monthlyBudget === null ? 'Set a budget' : 'Edit budget'}</button>
  const sheet = editing && <BudgetSheet token={token} budget={budget} onClose={() => setEditing(false)} onSaved={load} />

  if (daily.length === 0) {
    return (
      <>
        <PageHead title="Costs">{edit}</PageHead>
        {error && <Notice>{error}</Notice>}
        <Empty icon={<ChartSpline size={24} />} title="No cloud costs yet">Costs per day, per service and against your budget show up here. Connecting a cloud account isn’t possible yet.</Empty>
        {budget.monthlyBudget !== null && <section className="budget-only"><CircleDollarSign size={22} aria-hidden="true" /><span><b>{money(budget.monthlyBudget, budget.monthlyBudget % 1 ? 2 : 0)} a month</b><small>Your budget is ready. You get a warning from 75% on.</small></span></section>}
        {sheet}
      </>
    )
  }

  const unusual = anomaly.status === 'ELEVATED' || anomaly.status === 'ANOMALY_CANDIDATE'
  const all = everyDay(daily, summary.asOfDate)
  const days = all.slice(-Number(range))
  const total = days.reduce((sum, day) => sum + day.costAmount, 0)
  // Half a month would make a misleading comparison.
  const wholeLastMonth = all[0].date <= isoDay(new Date(dayOf(summary.asOfDate).getFullYear(), dayOf(summary.asOfDate).getMonth() - 1, 1))
  const biggest = summary.services[0]?.costAmount || 1

  return (
    <>
      <PageHead title="Costs" note={`Cloud spending up to ${shortDate(dayOf(summary.asOfDate))}. Days follow UTC.`}>{edit}</PageHead>
      {error && <Notice>{error}</Notice>}
      <section className="tiles" aria-label="Cost summary">
        <div className="tile"><small>Today</small><b>{money(summary.todayCost)}</b><em data-tone={unusual ? 'hot' : undefined}>{anomaly.status === 'INSUFFICIENT_DATA' ? 'Not enough days to compare' : unusual ? `${anomaly.costPressure.toFixed(1)} times a normal day` : 'A normal day'}</em></div>
        <div className="tile"><small>This month so far</small><b>{money(summary.monthToDateCost)}</b><em>{money(summary.dailyAverage)} a day</em></div>
        <div className="tile"><small>Expected this month</small><b>{money(summary.projectedMonthlyCost)}</b><em>{wholeLastMonth ? `${money(summary.previousMonthCost)} last month` : 'At this pace'}</em></div>
        <div className="tile">
          <small>Budget</small>
          <b>{budget.monthlyBudget === null ? 'None' : money(budget.monthlyBudget, budget.monthlyBudget % 1 ? 2 : 0)}</b>
          {budget.monthlyBudget !== null && <Bar part={budget.usagePercentage / 100} label="Budget used" tone={budget.health === 'OVER_BUDGET' || budget.health === 'HIGH' ? 'hot' : budget.health === 'WATCH' ? 'warm' : undefined} />}
          <em data-tone={budget.health === 'OVER_BUDGET' ? 'hot' : undefined}>{budget.monthlyBudget === null ? 'Set one to get warnings' : `${Math.round(budget.usagePercentage)}% used. ${HEALTH[budget.health]}`}</em>
        </div>
      </section>

      {(unusual || insights.length > 0) && (
        <ul className="signals">
          {unusual && <li data-tone="hot"><TriangleAlert size={20} aria-hidden="true" /><span><b>Today is unusual.</b> {money(anomaly.todayCost)}, against {money(anomaly.baselineAverage)} on a normal day.</span></li>}
          {insights.filter((insight) => insight.type !== 'COST_ANOMALY').map((insight) => (
            <li key={insight.type} data-tone={insight.severity === 'INFO' ? undefined : insight.severity === 'HIGH' ? 'hot' : 'warm'}><Lightbulb size={20} aria-hidden="true" /><span>{inWords(insight)}</span></li>
          ))}
        </ul>
      )}

      <section className="panel">
        <header>
          <h2>Cost per day</h2>
          <p className="soft">{money(total)} in {days.length} days</p>
          <Segments label="Days" value={range} onChange={setRange} options={(['7', '30', '90'] as const).filter((_, i, ranges) => i === 0 || all.length > Number(ranges[i - 1])).map((value) => ({ value, label: `${value} days` }))} />
        </header>
        <Chart key={range} label="Cost per day" days={days.map((day) => shortDate(dayOf(day.date)))} start={days.length - 1} lines={[{ points: days.map((day) => day.costAmount), look: 'line', wash: true }]} tip={(i) => <><b>{money(days[i].costAmount)}</b><span>{shortDate(dayOf(days[i].date))}</span></>} />
      </section>

      <div className="cost-grid">
        <Month daily={all} summary={summary} budget={budget} />
        <section className="panel">
          <header><h2>Where it goes</h2><p className="soft">This month</p></header>
          <ul className="services">
            {summary.services.map((service) => (
              <li key={service.serviceCategory}><span>{serviceName(service.serviceCategory)}<b>{money(service.costAmount)}</b><em>{Math.round(service.percentage)}%</em></span><i aria-hidden="true"><u style={{ width: `${(service.costAmount / biggest) * 100}%` }} /></i></li>
            ))}
          </ul>
        </section>
      </div>

      <details className="numbers">
        <summary>All days as a table</summary>
        <div className="scroll"><table><thead><tr><th>Day</th><th>Cost</th></tr></thead><tbody>{[...days].reverse().map((day) => <tr key={day.date}><td>{shortDate(dayOf(day.date))}</td><td>{money(day.costAmount)}</td></tr>)}</tbody></table></div>
      </details>
      {sheet}
    </>
  )
}

/** The server leaves out days without costs. The charts need them, as zero. */
function everyDay(daily: DailyCostSummary[], until: string) {
  const known = new Map(daily.map((day) => [day.date, day.costAmount]))
  const days: DailyCostSummary[] = []
  for (let day = dayOf(daily[0].date); isoDay(day) <= until; day = addDays(day, 1)) days.push({ date: isoDay(day), costAmount: known.get(isoDay(day)) ?? 0 })
  return days
}

/** The month adding up, where it is heading, and the budget it should stay under. */
function Month({ daily, summary, budget }: { daily: DailyCostSummary[]; summary: CostSummary; budget: BudgetSummary }) {
  const now = dayOf(summary.asOfDate)
  const length = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const month = summary.asOfDate.slice(0, 8)
  const at = now.getDate() - 1
  const known = new Map(daily.map((day) => [day.date, day.costAmount]))
  const dates = Array.from({ length }, (_, i) => new Date(now.getFullYear(), now.getMonth(), i + 1))
  let sum = 0
  const soFar = dates.map((_, i) => (i > at ? null : (sum += known.get(`${month}${String(i + 1).padStart(2, '0')}`) ?? 0)))
  const ahead = dates.map((_, i) => (i < at ? null : sum + ((summary.projectedMonthlyCost - sum) * (i - at)) / Math.max(1, length - 1 - at)))
  const limit = budget.monthlyBudget ?? undefined
  const over = limit !== undefined && summary.projectedMonthlyCost > limit

  return (
    <section className="panel">
      <header><h2>This month{limit ? ' against the budget' : ''}</h2><p className="soft">{limit === undefined ? `Heading for ${money(summary.projectedMonthlyCost, 0)}` : over ? `Heading ${money(summary.projectedMonthlyCost - limit, 0)} over` : `Heading ${money(limit - summary.projectedMonthlyCost, 0)} under`}</p></header>
      <Chart
        label="This month adding up"
        quiet
        days={dates.map((date) => shortDate(date))}
        start={at}
        lines={[{ points: ahead, look: 'ahead' }, { points: soFar, look: 'line', wash: true }]}
        limit={limit ? { value: limit, name: 'Budget' } : undefined}
        tip={(i) => <><b>{money(soFar[i] ?? ahead[i] ?? 0)}</b><span>{i > at ? 'expected by' : 'by'} {shortDate(dates[i])}</span></>}
      />
      <p className="legend"><span><i data-look="line" />Spent</span><span><i data-look="ahead" />Expected</span>{limit && <span><i data-look="limit" />Budget</span>}</p>
    </section>
  )
}

export function BudgetSheet({ token, budget, onClose, onSaved }: { token: string; budget: BudgetSummary; onClose: () => void; onSaved: () => Promise<void> }) {
  const [amount, setAmount] = useState(budget.monthlyBudget?.toString() ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) return setError('Enter an amount above zero.')
    setSaving(true)
    setError('')
    try {
      await updateBudget(token, value)
      await onSaved()
      onClose()
    } catch (problem) {
      setError(messageOf(problem))
      setSaving(false)
    }
  }

  return (
    <Sheet title="Monthly budget" onClose={onClose}>
      <form onSubmit={(event) => void save(event)}>
        <Field label="Amount in US dollars" hint="You’ll see a warning from 75% on, and when this month is heading over.">{(id) => <input id={id} type="number" inputMode="decimal" min="0.01" max="999999999" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} autoFocus required />}</Field>
        {error && <Notice>{error}</Notice>}
        <div className="sheet-actions"><button type="submit" className="button" disabled={saving}>{saving ? 'Saving…' : 'Save budget'}</button></div>
      </form>
    </Sheet>
  )
}
