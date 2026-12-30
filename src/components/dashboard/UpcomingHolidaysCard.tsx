import { CalendarDays } from 'lucide-react'

interface HolidayPreview {
  id: string
  name: string
  holidayDate: string
}

export function UpcomingHolidaysCard({ holidays }: { holidays: HolidayPreview[] }) {
  return (
    <section className="chrono-card space-y-3">
      <div className="flex items-center justify-between">
        <h2
          className="text-xs font-semibold uppercase tracking-wide"
          style={{ color: 'var(--ink-muted)' }}
        >
          Upcoming Holidays
        </h2>
        <CalendarDays className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
      </div>
      {holidays.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          No upcoming organization holidays scheduled.
        </p>
      ) : (
        <ul className="space-y-2">
          {holidays.map((holiday) => (
            <li key={holiday.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium" style={{ color: 'var(--ink)' }}>
                {holiday.name}
              </span>
              <span
                className="font-mono-tabular shrink-0 text-[11px]"
                style={{ color: 'var(--ink-muted)' }}
              >
                {holiday.holidayDate}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
