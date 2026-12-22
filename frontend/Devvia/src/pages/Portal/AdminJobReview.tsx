import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { jobService } from '../../services/appServices';

export const AdminJobReview: React.FC = () => {
  const { user, isLoggedIn } = useAuth();
  const [jobs, setJobs] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const email = user?.email || user?.user?.email || user?.profile?.email;
  useEffect(() => {
    if (!isLoggedIn || email?.toLowerCase() !== 'agustinnicolasgallardorios@gmail.com') return;
    jobService.getPendingForReview().then(data => setJobs(Array.isArray(data) ? data : [])).catch(err => setError(err.response?.data?.message || 'No se pudo cargar la revisión.'));
  }, [email, isLoggedIn]);
  if (!isLoggedIn || email?.toLowerCase() !== 'agustinnicolasgallardorios@gmail.com') return <Navigate to="/" replace />;
  const review = async (id: string, decision: 'approve' | 'reject') => {
    setBusy(id); setError('');
    try { await jobService.review(id, decision, notes[id] || ''); setJobs(current => current.filter(job => (job._id || job.id) !== id)); }
    catch (err: any) { setError(err.response?.data?.message || 'No se pudo revisar el puesto.'); }
    finally { setBusy(''); }
  };
  return <main className="min-h-screen bg-slate-50 px-6 pb-16 pt-28 dark:bg-slate-950"><div className="mx-auto max-w-4xl"><h1 className="mb-2 text-3xl font-black text-slate-900 dark:text-white">Revisión de puestos</h1><p className="mb-8 text-slate-500">Solicitudes pendientes de publicación</p>{error && <p className="mb-4 text-red-500">{error}</p>}{jobs.length === 0 ? <p className="rounded-2xl bg-white p-6 text-slate-500 dark:bg-white/5">No hay puestos pendientes.</p> : jobs.map(job => { const id = String(job._id || job.id); return <article key={id} className="mb-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-white/5"><h2 className="text-xl font-bold text-slate-900 dark:text-white">{job.title} · {job.company}</h2><p className="mt-1 text-sm text-slate-500">{job.location} · {job.type} · {job.salary}</p><p className="mt-4 whitespace-pre-wrap text-slate-700 dark:text-white/80">{job.description}</p><p className="mt-3 text-xs text-slate-500">Enviado por {job.postedBy?.nombre || 'Usuario'} {job.postedBy?.email ? `(${job.postedBy.email})` : ''}</p><input value={notes[id] || ''} onChange={event => setNotes({ ...notes, [id]: event.target.value })} placeholder="Nota (opcional; motivo si rechazás)" className="mt-4 w-full rounded-xl border border-slate-200 bg-transparent px-4 py-3 dark:border-white/10 dark:text-white" /><div className="mt-4 flex gap-3"><button disabled={busy === id} onClick={() => review(id, 'approve')} className="rounded-xl bg-emerald-600 px-5 py-2 font-bold text-white">Aprobar</button><button disabled={busy === id} onClick={() => review(id, 'reject')} className="rounded-xl bg-red-600 px-5 py-2 font-bold text-white">Rechazar</button></div></article>; })}</div></main>;
};
