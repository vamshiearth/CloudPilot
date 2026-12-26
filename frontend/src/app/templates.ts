import type { TaskFields } from '../types/workspace'

type Start = Pick<TaskFields, 'title' | 'priority'> & { inDays: number }
export type Template = { name: string; about: string; tasks: Start[] }

const task = (title: string, inDays: number, priority = 'MEDIUM'): Start => ({ title, inDays, priority })

/** Ready-made first tasks for a new project. */
export const TEMPLATES: Template[] = [
  {
    name: 'Website launch', about: 'From the first draft to the day it goes live.',
    tasks: [task('Write the words for every page', 3, 'HIGH'), task('Pick the photos', 4), task('Build the pages', 8, 'HIGH'), task('Try it on a phone and a laptop', 10), task('Connect the web address', 12, 'HIGH'), task('Tell customers it is live', 14, 'LOW')],
  },
  {
    name: 'Client project', about: 'Agree the work, do it, hand it over.',
    tasks: [task('Hold the first call', 1, 'HIGH'), task('Agree the scope and the price', 3, 'HIGH'), task('Send the first version', 8), task('Collect feedback', 10), task('Send the final version', 14, 'HIGH'), task('Send the invoice', 15)],
  },
  {
    name: 'Hire someone', about: 'From the job ad to their first day.',
    tasks: [task('Write the job ad', 2, 'HIGH'), task('Post it in three places', 3), task('Read the applications', 10), task('Hold the interviews', 14, 'HIGH'), task('Make an offer', 17, 'HIGH'), task('Prepare the first day', 21, 'LOW')],
  },
  {
    name: 'Office move', about: 'Everything that has to happen before the van arrives.',
    tasks: [task('Book the movers', 3, 'HIGH'), task('Order the internet connection', 4, 'HIGH'), task('Label every box and desk', 10), task('Change the address everywhere', 12), task('Move the computers', 14, 'HIGH'), task('Hand back the old keys', 16, 'LOW')],
  },
]
