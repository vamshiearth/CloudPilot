import { useEffect, useState } from 'react'
import { Check, Minus } from 'lucide-react'
import { api, messageOf } from '../api/client'
import type { Workspace } from '../types/workspace'
import { Bar, Confirm, Loading, Notice, PageHead } from './ui'

type Plan = { id: number; name: string; displayName: string; description: string; maxMembers: number; maxProjects: number }

export default function PlanPage({ workspace: { token, usage, can, refresh, say } }: { workspace: Workspace }) {
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [picked, setPicked] = useState<Plan | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api<Plan[]>(token, '/tenants/current/subscription/plans', { failed: 'The plans could not be loaded.' })
      .then((all) => setPlans([...all].sort((a, b) => a.maxMembers - b.maxMembers)))
      .catch((problem) => setError(messageOf(problem)))
  }, [token])

  const now = plans?.findIndex((plan) => plan.name === usage.planName) ?? -1
  const tooSmall = picked && (usage.currentProjects > picked.maxProjects || usage.reservedMemberSlots > picked.maxMembers)
  const full = usage.projectLimitReached || usage.memberLimitReached

  return (
    <>
      <PageHead title="Plan" note={`You’re on ${usage.displayName}.${full ? ' You have reached a limit.' : ''}`} />
      {error && <Notice>{error}</Notice>}
      <section className="tiles two" aria-label="What you use">
        <div className="tile"><small>Projects</small><b>{usage.currentProjects}<s> of {usage.maxProjects}</s></b><Bar part={usage.currentProjects / usage.maxProjects} label="Projects used" tone={usage.projectLimitReached ? 'hot' : undefined} /><em>{usage.projectLimitReached ? 'All used. Choose a bigger plan to add more.' : `${usage.maxProjects - usage.currentProjects} left`}</em></div>
        <div className="tile"><small>People</small><b>{usage.reservedMemberSlots}<s> of {usage.maxMembers}</s></b><Bar part={usage.reservedMemberSlots / usage.maxMembers} label="Places used" tone={usage.memberLimitReached ? 'hot' : undefined} /><em>{usage.activeMembers} in the team{usage.pendingInvitations ? `, ${usage.pendingInvitations} invited` : ''}</em></div>
      </section>
      {!plans ? !error && <Loading rows={3} /> : (
        <ul className="plan-cards">
          {plans.map((plan, index) => {
            const current = index === now
            return (
              <li key={plan.id} data-current={current}>
                <h2>{plan.displayName}{current && <span className="pill">Your plan</span>}</h2>
                <p className="huge">{plan.maxMembers}<small>people</small></p>
                <p className="huge">{plan.maxProjects}<small>projects</small></p>
                <ul>
                  <li><Check size={16} aria-hidden="true" />Board, list and calendar</li>
                  <li><Check size={16} aria-hidden="true" />Costs, budget and activity</li>
                  {plan.name === 'FREE' ? <li data-no="true"><Minus size={16} aria-hidden="true" />Roles are set once, in the invite</li> : <li><Check size={16} aria-hidden="true" />Change roles at any time</li>}
                </ul>
                {can('BILLING_UPDATE') && !current && <button type="button" className={index > now ? 'button' : 'button quiet'} onClick={() => setPicked(plan)}>Change to {plan.displayName}</button>}
              </li>
            )
          })}
        </ul>
      )}
      {picked && (
        <Confirm title={`Change to ${picked.displayName}?`} action={`Change to ${picked.displayName}`} danger={false} onClose={() => setPicked(null)} onConfirm={async () => {
          await api(token, '/tenants/current/subscription/plan', { method: 'PUT', body: { plan: picked.name }, failed: 'The plan was not changed.' })
          await refresh()
          say(`You’re now on ${picked.displayName}`)
        }}>
          {tooSmall
            ? `You use more than ${picked.displayName} includes. Nothing is deleted, but nobody can add projects or people until you’re back under ${picked.maxProjects} projects and ${picked.maxMembers} people.`
            : `Up to ${picked.maxProjects} projects and ${picked.maxMembers} people. The change starts now.`}
        </Confirm>
      )}
    </>
  )
}
