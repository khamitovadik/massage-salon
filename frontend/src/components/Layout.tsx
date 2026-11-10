import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, Building2, CalendarClock, CalendarDays, ChartLine, ChevronDown, ChevronRight, ChevronsUpDown,
  CircleHelp, ContactRound, Home, LayoutGrid, LogOut, Menu, Plus, Send, SlidersHorizontal, Sparkles, Star,
  Ticket, Users, X, type LucideIcon,
} from 'lucide-react'
import { clearAuth, getAuth, isAdmin } from '../store/auth'
import { getCurrentBranchId, setCurrentBranchId } from '../store/branch'
import { useManagedBranches } from '../store/useBranches'
import type { Role } from '../types'
import Logo from './Logo'
import ThemeToggle from './ThemeToggle'

interface NavItem { to: string; label: string; icon: LucideIcon; exact?: boolean; adminOnly?: boolean }

const NAV: NavItem[] = [
  { to: '/', label: 'Главная', icon: Home, exact: true },
  { to: '/appointments', label: 'Записи', icon: CalendarDays },
  { to: '/subscriptions', label: 'Абонементы', icon: Ticket },
  { to: '/services', label: 'Услуги', icon: Sparkles },
  { to: '/schedule', label: 'Расписание', icon: CalendarClock },
  { to: '/reviews', label: 'Отзывы', icon: Star },
  { to: '/branches', label: 'Филиалы', icon: Building2, adminOnly: true },
  { to: '/employees', label: 'Сотрудники', icon: Users, adminOnly: true },
  { to: '/users', label: 'Пользователи', icon: ContactRound, adminOnly: true },
  { to: '/analytics', label: 'Аналитика', icon: ChartLine, adminOnly: true },
  { to: '/broadcast', label: 'Рассылка', icon: Send, adminOnly: true },
  { to: '/settings', label: 'Настройки', icon: SlidersHorizontal, adminOnly: true },
]

const ROLE_LABEL: Record<Role, string> = {
  OWNER: 'Владелец салона',
  ADMIN: 'Руководитель филиала',
  EMPLOYEE: 'Сотрудник',
  CLIENT: 'Клиент',
}

function initials(name?: string) {
  if (!name) return '?'
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

export default function Layout() {
  const { user } = getAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState<'top' | 'side' | null>(null)

  useEffect(() => { setOpen(false); setMenu(null) }, [pathname])

  useEffect(() => {
    if (!menu) return
    const close = (e: MouseEvent) => {
      if (!(e.target as Element).closest('.user-menu-anchor')) setMenu(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menu])

  function logout() {
    clearAuth()
    navigate('/login')
  }

  const admin = isAdmin(user?.role)
  const branches = useManagedBranches(admin)
  const branchId = getCurrentBranchId()

  // Выбранный филиал закрыли или руководителя от него открепили — сбрасываем на «все»
  useEffect(() => {
    if (branchId && branches.length && !branches.some(b => b.id === branchId)) {
      setCurrentBranchId(null)
      window.location.reload()
    }
  }, [branches, branchId])

  function switchBranch(value: string) {
    setCurrentBranchId(value ? Number(value) : null)
    // Все разделы берут филиал из запросов — проще всего перезагрузить текущую страницу
    window.location.reload()
  }

  const branchSwitch = admin && branches.length > 1 && (
    <select className="branch-switch" value={branchId ?? ''} onChange={e => switchBranch(e.target.value)}
      aria-label="Филиал" title="Показывать данные филиала">
      <option value="">{user?.role === 'OWNER' ? 'Все филиалы' : 'Все мои филиалы'}</option>
      {branches.map(b => <option key={b.id} value={b.id}>{b.name}{b.active ? '' : ' (закрыт)'}</option>)}
    </select>
  )

  const navItems = NAV.filter(n => !n.adminOnly || admin)
  const current = [...NAV].sort((a, b) => b.to.length - a.to.length)
    .find(n => n.exact ? pathname === n.to : pathname.startsWith(n.to))
  const roleLabel = user?.role ? ROLE_LABEL[user.role] : ''

  const dropdown = (
    <div className="user-menu">
      <div className="user-menu-head">
        <div className="user-menu-name">{user?.name}</div>
        <div className="user-menu-email">{user?.email}</div>
      </div>
      <button className="user-menu-item" onClick={logout}>
        <LogOut size={16} /> Выйти
      </button>
    </div>
  )

  return (
    <div className="app-shell">
      {open && <div className="sidebar-backdrop" onClick={() => setOpen(false)} />}

      <aside className={`sidebar${open ? ' is-open' : ''}`}>
        <div className="sidebar-brand">
          <Logo size={36} />
          <div>
            <div className="sidebar-brand-name">Em.Del.Relaxx</div>
            <div className="sidebar-brand-sub">Управление салоном</div>
          </div>
          <button className="icon-btn sidebar-close" onClick={() => setOpen(false)} aria-label="Закрыть меню">
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-section">Рабочее пространство</div>
        <nav className="sidebar-nav">
          {navItems.map(({ to, label, icon: Icon, exact }) => (
            <NavLink key={to} to={to} end={exact} className="nav-item">
              <Icon size={17} strokeWidth={1.75} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button className="nav-item" onClick={() => toast('По вопросам работы системы: AYI Digital, +7 700 050 86 90')}>
            <CircleHelp size={17} strokeWidth={1.75} />
            Помощь и поддержка
          </button>
          <div className="sidebar-credit">
            Сайт создан <a href="https://khamitovadik.github.io" target="_blank" rel="noopener noreferrer">AYI Digital</a> · <a href="tel:+77000508690">+7 700 050 86 90</a>
          </div>
          <div className="user-menu-anchor">
            <button className="sidebar-user" onClick={() => setMenu(m => m === 'side' ? null : 'side')}>
              <span className="avatar">{initials(user?.name)}</span>
              <span className="sidebar-user-text">
                <span className="sidebar-user-name">{user?.name}</span>
                <span className="sidebar-user-role">{roleLabel}</span>
              </span>
              <ChevronsUpDown size={15} color="var(--text-muted)" />
            </button>
            {menu === 'side' && <div className="user-menu-pos-up">{dropdown}</div>}
          </div>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button className="icon-btn burger" onClick={() => setOpen(true)} aria-label="Открыть меню">
            <Menu size={20} />
          </button>
          <div className="breadcrumbs">
            <span>Управление салоном</span>
            <ChevronRight size={14} />
            <span className="breadcrumbs-current">{current?.label ?? 'Главная'}</span>
          </div>
          <div className="topbar-right">
            {branchSwitch}
            <ThemeToggle />
            <button className="icon-btn" aria-label="Уведомления"><Bell size={18} strokeWidth={1.75} /></button>
            <span className="topbar-divider" />
            <div className="user-menu-anchor">
              <button className="topbar-user" onClick={() => setMenu(m => m === 'top' ? null : 'top')}>
                <span className="avatar">{initials(user?.name)}</span>
                <span className="topbar-user-name">{roleLabel || user?.name}</span>
                <ChevronDown size={15} color="var(--text-muted)" />
              </button>
              {menu === 'top' && <div className="user-menu-pos-down">{dropdown}</div>}
            </div>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>

      {/* На телефоне — нижняя панель вкладок, остальные разделы в боковом меню через «Ещё» */}
      <nav className="tabbar" aria-label="Основные разделы">
        <NavLink to="/" end className="tab"><Home size={22} strokeWidth={1.75} /><span>Главная</span></NavLink>
        <NavLink to="/appointments" end className="tab"><CalendarDays size={22} strokeWidth={1.75} /><span>Записи</span></NavLink>
        <NavLink to="/appointments/new" className="tab tab-main" aria-label="Новая запись"><span className="tab-fab"><Plus size={26} /></span></NavLink>
        <NavLink to="/subscriptions" className="tab"><Ticket size={22} strokeWidth={1.75} /><span>Абонементы</span></NavLink>
        <button className={`tab${open ? ' active' : ''}`} onClick={() => setOpen(true)}>
          <LayoutGrid size={22} strokeWidth={1.75} /><span>Ещё</span>
        </button>
      </nav>
    </div>
  )
}
