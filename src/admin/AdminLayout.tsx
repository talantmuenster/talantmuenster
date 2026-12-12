// Admin Dashboard Layout — premium dark sidebar, light content area

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarDays,
  BookOpen,
  FileText,
  Newspaper,
  Palette,
  Users,
  UserRound,
  Settings,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  ExternalLink,
  AlertTriangle,
  type LucideIcon,
} from 'lucide-react';
import { useIdleTimer } from '@/hooks/useIdleTimer';

interface NavItem {
  label: string;
  icon: LucideIcon;
  href: string;
}

const navGroups: { title: string; items: NavItem[] }[] = [
  {
    title: 'Обзор',
    items: [{ label: 'Панель управления', icon: LayoutDashboard, href: '/admin' }],
  },
  {
    title: 'Контент',
    items: [
      { label: 'Программы', icon: BookOpen, href: '/admin/programs' },
      { label: 'Мероприятия', icon: CalendarDays, href: '/admin/events' },
      { label: 'Новости', icon: Newspaper, href: '/admin/news' },
      { label: 'Проекты', icon: Palette, href: '/admin/projects' },
      { label: 'Документы', icon: FileText, href: '/admin/documents' },
    ],
  },
  {
    title: 'Люди',
    items: [
      { label: 'Команда', icon: Users, href: '/admin/team' },
      { label: 'Клиенты', icon: UserRound, href: '/admin/clients' },
    ],
  },
  {
    title: 'Система',
    items: [{ label: 'Настройки', icon: Settings, href: '/admin/settings' }],
  },
];

const allItems = navGroups.flatMap((g) => g.items);

async function logout() {
  try {
    await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' });
  } catch (err) {
    console.error('Logout failed', err);
  } finally {
    window.location.href = '/login';
  }
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showIdleWarning, setShowIdleWarning] = useState(false);
  const pathname = usePathname();

  // Warning at 9 minutes (1 minute before logout)
  useIdleTimer({
    timeout: 9 * 60 * 1000,
    onIdle: () => setShowIdleWarning(true),
    enabled: true,
  });

  // Auto-logout after 10 minutes of inactivity
  useIdleTimer({
    timeout: 10 * 60 * 1000,
    onIdle: logout,
    enabled: true,
  });

  // Reset warning on any activity
  useEffect(() => {
    const handleActivity = () => {
      if (showIdleWarning) setShowIdleWarning(false);
    };
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
    events.forEach((event) => window.addEventListener(event, handleActivity));
    return () => events.forEach((event) => window.removeEventListener(event, handleActivity));
  }, [showIdleWarning]);

  // Close mobile drawer on navigation
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(href + '/');

  const current = allItems.find((i) => isActive(i.href));

  const sidebar = (isMobile: boolean) => {
    const narrow = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col bg-gradient-to-b from-[#0A102C] via-[#0F1840] to-[#16235D] text-white">
        {/* Brand */}
        <div className={`flex items-center ${narrow ? 'justify-center px-3' : 'justify-between px-6'} h-20 border-b border-white/10`}>
          {narrow ? (
            <span className="font-serif text-[22px] leading-none tracking-wide text-[#E9C891]">T</span>
          ) : (
            <div>
              <div className="font-serif text-[22px] leading-none tracking-[0.08em] text-white">
                Talant <span className="text-[#E9C891]">e.V.</span>
              </div>
              <div className="mt-2 text-[10px] uppercase leading-none tracking-[0.3em] text-white/40">
                Администрирование
              </div>
            </div>
          )}
          {isMobile && (
            <button
              onClick={() => setMobileOpen(false)}
              className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white"
              aria-label="Закрыть меню"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-6">
          {navGroups.map((group) => (
            <div key={group.title} className="mb-6 last:mb-0">
              {!narrow && (
                <div className="mb-2 px-3 text-[10px] font-medium uppercase leading-none tracking-[0.25em] text-white/35">
                  {group.title}
                </div>
              )}
              <div className="flex flex-col gap-1">
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={narrow ? item.label : undefined}
                      className={`group relative flex items-center gap-3 rounded-sm px-3 py-2.5 text-[14px] leading-5 transition-all duration-200 ${
                        narrow ? 'justify-center' : ''
                      } ${
                        active
                          ? 'bg-white/[0.08] text-white shadow-[inset_0_0_0_1px_rgba(233,200,145,0.25)]'
                          : 'text-white/60 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[#E9C891]" />
                      )}
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-[#E9C891]' : 'text-white/50 group-hover:text-white/80'}`}
                        strokeWidth={1.6}
                      />
                      {!narrow && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="border-t border-white/10 p-3">
          <button
            onClick={logout}
            className={`flex w-full items-center gap-3 rounded-sm px-3 py-2.5 text-[14px] leading-5 text-white/60 transition hover:bg-white/[0.05] hover:text-white ${
              narrow ? 'justify-center' : ''
            }`}
            title={narrow ? 'Выход' : undefined}
          >
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.6} />
            {!narrow && 'Выйти'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-[#F7F6F2] font-sans text-[#16235D] antialiased">
      {/* Idle warning */}
      {showIdleWarning && (
        <div className="fixed inset-x-0 top-0 z-[9999] flex items-center justify-center gap-3 border-b border-amber-300 bg-amber-50 px-6 py-3 shadow-sm">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <span className="text-[14px] font-medium leading-5 text-amber-900">
            Вы неактивны. Автоматический выход через 1 минуту.
          </span>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-300 lg:block ${collapsed ? 'w-[76px]' : 'w-[272px]'}`}
      >
        {sidebar(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#0A102C]/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] shadow-2xl">{sidebar(true)}</aside>
        </div>
      )}

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-20 shrink-0 items-center justify-between gap-4 border-b border-[#16235D]/[0.07] bg-white/70 px-4 backdrop-blur md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-full p-2 text-[#16235D]/70 hover:bg-[#16235D]/5 lg:hidden"
              aria-label="Открыть меню"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="hidden rounded-full p-2 text-[#16235D]/50 hover:bg-[#16235D]/5 hover:text-[#16235D] lg:block"
              aria-label="Свернуть меню"
            >
              {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <div className="text-[11px] uppercase leading-none tracking-[0.25em] text-[#16235D]/40">Talant e.V.</div>
              <div className="mt-1.5 truncate font-serif text-[20px] leading-6 text-[#0A102C]">
                {current?.label ?? 'Администрирование'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-2 rounded-full border border-[#16235D]/10 bg-white px-4 py-2 text-[13px] font-medium leading-5 text-[#16235D] transition hover:border-[#16235D]/25 hover:shadow-sm sm:flex"
            >
              Открыть сайт
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#16235D] to-[#0A102C] font-serif text-[15px] text-[#E9C891] ring-2 ring-[#E9C891]/30">
              A
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto">
          <div className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8 md:py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
