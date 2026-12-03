// Sample history for the set-up dashboard: the paydays that have gone by, how
// many people answered each one, and the concerns raised along the way. All of
// it is worked out from the roster and the schedule, so the numbers agree.
import { addDaysISO, previousPaydayISO, todayISO, toISO } from "./data"
import type { State } from "./store"

export type PaydayResult = {
  iso: string
  total: number
  answered: number
  concerns: number
  byLocation: { name: string; total: number; answered: number }[]
}

export type Concern = {
  id: string
  what: string
  where: string
  /** the payday check-in it was raised in */
  raised: string
  /** null while it is still open */
  addressedOn: string | null
  did: string
  next?: string
  /**
   * The reply came in after payday (people can answer until the next
   * check-in): the date and time it arrived. Without it, a concern counts as
   * raised at 6:00 PM on its payday.
   */
  late?: { on: string; at: string }
}

/**
 * A reply that came in a few hours ago, to the check-in on `payday`, so the
 * sample always has one concern under a day old. Nothing when that would fall
 * before the payday's own replies were in.
 */
function lateReply(payday: string): Concern["late"] {
  const d = new Date(Date.now() - 3 * 60 * 60 * 1000)
  d.setMinutes(d.getMinutes() - (d.getMinutes() % 5), 0, 0)
  const on = toISO(d)
  const h = d.getHours()
  const at = `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
  if (on < payday || (on === payday && h < 19)) return undefined
  return { on, at }
}

const PAYDAYS = 6
// how far each payday strays from the usual number of people who stay quiet
const drift = [0, 1, -1, 2, 0, 1]

export function buildHistory(state: State): { paydays: PaydayResult[]; concerns: Concern[] } {
  const { profile, workers, sampleAddressed, addressed = {} } = state
  const today = todayISO()
  const total = workers.length

  // the most recent payday that has already happened, then the ones before it
  const custom = profile.customDates ?? []
  const before = (iso: string) => previousPaydayISO(iso, profile.schedule, custom)
  let last = before(profile.nextPayday || today)
  while (last > today) last = before(last)
  const dates = [last]
  while (dates.length < PAYDAYS) dates.push(before(dates[dates.length - 1]))

  const crews = profile.locations
    .map((l) => ({
      name: l.name,
      total: workers.filter((w) => w.location === l.name).length,
    }))
    .filter((c) => c.total > 0)
  const first = crews[0]?.name ?? ""
  const second = crews[1]?.name ?? first

  const usualQuiet = total > 1 ? Math.max(1, Math.round(total * 0.16)) : 0

  const at = (i: number) => dates[Math.min(i, dates.length - 1)]
  // never dated in the future, whatever the schedule
  const after = (iso: string, days: number) => {
    const d = addDaysISO(iso, days)
    return d > today ? today : d
  }

  // each one answers a question asked on the payday it was raised (questionsFor
  // in questions.ts, counted from the oldest payday here): breaks every time,
  // pay on the second and fourth most recent, workspace on the second, safety
  // on the third, respect on the fifth
  const concerns: Concern[] = [
    {
      id: "meal-breaks",
      what: "Missed meal breaks",
      where: first,
      raised: at(0),
      addressedOn: addressed["meal-breaks"]?.on ?? (sampleAddressed ? today : null),
      did: "Premium pay added to the next check. Schedule reviewed with the crew lead.",
      next: "Add one hour of premium pay for each of them to the next check, then go over that day's schedule with the crew lead.",
    },
    {
      id: "overtime",
      what: "Overtime missing from one check",
      where: second,
      raised: at(1),
      // still open in the sample, so the dashboard has two concerns to work through
      addressedOn: addressed.overtime?.on ?? null,
      did: "Hours corrected and paid on the next check.",
      next: "Check that week's timesheet against the check, then pay the missing overtime on the next check.",
    },
    {
      id: "wash-station",
      what: "No soap or paper towels at the wash station",
      where: first,
      raised: at(1),
      addressedOn: after(at(1), 1),
      did: "Wash station restocked. It's now checked every morning.",
    },
    {
      id: "ladder",
      what: "Unsteady picking ladder",
      where: first,
      raised: at(2),
      addressedOn: after(at(2), 0),
      did: "Ladder taken out of use and replaced. Ladders are now checked at the start of each shift.",
    },
    {
      id: "respect",
      what: "A crew lead spoke disrespectfully to the crew",
      where: second,
      raised: at(4),
      addressedOn: after(at(4), 2),
      did: "Talked with the crew lead about how they speak to the crew. Checked in with the crew a week later.",
    },
    {
      id: "rest-break",
      what: "Afternoon rest break cut short",
      where: first,
      raised: at(5),
      addressedOn: after(at(5), 4),
      did: "Break times posted at the wash station and confirmed with the crew lead.",
    },
    {
      // a late reply to the latest check-in: the sample's newest concern, and
      // urgent (alerts.ts). Added last so the others keep who raised them.
      id: "forklift",
      what: "Forklift brakes slipping",
      where: second,
      raised: at(0),
      late: lateReply(at(0)),
      addressedOn: addressed.forklift?.on ?? null,
      did: "Forklift tagged out until the brakes were repaired.",
      next: "Tag the forklift out of use today and keep it out until the brakes are repaired. Tell the shed crew which equipment to use instead.",
    },
  ]

  const paydays = dates.map((iso, i) => {
    let quiet = Math.min(Math.max(usualQuiet + drift[i % drift.length], 0), Math.max(total - 1, 0))
    const answered = total - quiet
    const byLocation = crews.map((c) => ({ ...c, answered: c.total }))
    // take the quiet ones from each crew in turn, starting somewhere different each payday
    for (let k = i; quiet > 0 && byLocation.some((c) => c.answered > 0); k++) {
      const crew = byLocation[k % byLocation.length]
      if (crew.answered > 0) {
        crew.answered--
        quiet--
      }
    }
    return {
      iso,
      total,
      answered,
      concerns: concerns.filter((c) => c.raised === iso).length,
      byLocation,
    }
  })

  return { paydays, concerns }
}
