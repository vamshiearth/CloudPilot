import { useEffect, useRef, useState } from 'react'
import { Logo } from '../app/ui'
import type { DemoWindow } from '../demo/DemoApp'
import { DemoServer } from '../demo/server'
import Film from './Film'
import Reliability from './Reliability'
import { startSmoothScroll } from './scroll'
import { Compare, Costs, Plans, Privacy, Questions, Roles, Steps, TryIt } from './sections'
import './landing.css'

const LINKS = [['#try', 'Try it'], ['#team', 'Team'], ['#costs', 'Costs'], ['#reliability', 'Reliability'], ['#plans', 'Plans']]

export default function LandingPage({ onSignIn, onStart }: { onSignIn: () => void; onStart: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  const day = useRef<HTMLDivElement>(null)
  const [server] = useState(() => new DemoServer())

  // The app in the "Try it" window looks for its server on this page.
  useEffect(() => {
    const host = window as DemoWindow
    host.cloudpilotDemo = server
    server.start()
    return () => { server.stop(); delete host.cloudpilotDemo }
  }, [server])

  useEffect(startSmoothScroll, [])

  // Headings come into focus the first time they are seen.
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('seen'); observer.unobserve(entry.target) }
    }, { rootMargin: '0px 0px -12% 0px' })
    page.current!.querySelectorAll('.rise').forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  // The menu is light or dark like the section under it, and steps aside while you scroll down.
  useEffect(() => {
    const root = page.current!
    const dark = [...root.querySelectorAll('[data-dark]')]
    let before = window.scrollY
    function follow() {
      const now = window.scrollY
      const top = day.current!.getBoundingClientRect().top
      const underDark = dark.some((section) => { const { top: from, bottom } = section.getBoundingClientRect(); return from < 40 && bottom > 40 })
      const menu = top < window.innerHeight * 0.45 && !underDark ? 'light' : 'dark'
      if (root.dataset.menu !== menu) root.dataset.menu = menu
      if (top >= 0 || now < before - 1) root.removeAttribute('data-away')
      else if (now > before + 1) root.dataset.away = ''
      before = now
    }
    follow()
    window.addEventListener('scroll', follow, { passive: true })
    return () => window.removeEventListener('scroll', follow)
  }, [])

  return (
    <div className="lp" ref={page} id="top">
      <header className="menu">
        <a href="#top" aria-label="CloudPilot, back to the top"><Logo /></a>
        <nav aria-label="Page">{LINKS.map(([to, name]) => <a key={to} href={to}>{name}</a>)}</nav>
        <div><button type="button" className="sign-in" onClick={onSignIn}>Sign in</button><button type="button" className="go" onClick={onStart}>Start free</button></div>
      </header>
      <main>
        <Film onStart={onStart} />
        <div className="day" ref={day}>
          <Compare />
          <Steps />
          <TryIt server={server} />
          <Roles />
          <Costs />
          <Privacy server={server} />
          <Reliability server={server} />
          <Plans onStart={onStart} />
          <Questions />
          <section className="last" data-dark>
            <div className="wrap"><h2>One workspace. Every answer.</h2><button type="button" className="go" onClick={onStart}>Start free</button></div>
            <img src="/img/app-home.webp" alt="" loading="lazy" width="2048" height="1280" />
          </section>
        </div>
      </main>
      <footer data-dark>
        <Logo />
        <p>Built by <a href="https://vamshiclaude-portfolio.vamshiboston.workers.dev">Vamshi Kasarla</a> in Boston</p>
        <p><a href="https://github.com/vamshiearth/CloudPilot">GitHub</a><a href="https://www.linkedin.com/in/vamshi-kasarla">LinkedIn</a></p>
      </footer>
    </div>
  )
}
