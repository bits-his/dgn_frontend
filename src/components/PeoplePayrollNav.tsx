import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'

const links = [
  { to: '/staff', label: 'Staff' },
  { to: '/operators', label: 'Operators' },
  { to: '/attendance', label: 'Attendance' },
  { to: '/attendance/check-in', label: 'Check-in' },
  { to: '/staff-loans', label: 'Loans' },
  { to: '/payroll', label: 'Payroll' },
]

export function PeoplePayrollNav() {
  return (
    <nav
      aria-label="People and payroll"
      className="mb-3 flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
    >
      {links.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/attendance'}
          className={({ isActive }) =>
            cn(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              isActive
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:bg-white/70 hover:text-slate-900',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}
