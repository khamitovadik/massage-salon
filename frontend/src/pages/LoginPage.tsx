import { useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { login } from '../api/auth'
import { saveAuth } from '../store/auth'
import AuthLayout from '../components/AuthLayout'
import { safeNext } from '../utils/next'

export default function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const nextQuery = next !== '/' ? `?next=${encodeURIComponent(next)}` : ''
  const [form, setForm] = useState({ email: '', password: '' })
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const data = await login(form)
      saveAuth(data)
      navigate(next, { replace: true })
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Неверный email или пароль')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout title="С возвращением" subtitle={next.startsWith('/appointments') ? 'Войдите или создайте аккаунт — и сразу выберите время' : 'Войдите, чтобы записаться и видеть свои визиты'}>
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label className="label">Email</label>
          <input
            className="input"
            type="email"
            value={form.email}
            onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            placeholder="Ваш email"
            required
          />
        </div>
        <div className="field">
          <label className="label">Пароль</label>
          <input
            className="input"
            type="password"
            value={form.password}
            onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
            placeholder="Ваш пароль"
            required
          />
        </div>
        <button className="btn btn-primary w-full" type="submit" disabled={loading}>
          {loading ? 'Вход...' : 'Войти'}
        </button>
      </form>

      <p className="auth-links">
        Нет аккаунта? <Link to={`/register${nextQuery}`}>Зарегистрироваться</Link>
      </p>
    </AuthLayout>
  )
}
