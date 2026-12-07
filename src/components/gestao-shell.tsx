'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight, CalendarDays, ChartNoAxesCombined, ChevronDown, Church, CircleHelp,
  ClipboardList, Clock3, LayoutDashboard, LogOut, Menu, Network, PanelTop, Radio,
  Settings2, ShieldCheck, Tags, Ticket, UserCog, UserRound, Users, Wallet, X,
} from 'lucide-react'
import { financeSections } from "@/lib/domain/finance"
import type { ResourceName } from '@/lib/domain/resources'
import { api, messageOf, type SessionUser } from './client-api'
import { Marca } from './marca'

const groups = [
  {
    title: 'Visão geral',
    links: [
      { href: '/', label: 'Painel geral', icon: LayoutDashboard },
      { href: '/membro', label: 'Área do Membro', icon: UserRound },
      { href: '/membro/cultos', label: 'Publicação de cultos', icon: CalendarDays },
      { href: '/conecta', label: 'Conecta ICSV', icon: Users },
      { href: '/radio', label: 'Rádio Web', icon: Radio },
      { href: '/agenda', label: 'Agenda e eventos', icon: CalendarDays, resource: 'eventos' },
    ],
  },
  {
    title: 'Pessoas e congregações',
    links: [
      { href: '/congregacoes', label: 'Congregações', icon: Church, resource: 'congregacoes' },
      { href: '/pessoas', label: 'Pessoas', icon: Users, resource: 'pessoas' },
      { href: '/ministerios', label: 'Ministérios', icon: Network, resource: 'ministerios' },
      { href: '/equipes', label: 'Equipes', icon: Users, resource: 'equipes' },
    ],
  },
  {
    title: 'Atividades',
    links: [
      { href: '/inscricoes', label: 'Inscrições', icon: Ticket, resource: 'inscricoes' },
      { href: '/servicos', label: 'Tipos de serviço', icon: Settings2, resource: 'servicos' },
      { href: '/escalas', label: 'Escalas', icon: Clock3, resource: 'escalas' },
      { href: '/projetos', label: 'Projetos', icon: PanelTop, resource: 'projetos' },
      { href: '/tarefas', label: 'Tarefas', icon: ClipboardList, resource: 'tarefas' },
    ],
  },
  {
    title: 'Formação e família',
    links: [
      { href: '/treinamentos', label: 'Treinamentos', icon: ClipboardList },
      { href: '/tutorial', label: 'Tutorial do Sistema', icon: CircleHelp },
      { href: '/kids', label: 'Espaço Kids', icon: Church },
      { href: '/kids/vinculos', label: 'Vínculos Kids', icon: ShieldCheck },
      { href: '/kids/turmas', label: 'Turmas Kids', icon: Users },
      { href: '/responsavel', label: 'Meus vínculos Kids', icon: Users },
    ],
  },
  {
    title: 'Financeiro',
    links: financeSections.map(({ slug, label }) => ({ href: `/financeiro/${slug}`, label, icon: Wallet })),
  },
  {
    title: 'Administração',
    links: [
      { href: '/radio/configuracao', label: 'Configuração da rádio', icon: Settings2 },
      { href: '/relatorios', label: 'Relatórios', icon: ChartNoAxesCombined },
      { href: '/usuarios', label: 'Usuários', icon: UserCog, resource: 'usuarios' },
      { href: '/perfis', label: 'Perfis de acesso', icon: ShieldCheck, resource: 'perfis' },
    ],
  },
] satisfies { title: string; links: { href: string; label: string; icon: typeof Church; resource?: ResourceName }[] }[]

const SessionContext = createContext<SessionUser | null>(null)

export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('Sessão indisponível')
  return session
}

export function GestaoShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [user, setUser] = useState<SessionUser | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [open, setOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const sidebar = useRef<HTMLElement>(null)
  const menuToggle = useRef<HTMLButtonElement>(null)
  const menuClose = useRef<HTMLButtonElement>(null)
  const main = useRef<HTMLElement>(null)
  const profileTrigger = useRef<HTMLButtonElement>(null)
  const menuFocusTarget = useRef<'toggle' | 'content' | 'brand' | null>(null)

  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", onPageShow);
    const channel = "BroadcastChannel" in window ? new BroadcastChannel("icsv-session") : null;
    if (channel) channel.onmessage = () => window.location.reload();
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      channel?.close();
    };
  }, []);

  const closeMenu = useCallback((target: typeof menuFocusTarget.current) => {
    menuFocusTarget.current = target
    setOpen(false)
  }, [])

  function navigateFromMenu() {
    if (open) closeMenu('content')
  }

  useEffect(() => {
    const controller = new AbortController()

    api<{ user: SessionUser | null; authenticated: boolean }>('/api/auth/session', { signal: controller.signal })
      .then(({ user: currentUser, authenticated }) => {
        if (!currentUser) router.replace(authenticated ? '/selecionar-perfil' : '/login')
        else setUser(currentUser)
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(messageOf(failure, 'Não foi possível verificar sua sessão.'))
      })

    return () => controller.abort()
  }, [attempt, router])

  useEffect(() => {
    if (!open) {
      const target = menuFocusTarget.current
      menuFocusTarget.current = null
      if (target === 'toggle') menuToggle.current?.focus({ preventScroll: true })
      if (target === 'content') main.current?.focus({ preventScroll: true })
      if (target === 'brand') sidebar.current?.querySelector<HTMLAnchorElement>('.sidebar-brand')?.focus()
      return
    }

    const mobile = window.matchMedia('(max-width: 980px)')
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    menuClose.current?.focus({ preventScroll: true })

    function onResize(event: MediaQueryListEvent) {
      if (event.matches) return
      const focusedLink = sidebar.current?.contains(document.activeElement) && document.activeElement !== menuClose.current
      closeMenu(focusedLink ? null : 'brand')
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeMenu('toggle')
      }

      if (event.key !== 'Tab') return
      const controls = sidebar.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)')
      const first = controls?.[0]
      const last = controls?.[controls.length - 1]
      if (!first || !last) return
      const active = document.activeElement
      if (!sidebar.current?.contains(active) || active === (event.shiftKey ? first : last)) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target.focus()
      }
    }

    mobile.addEventListener('change', onResize)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      mobile.removeEventListener('change', onResize)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = overflow
    }
  }, [closeMenu, open])

  useEffect(() => {
    if (!profileOpen) return
    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setProfileOpen(false)
        if (document.activeElement?.closest('.profile')) profileTrigger.current?.focus()
      }
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [profileOpen])

  async function signOut() {
    setLeaving(true)
    setLogoutError('')
    try {
      await api('/api/auth/logout', { method: 'POST' })
      router.replace('/login')
      router.refresh()
    } catch (failure) {
      setLogoutError(messageOf(failure, 'Não foi possível encerrar a sessão.'))
      setLeaving(false)
    }
  }

  if (!user) {
    return <div className="initial-state">
      <Marca />
      {error
        ? <><p role="alert">{error}</p><button className="btn btn-primary" onClick={() => { setError(''); setAttempt(attempt + 1) }}>Tentar novamente</button></>
        : <p role="status"><span className="spinner" /> Verificando acesso…</p>}
    </div>
  }

  const inActivities = pathname === '/eventos' || pathname.startsWith('/eventos/')
  const currentLink = groups.flatMap(({ links }) => [...links]).find(
    ({ href }) => href === pathname || (href === '/agenda' && inActivities),
  )
  const location = pathname === '/minha-conta' ? 'Minha conta' : currentLink?.label ?? 'Registros'
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')

  return (
    <SessionContext.Provider value={user}>
      <div className="gestao-shell">
        <a className="skip-link" href="#conteudo" inert={open}>Ir para o conteúdo</a>
        {open && <div className="sidebar-overlay" aria-hidden="true" onClick={() => closeMenu('toggle')} />}
        <aside ref={sidebar} className={`sidebar${open ? ' sidebar-open' : ''}`} id="menu-principal"
          role={open ? 'dialog' : undefined} aria-modal={open || undefined} aria-label={open ? 'Menu principal' : undefined}>
          <Link className="sidebar-brand" href={user.home} onNavigate={navigateFromMenu} aria-label="ICSV Gestão, painel geral"><Marca /></Link>
          <button ref={menuClose} className="icon-button sidebar-close" type="button" aria-label="Fechar menu" onClick={() => closeMenu('toggle')}><X size={20} /></button>
          <nav className="side-nav" aria-label="Navegação principal">
            <section><ul><li><Link href="/selecionar-perfil" onNavigate={navigateFromMenu}>
              <LayoutDashboard size={17} aria-hidden="true" />Central de módulos
            </Link></li></ul></section>
            {groups.map(({ title, links }) => {
              const allowed = links.filter((link) => {
                if (link.href.startsWith('/financeiro/')) return user.grants.includes('finance:manage')
                  || (link.href.endsWith('/relatorios') && ['finance:report', 'finance:review', 'finance:publish'].some((grant) => user.grants.includes(grant)))
                if (link.href === '/membro') return user.grants.includes('member:read')
                if (link.href === '/membro/cultos') return user.grants.includes('member:manage')
                if (link.href === '/conecta') return user.grants.some((grant) => grant === 'conecta:use' || grant === 'conecta:manage')
                if (link.href === '/radio') return user.grants.includes('radio:listen') || user.grants.includes('radio:manage')
                if (link.href === '/radio/configuracao') return user.grants.includes('radio:manage')
                if (link.href === '/kids/turmas') return user.grants.some((grant) => grant === 'kids:staff' || grant === 'kids:manage')
                if (link.href === '/relatorios') return user.canViewReports
                if (link.href === '/treinamentos') return user.grants.some((grant) => grant.startsWith('training:'))
                if (link.href === '/tutorial') return user.grants.includes('tutorial:read')
                if (link.href === '/kids') return user.grants.includes('kids:play')
                if (link.href === '/kids/vinculos') return user.grants.includes('kids:manage')
                if (link.href === '/responsavel') return user.grants.includes('kids:guardian') || user.grants.includes('communications:use') && !user.grants.includes('kids:play')
                if (link.href === '/' && user.home !== '/') return false
                return !('resource' in link) || !link.resource || user.permissions[link.resource]?.read
              })
              if (!allowed.length) return null
              return <section key={title}>
                <h2>{title}</h2>
                <ul>
                  {allowed.map(({ href, label, icon: Icon }) => {
                    const active = pathname === href || (href === '/agenda' && inActivities)
                    return <li key={href}><Link href={href} aria-current={active ? 'page' : undefined} onNavigate={navigateFromMenu}><Icon size={17} strokeWidth={1.8} />{label}</Link></li>
                  })}
                </ul>
              </section>
            })}
          </nav>
        </aside>
        <div className="work-area" inert={open}>
          <header className="topbar">
            <div className="topbar-left">
              <button ref={menuToggle} className="icon-button menu-toggle" type="button" aria-label="Abrir menu"
                aria-controls="menu-principal" aria-expanded={open} onClick={() => { setProfileOpen(false); setOpen(true) }}><Menu size={22} /></button>
              <Link href={user.home} className="topbar-mobile-brand" aria-label="ICSV Gestão"><Marca compacta /></Link>
              <span className="topbar-location"><span>Gestão</span><ArrowRight size={13} aria-hidden="true" /><strong>{location}</strong></span>
            </div>
            <div className="profile">
              <button ref={profileTrigger} className="profile-trigger" type="button" aria-label={`Menu da conta de ${user.name}`} aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}>
                <span className="avatar" aria-hidden="true">{initials || 'IC'}</span>
                <span className="profile-name">{user.name}<small>{user.role}</small></span>
                <ChevronDown className="profile-chevron" size={15} aria-hidden="true" />
              </button>
              {profileOpen && <div className="profile-popover">
                {user.email && <p>{user.email}</p>}
                <Link className="profile-action" href="/selecionar-perfil" onClick={() => setProfileOpen(false)}><ShieldCheck size={16} aria-hidden="true" />Trocar perfil</Link>
                {!user.grants.includes("kids:play") && <Link className="profile-action" href="/minha-conta" onClick={() => setProfileOpen(false)}><UserRound size={16} aria-hidden="true" />Minha conta</Link>}
                <button type="button" className="profile-action" disabled={leaving} onClick={signOut}><LogOut size={16} />{leaving ? 'Saindo…' : 'Sair'}</button>
                {logoutError && <p role="alert">{logoutError}</p>}
              </div>}
            </div>
          </header>
          <main ref={main} className="page-content" id="conteudo" tabIndex={-1}>{children}</main>
        </div>
      </div>
    </SessionContext.Provider>
  )
}

export function AccessDenied() {
  const user = useContext(SessionContext)
  return <div className="state-card">
    <CircleHelp size={28} aria-hidden="true" />
    <h1>Acesso restrito</h1>
    <p>Seu perfil não tem permissão para consultar este módulo.</p>
    <Link className="btn btn-secondary" href={user?.home ?? '/'}>Voltar ao início</Link>
  </div>
}
