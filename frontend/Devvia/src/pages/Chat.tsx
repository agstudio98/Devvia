import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams, Navigate } from 'react-router-dom';
import { MessageCircle, Send, Check, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { chatService } from '../services/appServices';

export const ChatPage: React.FC = () => {
  const { isLoggedIn, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<any[]>([]);
  const [active, setActive] = useState<any>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const currentUserId = String(user?._id || user?.id || user?.user?._id || '');
  const refresh = useCallback(async () => {
    try {
      const list = await chatService.getConversations();
      const items = Array.isArray(list) ? list : [];
      setConversations(items);
      const requested = searchParams.get('conversation');
      const selected = items.find(item => String(item._id) === requested) || items.find(item => String(item._id) === String(active?._id)) || items[0];
      if (selected) {
        const details = await chatService.getConversation(selected._id);
        setActive(details);
      } else setActive(null);
      setError('');
    } catch (err: any) { setError(err.response?.data?.message || 'No se pudieron cargar tus conversaciones.'); }
    finally { setLoading(false); }
  }, [searchParams]);
  useEffect(() => { if (!isLoggedIn) return; refresh(); const timer = window.setInterval(refresh, 5000); return () => window.clearInterval(timer); }, [isLoggedIn, refresh]);
  const otherMember = useMemo(() => active?.participants?.find((participant: any) => String(participant._id) !== currentUserId), [active, currentUserId]);
  if (!isLoggedIn) return <Navigate to="/user" replace />;
  const selectConversation = (conversation: any) => { setSearchParams({ conversation: conversation._id }); setActive(conversation); };
  const accept = async () => { if (!active) return; try { await chatService.accept(active._id); await refresh(); } catch (err: any) { setError(err.response?.data?.message || 'No se pudo aceptar la invitación.'); } };
  const send = async (event: React.FormEvent) => { event.preventDefault(); if (!active || !text.trim()) return; try { await chatService.send(active._id, text.trim()); setText(''); await refresh(); } catch (err: any) { setError(err.response?.data?.message || 'No se pudo enviar el mensaje.'); } };
  return <main className="min-h-[calc(100vh-70px)] bg-slate-50 px-4 pb-8 pt-6 dark:bg-slate-950 md:px-8"><div className="mx-auto flex h-[calc(100vh-120px)] max-w-6xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-slate-900"><aside className="w-72 shrink-0 border-r border-slate-200 dark:border-white/10"><div className="flex items-center justify-between border-b border-slate-200 p-5 dark:border-white/10"><h1 className="text-xl font-black text-slate-900 dark:text-white">Chats</h1><button onClick={refresh} aria-label="Actualizar chats"><RefreshCw size={17} /></button></div><div className="h-[calc(100%-68px)] overflow-y-auto">{conversations.map(item => { const peer = item.participants?.find((p: any) => String(p._id) !== currentUserId); return <button key={item._id} onClick={() => selectConversation(item)} className={`w-full border-b border-slate-100 p-4 text-left dark:border-white/5 ${String(active?._id) === String(item._id) ? 'bg-blue-500/10' : 'hover:bg-slate-50 dark:hover:bg-white/5'}`}><span className="block truncate font-bold text-slate-900 dark:text-white">{peer?.nombre || 'Miembro Devvia'}</span><span className="mt-1 block truncate text-xs text-slate-500">{item.job?.title ? `Postulación: ${item.job.title}` : item.messages?.at(-1)?.text || (item.status === 'pending' ? 'Invitación pendiente' : 'Conversación')}</span><span className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${item.status === 'pending' ? 'bg-amber-500/10 text-amber-600' : 'bg-emerald-500/10 text-emerald-600'}`}>{item.status === 'pending' ? 'Pendiente' : 'Activa'}</span></button>; })}{!conversations.length && !loading && <p className="p-5 text-sm text-slate-500">Todavía no hay chats. Al postularte a un puesto de un miembro, se iniciará una invitación.</p>}</div></aside><section className="flex min-w-0 flex-1 flex-col">{error && <p className="bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}{active ? <><header className="border-b border-slate-200 p-5 dark:border-white/10"><h2 className="font-bold text-slate-900 dark:text-white">{otherMember?.nombre || 'Miembro Devvia'}</h2><p className="text-xs text-slate-500">{active.job?.title ? `${active.job.title} · ${active.job.company}` : 'Chat de Devvia'}</p></header>{active.status === 'pending' ? <div className="flex flex-1 flex-col items-center justify-center p-8 text-center"><MessageCircle size={44} className="mb-4 text-blue-500" /><h3 className="text-xl font-bold text-slate-900 dark:text-white">Invitación para conversar</h3><p className="my-2 max-w-md text-sm text-slate-500">{active.job?.title ? `Esta conversación está vinculada a la postulación para ${active.job.title}.` : 'Aceptá la invitación para iniciar la conversación.'}</p>{active.participants?.[0] && String(active.participants[0]._id) === currentUserId ? <p className="mt-3 text-sm text-slate-500">Esperando que el autor del puesto acepte la invitación.</p> : <button onClick={accept} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-bold text-white"><Check size={18} />Aceptar e iniciar chat</button>}</div> : <><div className="flex-1 space-y-3 overflow-y-auto p-5">{(active.messages || []).map((message: any) => { const mine = String(message.sender?._id || message.sender) === currentUserId; return <div key={message._id || message.createdAt} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[80%] rounded-2xl px-4 py-3 ${mine ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-800 dark:bg-white/10 dark:text-white'}`}><p className="whitespace-pre-wrap text-sm">{message.text}</p><time className="mt-1 block text-right text-[10px] opacity-60">{message.createdAt ? new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</time></div></div>; })}</div><form onSubmit={send} className="flex gap-3 border-t border-slate-200 p-4 dark:border-white/10"><input value={text} onChange={event => setText(event.target.value)} placeholder="Escribí un mensaje…" className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-transparent px-4 py-3 text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:text-white" /><button disabled={!text.trim()} aria-label="Enviar mensaje" className="rounded-xl bg-blue-600 px-4 text-white disabled:opacity-50"><Send size={18} /></button></form></>}</> : <div className="flex flex-1 flex-col items-center justify-center text-slate-400"><MessageCircle size={42} /><p className="mt-3">{loading ? 'Cargando conversaciones…' : 'Elegí una conversación para empezar.'}</p></div>}</section></div></main>;
};
