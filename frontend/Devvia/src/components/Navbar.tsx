import React from 'react';
import { useTranslation } from 'react-i18next';
import { Language } from './Language';
import { Mode } from './Mode';
import { Icon } from './Icon';
import { Bell } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { notificationService } from '../services/appServices';

interface NavbarProps {
  isLoggedIn?: boolean;
  user?: any;
  onUserClick?: () => void;
}

/**
 * COMPONENTE: Navbar
 * 
 * Barra de navegación principal de la aplicación.
 * Refactorizado a componente funcional con useTranslation.
 */
export const Navbar: React.FC<NavbarProps> = ({ isLoggedIn, user, onUserClick }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!isLoggedIn) { setNotifications([]); return; }
    let live = true;
    const load = () => notificationService.getAll().then(data => { if (live) setNotifications(Array.isArray(data) ? data : []); }).catch(() => undefined);
    load();
    const timer = window.setInterval(load, 20000);
    return () => { live = false; window.clearInterval(timer); };
  }, [isLoggedIn]);
  const unreadCount = notifications.filter(item => !item.readAt).length;
  const openNotification = async (item: any) => {
    if (!item.readAt) {
      try { await notificationService.markRead(item._id); setNotifications(current => current.map(n => n._id === item._id ? { ...n, readAt: new Date().toISOString() } : n)); } catch { /* keep the notification visible if the request fails */ }
    }
    setOpen(false);
    if (item.conversation) navigate(`/chat?conversation=${item.conversation}`);
    else navigate('/chat');
  };

  return (
    <nav className="sticky top-0 z-50 w-full backdrop-blur-md bg-white/10 dark:bg-black/20 border-b border-white/20 px-4 py-3 flex items-center justify-between">
      {/* Logo y Navegación Principal */}
      <div className="flex items-center gap-4 md:gap-8">
        <a href="/" className="font-logo text-2xl font-bold bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent">
          Devvia
        </a>
        
        {/* Desktop Navigation */}
        <div className="hidden lg:flex items-center gap-6">
          <a href="/catalog" className="font-headings flex items-center gap-2 hover:text-blue-400 transition-colors">
            <Icon name="layout-grid" size={18} /> {t('NAV.CATALOG')}
          </a>
          <a href="/forum" className="font-headings flex items-center gap-2 hover:text-blue-400 transition-colors">
            <Icon name="message-square" size={18} /> {t('NAV.COMMUNITY')}
          </a>
          <a href="/portal" className="font-headings flex items-center gap-2 hover:text-blue-400 transition-colors">
            <Icon name="briefcase" size={18} /> {t('NAV.PORTAL')}
          </a>
        </div>

        {/* Mobile quick links */}
        <div className="flex lg:hidden items-center gap-4 opacity-70">
          <a href="/catalog" title={t('NAV.CATALOG')}><Icon name="layout-grid" size={20} /></a>
          <a href="/forum" title={t('NAV.COMMUNITY')}><Icon name="message-square" size={20} /></a>
          <a href="/portal" title={t('NAV.PORTAL')}><Icon name="briefcase" size={20} /></a>
        </div>
      </div>

      {/* Herramientas (Idioma, Modo) y Usuario */}
      <div className="flex items-center gap-2 md:gap-4">
        <Language />
        <Mode />
        {isLoggedIn && <div className="relative">
          <button aria-label="Notificaciones" onClick={() => setOpen(value => !value)} className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10 hover:bg-white/20"><Bell size={19} />{unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-500 px-1 text-center text-[10px] font-black text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}</button>
          {open && <div className="absolute right-0 top-12 z-[100] w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-white/10 dark:bg-slate-900 dark:text-white"><div className="flex items-center justify-between border-b border-slate-200 p-4 text-sm font-bold dark:border-white/10"><span>Notificaciones</span>{unreadCount > 0 && <button className="text-xs text-blue-500" onClick={async () => { await notificationService.markAllRead(); setNotifications(current => current.map(item => ({ ...item, readAt: new Date().toISOString() }))); }}>Marcar leídas</button>}</div><div className="max-h-80 overflow-y-auto">{notifications.length ? notifications.map(item => <button key={item._id} onClick={() => openNotification(item)} className={`block w-full border-b border-slate-100 p-4 text-left hover:bg-slate-50 dark:border-white/5 dark:hover:bg-white/5 ${item.readAt ? 'opacity-65' : ''}`}><span className="block text-sm font-bold">{item.title}</span><span className="mt-1 block text-xs text-slate-500">{item.message}</span></button>) : <p className="p-5 text-sm text-slate-500">Todavía no tenés notificaciones.</p>}</div><Link onClick={() => setOpen(false)} to="/chat" className="block p-3 text-center text-sm font-bold text-blue-500">Abrir chat</Link></div>}
        </div>}
        
        {/* Botón de Perfil / Login */}
        <button 
          onClick={onUserClick}
          className="flex items-center gap-2 p-1 pl-3 pr-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 transition-all"
        >
          <span className="hidden sm:inline font-body text-sm font-semibold text-slate-900 dark:text-white">
            {isLoggedIn ? (user?.nombre || user?.email?.split('@')[0] || 'Usuario') : t('NAV.LOGIN')}
          </span>
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center overflow-hidden border border-white/20 shadow-lg shadow-blue-500/20">
            {isLoggedIn && user?.avatar ? (
              <img src={user.avatar} alt="User avatar" className="w-full h-full object-cover" />
            ) : (
              <Icon name="user" size={18} className="text-white" />
            )}
          </div>
        </button>
      </div>
    </nav>
  );
};
