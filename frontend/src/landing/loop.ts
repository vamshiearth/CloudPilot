/** One animation loop for the whole page. Jobs with a lower `order` run first, so scrolling moves before anything reads it. */
type Job = { run: (now: number) => void; order: number }

const jobs: Job[] = []
let frame = 0

function tick(now: number) {
  frame = requestAnimationFrame(tick)
  for (const job of [...jobs]) job.run(now)
}

export function everyFrame(run: (now: number) => void, order = 1) {
  const job = { run, order }
  jobs.push(job)
  jobs.sort((a, b) => a.order - b.order)
  if (jobs.length === 1) frame = requestAnimationFrame(tick)
  return () => {
    jobs.splice(jobs.indexOf(job), 1)
    if (jobs.length === 0) cancelAnimationFrame(frame)
  }
}
