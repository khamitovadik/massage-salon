import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { getAuth } from './store/auth'
import LandingPage from './pages/LandingPage'

const Layout = lazy(() => import('./components/Layout'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage'))
const NewAppointmentPage = lazy(() => import('./pages/NewAppointmentPage'))
const SubscriptionsPage = lazy(() => import('./pages/SubscriptionsPage'))
const ServicesPage = lazy(() => import('./pages/ServicesPage'))
const EmployeesPage = lazy(() => import('./pages/EmployeesPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const SchedulePage = lazy(() => import('./pages/SchedulePage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const ReviewsPage = lazy(() => import('./pages/ReviewsPage'))
const BroadcastPage = lazy(() => import('./pages/BroadcastPage'))
const UsersPage = lazy(() => import('./pages/UsersPage'))
const BranchesPage = lazy(() => import('./pages/BranchesPage'))

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { token } = getAuth()
  return token ? <>{children}</> : <Navigate to="/welcome" replace />
}

export default function App() {
  return (
    // Кабинет грузится отдельно: гость на странице салона не качает весь код админки
    <Suspense fallback={null}>
    <Routes>
      <Route path="/welcome" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/" element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<DashboardPage />} />
        <Route path="appointments" element={<AppointmentsPage />} />
        <Route path="appointments/new" element={<NewAppointmentPage />} />
        <Route path="subscriptions" element={<SubscriptionsPage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="employees" element={<EmployeesPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="schedule" element={<SchedulePage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="reviews" element={<ReviewsPage />} />
        <Route path="broadcast" element={<BroadcastPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="branches" element={<BranchesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  )
}
