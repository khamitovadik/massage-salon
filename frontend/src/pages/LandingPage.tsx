import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, CalendarCheck, Clock, Hand, Instagram, Leaf, MapPin, Phone, Sparkles, Star, Tag, Users,
} from 'lucide-react'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import { getAuth } from '../store/auth'
import type { Branch, SalonService } from '../types'

interface PublicSettings {
  name?: string
  address?: string
  phone?: string
  email?: string
  description?: string
  instagramUrl?: string
  workingHours?: string
}

// Базовый адрес API без axios: лендинг не тянет клиент кабинета и его перехватчик 401
const API_BASE = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api'

// Запасные данные: бэкенд на Render может «спать», а гость должен сразу видеть цены и рабочий WhatsApp.
// Обновлять, когда меняются цены или телефон. Живые данные из API их заменяют.
const FALLBACK_SETTINGS: PublicSettings = {
  phone: '+7 747 364 13 96',
  workingHours: 'Ежедневно 11:00–23:00',
}
const FALLBACK_SERVICES: SalonService[] = [
  { id: 0, name: 'Шейно-воротниковая зона и голова', description: 'Снимает нагрузку с шеи и улучшает кровоснабжение головы', price: 5500, durationMinutes: 25, active: true },
  { id: 0, name: 'Массаж спины', description: 'При болях в пояснице или между лопатками', price: 7000, durationMinutes: 30, active: true },
  { id: 0, name: 'Нижняя часть', description: 'Ноги и стопы: при болях в коленях и для кровообращения', price: 8000, durationMinutes: 30, active: true },
  { id: 0, name: 'Верхняя часть', description: 'Спина, шея, голова и руки: снимает напряжение', price: 11000, durationMinutes: 40, active: true },
  { id: 0, name: 'Общий массаж: задняя часть', description: 'Спина, шея, голова, руки, ноги и стопы: снимает зажимы', price: 18000, durationMinutes: 60, active: true },
  { id: 0, name: 'Общий массаж всего тела', description: 'Задняя часть тела, живот и грудной отдел', price: 22000, durationMinutes: 90, active: true },
]

const DEFAULT_DESCRIPTION =
  'Массаж спины, шеи и всего тела — от 25 минут до полутора часов. ' +
  'Подберём программу под ваше самочувствие и цель.'

const BENEFITS = [
  { icon: Hand, title: 'Опытные мастера', text: 'Спросим о самочувствии и подстроим технику и нажим под вас' },
  { icon: Leaf, title: 'Натуральные масла', text: 'Гипоаллергенная косметика и чистое бельё для каждого гостя' },
  { icon: Sparkles, title: 'Атмосфера покоя', text: 'Тёплые кабинеты, мягкий свет и спокойная музыка' },
  { icon: Users, title: 'Абонементы', text: 'Курс массажа выгоднее разовых визитов' },
]

// Рейтинг из карточки 2ГИС — обновлять вручную, когда меняется (проверено 21.12.2026)
const RATING = { score: '5.0', reviews: 99, url: 'https://2gis.kz/almaty/firm/70000001094543090/tab/reviews' }
const MAP_URL = 'https://2gis.kz/almaty/firm/70000001094543090'

// Фото с Unsplash (бесплатная лицензия, можно без указания автора). Заменить на фото салона, когда будут.
const PHOTO = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=72`
const HERO_PHOTO = '1600334129128-685c5582fd35' // unsplash.com/photos/SMwCQZWayj0
const ABOUT_PHOTO = '1745327883508-b6cd32e5dde5' // unsplash.com/photos/7yeqemd-p90

const STEPS = [
  { title: 'Выберите массаж', text: 'Цены и длительность указаны сразу. Сомневаетесь — напишите, подскажем.' },
  { title: 'Выберите время', text: 'Напишите в WhatsApp или запишитесь онлайн: регистрация займёт минуту.' },
  { title: 'Приходите отдыхать', text: 'Кабинет будет готов к вашему приходу, а вы просто расслабьтесь.' },
]

function readCache<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

// Публичный запрос с повторами: пока Render просыпается, первые попытки могут не дойти
async function fetchPublic<T>(path: string, tries = 4): Promise<T | null> {
  for (let i = 0; i < tries; i++) {
    try {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 9000)
      const res = await fetch(`${API_BASE}${path}`, { signal: ctrl.signal })
      clearTimeout(timer)
      if (res.ok) return (await res.json()) as T
    } catch { /* повторим */ }
    await new Promise(r => setTimeout(r, 1500 * 2 ** i))
  }
  return null
}

const formatPrice = (n: number) => `${Number(n).toLocaleString('ru-RU')} ₸`

function WhatsAppIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.88-.79-1.48-1.76-1.66-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.5h-.01a9.43 9.43 0 0 1-4.81-1.32l-.35-.2-3.57.93.96-3.48-.23-.36a9.42 9.42 0 0 1-1.44-5.02c0-5.2 4.24-9.44 9.46-9.44a9.4 9.4 0 0 1 6.68 2.77 9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.45 9.44m8.04-17.48A11.3 11.3 0 0 0 12.05.7C5.78.7.68 5.8.68 12.06c0 2 .52 3.96 1.52 5.68L.58 23.3l5.69-1.49a11.33 11.33 0 0 0 5.43 1.38h.01c6.26 0 11.36-5.1 11.36-11.36 0-3.04-1.18-5.89-3.32-8.04" />
    </svg>
  )
}

export default function LandingPage() {
  const [settings, setSettings] = useState<PublicSettings>(() => readCache('l:settings', FALLBACK_SETTINGS))
  const [services, setServices] = useState<SalonService[]>(() => readCache('l:services', FALLBACK_SERVICES))
  // Филиалы: пока точка одна, сайт выглядит как раньше; со второй — карточки адресов
  const [branches, setBranches] = useState<Branch[]>(() => readCache('l:branches', []))
  const [heroOut, setHeroOut] = useState(false)
  const [contactsIn, setContactsIn] = useState(false)
  const heroCtaRef = useRef<HTMLDivElement>(null)
  const contactsRef = useRef<HTMLElement>(null)
  const { token } = getAuth()

  // Нижняя панель на телефоне: видна, когда кнопки первого экрана ушли, и прячется у блока контактов
  useEffect(() => {
    const ios: IntersectionObserver[] = []
    if (heroCtaRef.current) {
      const io = new IntersectionObserver(([e]) => setHeroOut(!e.isIntersecting))
      io.observe(heroCtaRef.current)
      ios.push(io)
    }
    if (contactsRef.current) {
      const io = new IntersectionObserver(([e]) => setContactsIn(e.isIntersecting), { threshold: 0.15 })
      io.observe(contactsRef.current)
      ios.push(io)
    }
    return () => ios.forEach(io => io.disconnect())
  }, [])

  useEffect(() => {
    fetchPublic<PublicSettings>('/settings').then(s => {
      if (!s) return
      const merged = { ...FALLBACK_SETTINGS, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v)) }
      setSettings(merged)
      try { localStorage.setItem('l:settings', JSON.stringify(merged)) } catch { /* приватный режим */ }
    })
    fetchPublic<SalonService[]>('/services').then(s => {
      if (!s || !s.length) return
      const sorted = [...s].sort((a, b) => Number(a.price) - Number(b.price))
      setServices(sorted)
      try { localStorage.setItem('l:services', JSON.stringify(sorted)) } catch { /* приватный режим */ }
    })
    fetchPublic<Branch[]>('/branches', 2).then(b => {
      if (!b) return
      const active = b.filter(x => x.active !== false)
      setBranches(active)
      try { localStorage.setItem('l:branches', JSON.stringify(active)) } catch { /* приватный режим */ }
    })
  }, [])

  const showDock = heroOut && !contactsIn

  // wa.me требует международный формат: 8 777… → 7 777…
  const phoneDigits = (settings.phone || '').replace(/\D/g, '').replace(/^8(\d{10})$/, '7$1')
  const waLink = (text: string) => phoneDigits ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}` : null
  const whatsappUrl = waLink('Здравствуйте! Хочу записаться на массаж.')
  const waForService = (s: SalonService) =>
    waLink(`Здравствуйте! Хочу записаться: «${s.name}», ${s.durationMinutes} мин, ${formatPrice(s.price)}. Подскажите свободное время?`)

  // Гость после входа сразу попадает в запись, с выбранной услугой
  const bookPath = (serviceId?: number) => `/appointments/new${serviceId ? `?service=${serviceId}` : ''}`
  const bookUrl = (serviceId?: number) =>
    token ? bookPath(serviceId) : `/login?next=${encodeURIComponent(bookPath(serviceId))}`

  const hours = settings.workingHours || FALLBACK_SETTINGS.workingHours!
  const multiBranch = branches.length > 1
  const digitsOf = (p?: string | null) => (p || '').replace(/\D/g, '').replace(/^8(\d{10})$/, '7$1')
  const branchBookUrl = (b: Branch) => {
    const path = `/appointments/new?branch=${b.id}`
    return token ? path : `/login?next=${encodeURIComponent(path)}`
  }
  const branchesLabel = (n: number) =>
    `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'филиал' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'филиала' : 'филиалов'} в Алматы`
  const minPrice = services.length ? Math.min(...services.map(s => Number(s.price))) : null

  const waButton = (label: string, extraClass = '') =>
    whatsappUrl && (
      <a className={`l-btn l-btn-wa ${extraClass}`} href={whatsappUrl} target="_blank" rel="noopener noreferrer">
        <WhatsAppIcon /> {label}
      </a>
    )

  const ratingLabel = `Рейтинг ${RATING.score} из 5, ${RATING.reviews} отзывов в 2ГИС`

  return (
    <div className="landing">
      <a className="l-skip" href="#services">Перейти к ценам</a>
      <nav className="l-nav" aria-label="Основное меню">
        <div className="l-container l-nav-inner">
          <a href="#top" className="l-nav-brand"><Logo size={34} decorative /> Em.Del.Relaxx</a>
          <div className="l-nav-links">
            <a href="#services">Цены</a>
            <a href="#about">О салоне</a>
            <a href="#contacts">Контакты</a>
          </div>
          <div className="l-nav-actions">
            {phoneDigits && (
              <a className="l-theme l-nav-call" href={`tel:+${phoneDigits}`} aria-label={`Позвонить: ${settings.phone}`}>
                <Phone size={17} strokeWidth={1.75} />
              </a>
            )}
            <ThemeToggle className="l-theme" />
            <Link className="l-btn l-btn-ghost l-btn-sm" to={token ? '/' : '/login'}>
              {token ? 'Кабинет' : 'Войти'}
            </Link>
          </div>
        </div>
      </nav>

      <main>
        <header className="l-hero" id="top">
          <div className="l-container l-hero-grid">
            <div className="l-hero-copy">
              <span className="l-eyebrow l-rise">Массажный салон · Алматы</span>
              <h1 className="l-display l-rise">
                Час тишины<br />и <em>заботы о себе</em>
              </h1>
              <p className="l-hero-lead l-rise">{settings.description || DEFAULT_DESCRIPTION}</p>

              {/* На телефоне фото и рейтинг идут между текстом и кнопками */}
              <div className="l-duo l-rise">
                <img src={PHOTO(HERO_PHOTO, 560)} alt="" width={280} height={200} loading="lazy" decoding="async" />
                <a className="l-rating" href={RATING.url} target="_blank" rel="noopener noreferrer" aria-label={ratingLabel}>
                  <span className="l-stars" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <Star key={i} size={13} fill="currentColor" strokeWidth={0} />)}</span>
                  <b>{RATING.score}</b>
                  <small>{RATING.reviews} отзывов<br />в 2ГИС</small>
                </a>
              </div>

              <div className="l-hero-cta l-rise" ref={heroCtaRef}>
                {waButton('Записаться в WhatsApp', 'is-primary-wa')}
                <Link className="l-btn l-btn-primary" to={bookUrl()}>
                  <CalendarCheck size={18} /> Онлайн-запись
                </Link>
              </div>
              <ul className="l-hero-facts l-rise">
                <li><Clock size={16} aria-hidden="true" /> {hours}</li>
                {minPrice && <li><Tag size={16} aria-hidden="true" /> <a href="#services">Массаж от {formatPrice(minPrice)}</a></li>}
                <li>
                  <MapPin size={16} aria-hidden="true" />
                  {multiBranch
                    ? <a href="#contacts">{branchesLabel(branches.length)}</a>
                    : settings.address
                      ? settings.address
                      : <a href={MAP_URL} target="_blank" rel="noopener noreferrer">Как добраться — 2ГИС</a>}
                </li>
              </ul>
            </div>

            <div className="l-hero-visual">
              <img
                className="l-hero-photo"
                src={PHOTO(HERO_PHOTO, 1100)}
                srcSet={`${PHOTO(HERO_PHOTO, 700)} 700w, ${PHOTO(HERO_PHOTO, 1100)} 1100w, ${PHOTO(HERO_PHOTO, 1500)} 1500w`}
                sizes="(max-width: 960px) 480px, 45vw"
                alt="Спокойный массаж спины"
                width={520} height={540} loading="lazy" decoding="async"
              />
              <a className="l-float l-float-top" href={RATING.url} target="_blank" rel="noopener noreferrer" aria-label={ratingLabel}>
                <span className="l-float-icon" aria-hidden="true"><Star size={18} fill="currentColor" strokeWidth={0} /></span>
                <div><strong>{RATING.score} в 2ГИС</strong><small>{RATING.reviews} отзывов гостей</small></div>
              </a>
              <div className="l-float l-float-bottom">
                <span className="l-float-icon is-warm" aria-hidden="true"><Clock size={18} /></span>
                <div><strong>{hours}</strong><small>{minPrice ? `массаж от ${formatPrice(minPrice)}` : 'без выходных'}</small></div>
              </div>
            </div>
          </div>
        </header>

        <section className="l-section l-section-tint" id="services" aria-labelledby="services-title">
          <div className="l-container">
            <div className="l-section-head is-center">
              <span className="l-eyebrow">Услуги и цены</span>
              <h2 className="l-h2" id="services-title">Меню массажа</h2>
              <p className="l-section-sub">Цена за сеанс. Не знаете, что выбрать, — напишите, подскажем.</p>
            </div>
            <ul className="l-menu">
              {services.map((s, i) => {
                const wa = waForService(s)
                return (
                  <li key={`${s.id}-${i}`} className="l-menu-row">
                    <div className="l-menu-main">
                      <div className="l-menu-line">
                        <h3>{s.name}</h3>
                        <span className="l-menu-dots" aria-hidden="true" />
                        <span className="l-menu-price">{formatPrice(s.price)}</span>
                      </div>
                      <p className="l-menu-meta">
                        <span className="l-menu-time">{s.durationMinutes} мин</span>
                        {s.description && <span>{s.description}</span>}
                      </p>
                    </div>
                    <div className="l-menu-actions">
                      <Link to={bookUrl(s.id || undefined)} className="l-menu-book">
                        Выбрать время <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                      {wa && (
                        <a className="l-menu-wa" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Записаться на «${s.name}» в WhatsApp`}>
                          <WhatsAppIcon size={18} />
                        </a>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        <section className="l-section" id="about" aria-labelledby="about-title">
          <div className="l-container">
            <div className="l-about">
              <div className="l-section-head">
                <span className="l-eyebrow">О салоне</span>
                <h2 className="l-h2" id="about-title">Забота о теле — <em>без суеты</em></h2>
                <p className="l-about-text">
                  Подберём массаж под ваше самочувствие: от лёгкого релакса до глубокой проработки спины.
                  Работаем каждый день до 23:00 — можно успеть после работы.
                </p>
              </div>
              <div className="l-about-visual">
                <img className="l-about-photo" src={PHOTO(ABOUT_PHOTO, 900)} alt="Мастер делает массаж спины" width={560} height={360} loading="lazy" decoding="async" />
              </div>
            </div>
            <div className="l-benefits">
              {BENEFITS.map(({ icon: Icon, title, text }) => (
                <div key={title} className="l-benefit">
                  <span className="l-benefit-icon" aria-hidden="true"><Icon size={22} strokeWidth={1.75} /></span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="l-section l-section-tight" aria-label="Отзывы">
          <div className="l-container">
            <a className="l-review-band" href={RATING.url} target="_blank" rel="noopener noreferrer">
              <span className="l-review-score">{RATING.score}</span>
              <span className="l-review-copy">
                <span className="l-stars" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <Star key={i} size={16} fill="currentColor" strokeWidth={0} />)}</span>
                <strong>{RATING.reviews} отзывов гостей в 2ГИС</strong>
                <small>Почитайте, что пишут после визита</small>
              </span>
              <span className="l-review-cta">Читать отзывы <ArrowRight size={16} aria-hidden="true" /></span>
            </a>
          </div>
        </section>

        <section className="l-section" aria-labelledby="steps-title">
          <div className="l-container">
            <div className="l-section-head">
              <span className="l-eyebrow">Как записаться</span>
              <h2 className="l-h2" id="steps-title">Три простых шага</h2>
            </div>
            <ol className="l-steps">
              {STEPS.map((s, i) => (
                <li key={s.title} className="l-step">
                  <span className="l-step-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="l-section" id="contacts" ref={contactsRef} aria-labelledby="contacts-title">
          <div className="l-container">
            <div className="l-cta">
              <div className="l-cta-copy">
                <span className="l-eyebrow is-light">Контакты</span>
                <h2 className="l-h2" id="contacts-title">Ждём вас в гости</h2>
                <p>Напишите нам — подскажем свободное время и подберём массаж.</p>
                <div className="l-hero-cta">
                  {waButton('Написать в WhatsApp', 'is-on-dark')}
                  <Link className="l-btn l-btn-light" to={bookUrl()}>
                    <CalendarCheck size={18} /> Онлайн-запись
                  </Link>
                </div>
              </div>
              <div className="l-cta-side">
              {multiBranch && (
                <div className="l-branches">
                  {branches.map(b => {
                    const d = digitsOf(b.phone)
                    return (
                      <article className="l-branch" key={b.id}>
                        <h3>{b.name}</h3>
                        {b.address && <p><MapPin size={16} aria-hidden="true" /> {b.address}</p>}
                        {b.workingHours && <p><Clock size={16} aria-hidden="true" /> {b.workingHours}</p>}
                        {b.phone && <p><Phone size={16} aria-hidden="true" /> <a href={`tel:+${d}`}>{b.phone}</a></p>}
                        <div className="l-branch-actions">
                          <Link className="l-btn l-btn-light" to={branchBookUrl(b)}>Записаться сюда</Link>
                          {b.mapUrl && <a className="l-btn l-btn-light" href={b.mapUrl} target="_blank" rel="noopener noreferrer">Маршрут в 2ГИС</a>}
                          {d && <a className="l-btn l-btn-light" href={`https://wa.me/${d}?text=${encodeURIComponent(`Здравствуйте! Хочу записаться в филиал «${b.name}».`)}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp филиала ${b.name}`}><WhatsAppIcon size={18} /> WhatsApp</a>}
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
              <div className="l-contacts">
                {multiBranch ? null : settings.address ? (
                  <div className="l-contact"><MapPin size={20} aria-hidden="true" /><div><small>Адрес</small>{settings.address}</div></div>
                ) : (
                  <a className="l-contact" href={MAP_URL} target="_blank" rel="noopener noreferrer">
                    <MapPin size={20} aria-hidden="true" /><div><small>Адрес</small>Маршрут в 2ГИС</div>
                  </a>
                )}
                {!multiBranch && <div className="l-contact"><Clock size={20} aria-hidden="true" /><div><small>Часы работы</small>{hours}</div></div>}
                {phoneDigits && (
                  <a className="l-contact" href={`tel:+${phoneDigits}`}>
                    <Phone size={20} aria-hidden="true" /><div><small>Телефон</small>{settings.phone}</div>
                  </a>
                )}
                {settings.instagramUrl && (
                  <a className="l-contact" href={settings.instagramUrl} target="_blank" rel="noopener noreferrer">
                    <Instagram size={20} aria-hidden="true" /><div><small>Instagram</small>Наши работы и акции</div>
                  </a>
                )}
              </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="l-footer">
        <div className="l-container l-footer-inner">
          <span className="l-nav-brand"><Logo size={28} decorative /> Em.Del.Relaxx</span>
          <span>© {new Date().getFullYear()} · Массажный салон в Алматы</span>
          <span className="l-credit">
            Сайт создан <a href="https://khamitovadik.github.io" target="_blank" rel="noopener noreferrer"><b>AYI Digital</b></a> · <a href="tel:+77000508690">+7 700 050 86 90</a>
          </span>
        </div>
      </footer>

      <div className={`l-dock${showDock ? ' is-visible' : ''}`} aria-hidden={!showDock}>
        <Link className="l-btn l-btn-primary" to={bookUrl()} tabIndex={showDock ? 0 : -1}>Записаться <ArrowRight size={18} /></Link>
        {whatsappUrl && (
          <a className="l-dock-wa" href={whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label="Написать в WhatsApp" tabIndex={showDock ? 0 : -1}>
            <WhatsAppIcon size={24} />
          </a>
        )}
        {phoneDigits && (
          <a className="l-dock-call" href={`tel:+${phoneDigits}`} aria-label="Позвонить" tabIndex={showDock ? 0 : -1}><Phone size={22} /></a>
        )}
      </div>
    </div>
  )
}
