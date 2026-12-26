// Made-up people and companies for the demo, and the costs the dev seeder would write for them.

export type Role = 'OWNER' | 'ADMIN' | 'MEMBER'

export type Person = {
  id: number
  firstName: string
  lastName: string
  email: string
  tenantId: number
  role: Role
}

export const TENANTS = [
  { id: 1, name: 'Tidewater Outfitters', slug: 'tidewater-outfitters', plan: 'STARTER', budget: 420 },
  { id: 2, name: 'Juniper Dental', slug: 'juniper-dental', plan: 'FREE', budget: null },
  // A company on its first day, to see the app as a new customer does.
  { id: 3, name: 'Marlow Studio', slug: 'marlow-studio', plan: 'FREE', budget: null },
] as const

export const PEOPLE: Person[] = [
  { id: 1, firstName: 'Rosa', lastName: 'Ibarra', email: 'rosa@tidewater.example', tenantId: 1, role: 'OWNER' },
  { id: 2, firstName: 'Dmitri', lastName: 'Vale', email: 'dmitri@tidewater.example', tenantId: 1, role: 'MEMBER' },
  { id: 3, firstName: 'Hana', lastName: 'Okafor', email: 'hana@tidewater.example', tenantId: 1, role: 'ADMIN' },
  { id: 4, firstName: 'Owen', lastName: 'Brandt', email: 'owen@juniperdental.example', tenantId: 2, role: 'OWNER' },
  { id: 5, firstName: 'Iris', lastName: 'Marlow', email: 'iris@marlow.example', tenantId: 3, role: 'OWNER' },
]

/** The people a visitor can be. */
export const PERSONAS = [1, 2, 4]

export const PROJECTS: { tenantId: number; by: number; name: string; description: string; daysAgo: number; status?: string }[] = [
  { tenantId: 1, by: 1, name: 'Winter catalogue', description: 'New photos, prices and size guides, live before the first snow sale.', daysAgo: 19 },
  { tenantId: 1, by: 3, name: 'Warehouse scanners', description: 'Replace paper pick lists in both warehouses.', daysAgo: 12 },
  { tenantId: 1, by: 1, name: 'Returns portal', description: 'Let customers print a return label without calling us.', daysAgo: 5 },
  { tenantId: 2, by: 4, name: 'Online booking', description: 'Patients pick their own slot.', daysAgo: 24 },
  { tenantId: 2, by: 4, name: 'X-ray archive move', description: 'Move ten years of scans off the old server.', daysAgo: 9 },
  { tenantId: 2, by: 4, name: 'Reminder texts', description: 'Send a text the day before each visit.', daysAgo: 3 },
  { tenantId: 1, by: 3, name: 'Store Wi-Fi', description: 'One network for both shops, with a separate one for guests.', daysAgo: 34, status: 'COMPLETED' },
]

/** [project index, title, status, priority, days until it is due, who added it, who does it] */
export const TASKS: [number, string, string, string, number | null, number, number | null][] = [
  [0, 'Check prices with finance', 'TODO', 'HIGH', 4, 1, 1],
  [1, 'Train the night shift', 'TODO', 'MEDIUM', 12, 3, 3],
  [2, 'Connect the label printer', 'TODO', 'LOW', 15, 2, 2],
  [0, 'Write the size guide', 'IN_PROGRESS', 'MEDIUM', 3, 2, 2],
  [1, 'Test scanners in the cold store', 'IN_PROGRESS', 'HIGH', 5, 3, 3],
  [0, 'Photograph the boot range', 'DONE', 'HIGH', -6, 1, 2],
  [2, 'Agree the return rules', 'DONE', 'MEDIUM', -3, 1, 1],
  [1, 'Count the shelf labels', 'DONE', 'LOW', -2, 3, 3],
  [3, 'Import the current calendar', 'DONE', 'HIGH', -4, 4, 4],
  [3, 'Block public holidays', 'TODO', 'MEDIUM', 6, 4, 4],
  [4, 'Count the files', 'IN_PROGRESS', 'LOW', 2, 4, 4],
  [5, 'Choose a text provider', 'TODO', 'HIGH', 8, 4, null],
  [2, 'Write the help page', 'IN_PROGRESS', 'MEDIUM', 1, 1, 2],
  [1, 'Order spare batteries', 'TODO', 'MEDIUM', -1, 3, 1],
  [0, 'Send the catalogue to print', 'TODO', 'HIGH', 9, 1, null],
  [2, 'Try a return from start to end', 'TODO', 'HIGH', 7, 3, 1],
  [0, 'Choose the cover photo', 'DONE', 'MEDIUM', -4, 2, 1],
  [6, 'Map the weak spots', 'DONE', 'MEDIUM', -22, 3, 2],
  [6, 'Move the tills to the new network', 'DONE', 'HIGH', -16, 3, 3],
]

/** [who, event type, what it is about, description, hours ago] */
export const EARLIER: [number, string, string, string, number][] = [
  [1, 'SUBSCRIPTION_CHANGED', 'FREE to STARTER', 'Subscription changed from FREE to STARTER', 240],
  [3, 'INVITATION_ACCEPTED', 'hana@tidewater.example', 'Invitation for "hana@tidewater.example" was accepted', 380],
  [2, 'INVITATION_ACCEPTED', 'dmitri@tidewater.example', 'Invitation for "dmitri@tidewater.example" was accepted', 216],
  [3, 'INVITATION_CREATED', 'lena@tidewater.example', 'Invitation was created for "lena@tidewater.example" with role MEMBER', 2],
]

export const PERMISSIONS: Record<Role, string[]> = {
  OWNER: [
    'PROJECT_CREATE', 'PROJECT_READ', 'PROJECT_UPDATE', 'PROJECT_DELETE',
    'TASK_CREATE', 'TASK_READ', 'TASK_UPDATE', 'TASK_DELETE',
    'USER_READ', 'USER_INVITE', 'USER_REMOVE', 'ROLE_READ', 'ROLE_ASSIGN',
    'SETTINGS_READ', 'SETTINGS_UPDATE', 'BILLING_READ', 'BILLING_UPDATE',
  ],
  ADMIN: [
    'PROJECT_CREATE', 'PROJECT_READ', 'PROJECT_UPDATE', 'PROJECT_DELETE',
    'TASK_CREATE', 'TASK_READ', 'TASK_UPDATE', 'TASK_DELETE',
    'USER_READ', 'USER_INVITE', 'USER_REMOVE', 'ROLE_READ', 'ROLE_ASSIGN',
    'SETTINGS_READ', 'SETTINGS_UPDATE',
  ],
  MEMBER: ['PROJECT_READ', 'TASK_CREATE', 'TASK_READ', 'TASK_UPDATE'],
}

export const ROLES = [
  { id: 1, name: 'OWNER', description: 'Full organization access' },
  { id: 2, name: 'ADMIN', description: 'Manage users, roles, projects, tasks, and settings' },
  { id: 3, name: 'MEMBER', description: 'Standard project and task access' },
]

export const PLANS = [
  { id: 1, name: 'FREE', displayName: 'Free', description: 'Basic CloudPilot plan', maxMembers: 3, maxProjects: 3 },
  { id: 2, name: 'STARTER', displayName: 'Starter', description: 'Plan for growing teams', maxMembers: 10, maxProjects: 20 },
  { id: 3, name: 'PRO', displayName: 'Pro', description: 'Advanced CloudPilot plan', maxMembers: 50, maxProjects: 100 },
]

/** A new company has no costs. */
const COST_MULTIPLIER: Record<number, number | undefined> = { 1: 1, 2: 1.35 }
const DAY = 86_400_000

export const isoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const money = (value: number) => Math.round(value * 1e6) / 1e6
const twoPlaces = (value: number) => Math.round(value * 100) / 100

/** The same amounts as SimulatedCostDataSeeder.java, for the last 31 days. Today is busier, so there is a warning to see. */
function costRecords(tenantId: number, today: Date) {
  const m = COST_MULTIPLIER[tenantId]
  const records: { date: string; service: string; amount: number }[] = []
  if (m === undefined) return records
  for (let daysAgo = 30; daysAgo >= 0; daysAgo--) {
    const date = isoDate(new Date(today.getTime() - daysAgo * DAY))
    const factor = (31 - daysAgo) / 31
    records.push(
      { date, service: 'KUBERNETES', amount: money((4.5 * m + factor) * (daysAgo === 0 ? 3 : 1)) },
      { date, service: 'COMPUTE', amount: money(3.2 * m + factor * 0.6) },
      { date, service: 'STORAGE', amount: money(1.25 * m) },
      { date, service: 'CONTAINER_REGISTRY', amount: money(0.35 * m) },
      { date, service: 'OBSERVABILITY', amount: money(0.8 * m + factor * 0.2) },
    )
  }
  return records
}

/** The same sums as CostAggregationService, CostAnomalyDetector, CostBudgetService and CostInsightService. */
export function costs(tenantId: number, budget: { amount: number; updatedAt: string } | null, today = new Date()) {
  const records = costRecords(tenantId, today)
  const sum = (list: typeof records) => list.reduce((total, r) => total + r.amount, 0)
  const byService = (list: typeof records) => {
    const total = sum(list)
    return [...new Set(list.map((r) => r.service))]
      .map((service) => {
        const amount = sum(list.filter((r) => r.service === service))
        return { serviceCategory: service, costAmount: money(amount), percentage: twoPlaces((amount * 100) / total) }
      })
      .sort((a, b) => b.costAmount - a.costAmount)
  }

  const asOfDate = isoDate(today)
  const month = asOfDate.slice(0, 7)
  const thisMonth = records.filter((r) => r.date.startsWith(month))
  const todayCost = sum(records.filter((r) => r.date === asOfDate))
  const monthToDateCost = sum(thisMonth)
  const dailyAverage = monthToDateCost / today.getDate()
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const services = byService(thisMonth)

  const summary = {
    asOfDate,
    todayCost: money(todayCost),
    monthToDateCost: money(monthToDateCost),
    previousMonthCost: money(sum(records.filter((r) => !r.date.startsWith(month)))),
    dailyAverage: money(dailyAverage),
    projectedMonthlyCost: money(dailyAverage * daysInMonth),
    highestCostService: services[0]?.serviceCategory ?? null,
    highestCostServiceAmount: services[0]?.costAmount ?? 0,
    services,
  }

  const dates = [...new Set(records.map((r) => r.date))]
  const daily = dates.slice(-30).map((date) => ({ date, costAmount: money(sum(records.filter((r) => r.date === date))) }))

  const baseline = daily.slice(-8, -1).reduce((total, d) => total + d.costAmount, 0) / 7
  const costPressure = baseline ? Math.round((todayCost / baseline) * 1e4) / 1e4 : 0
  const anomaly = {
    asOfDate,
    todayCost: money(todayCost),
    baselineAverage: money(baseline),
    costPressure,
    historicalDays: baseline ? 7 : 0,
    status: !baseline ? 'INSUFFICIENT_DATA' : costPressure >= 1.75 ? 'ANOMALY_CANDIDATE' : costPressure >= 1.25 ? 'ELEVATED' : 'NORMAL',
  }

  const used = budget ? twoPlaces((monthToDateCost * 100) / budget.amount) : 0
  const budgetSummary = {
    monthlyBudget: budget?.amount ?? null,
    currency: 'USD',
    monthToDateCost: money(monthToDateCost),
    usagePercentage: used,
    health: !budget ? 'NO_BUDGET' : used >= 100 ? 'OVER_BUDGET' : used >= 90 ? 'HIGH' : used >= 75 ? 'WATCH' : 'HEALTHY',
    updatedAt: budget?.updatedAt ?? null,
  }

  const insights: object[] = []
  const kubernetes = services.find((s) => s.serviceCategory === 'KUBERNETES')
  if (kubernetes && kubernetes.percentage >= 50) {
    insights.push({
      type: 'HIGH_KUBERNETES_COST', severity: 'WARNING',
      message: `Kubernetes represents ${kubernetes.percentage}% of month-to-date spending.`,
      measuredValue: kubernetes.percentage, thresholdValue: 50,
    })
  }
  if (budget) {
    const projected = twoPlaces((summary.projectedMonthlyCost * 100) / budget.amount)
    if (projected >= 100) {
      insights.push({
        type: 'BUDGET_RISK', severity: 'HIGH',
        message: `Projected monthly spending is ${projected}% of the configured budget.`,
        measuredValue: projected, thresholdValue: 100,
      })
    }
  }

  return { summary, daily, services: byService(records.filter((r) => dates.slice(-30).includes(r.date))), anomaly, budget: budgetSummary, insights }
}
