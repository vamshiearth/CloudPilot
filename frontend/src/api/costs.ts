import { api } from './client'

export type BudgetHealth =
  | 'HEALTHY'
  | 'WATCH'
  | 'HIGH'
  | 'OVER_BUDGET'
  | 'NO_BUDGET'

export type CostAnomalyStatus =
  | 'NORMAL'
  | 'ELEVATED'
  | 'ANOMALY_CANDIDATE'
  | 'INSUFFICIENT_DATA'

export interface ServiceCostSummary {
  serviceCategory: string
  costAmount: number
  percentage: number
}

export interface CostSummary {
  asOfDate: string
  todayCost: number
  monthToDateCost: number
  previousMonthCost: number
  dailyAverage: number
  projectedMonthlyCost: number
  highestCostService: string | null
  highestCostServiceAmount: number
  services: ServiceCostSummary[]
}

export interface DailyCostSummary {
  date: string
  costAmount: number
}

export interface BudgetSummary {
  monthlyBudget: number | null
  currency: string
  monthToDateCost: number
  usagePercentage: number
  health: BudgetHealth
  updatedAt: string | null
}

export interface CostAnomalyAssessment {
  asOfDate: string
  todayCost: number
  baselineAverage: number
  costPressure: number
  historicalDays: number
  status: CostAnomalyStatus
}

export interface CostInsight {
  type: string
  severity: 'INFO' | 'WARNING' | 'HIGH'
  message: string
  measuredValue: number
  thresholdValue: number
}

const request = <T>(token: string, path: string, options?: { method: string; body: unknown }) =>
  api<T>(token, `/costs${path}`, { ...options, failed: 'The costs could not be loaded.' })

export const getCostSummary = (token: string) =>
  request<CostSummary>(token, '/summary')

/** The server counts days in UTC, like cloud providers do. */
export function getDailyCosts(token: string, days = 30) {
  const today = Date.now()
  const day = (at: number) => new Date(at).toISOString().slice(0, 10)
  return request<DailyCostSummary[]>(token, `/daily?start=${day(today - (days - 1) * 86_400_000)}&end=${day(today)}`)
}

export const getServiceCosts = (token: string) =>
  request<ServiceCostSummary[]>(token, '/services')

export const getCostInsights = (token: string) =>
  request<CostInsight[]>(token, '/insights')

export const getCostAnomaly = (token: string) =>
  request<CostAnomalyAssessment>(token, '/anomaly')

export const getBudget = (token: string) =>
  request<BudgetSummary>(token, '/budget')

export const updateBudget = (token: string, monthlyBudget: number) =>
  request<BudgetSummary>(token, '/budget', {
    method: 'PUT',
    body: { monthlyBudget },
  })
