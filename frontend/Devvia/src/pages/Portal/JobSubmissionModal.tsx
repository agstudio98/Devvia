import React, { useState } from 'react';
import { X } from 'lucide-react';
import { jobService } from '../../services/appServices';

export const JobSubmissionModal: React.FC<{ onClose: () => void; onSubmitted: () => void }> = ({ onClose, onSubmitted }) => {
  const [form, setForm] = useState({ title: '', company: '', location: '', salary: '', description: '', tags: '', type: 'Full-time' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const change = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      await jobService.create({ ...form, tags: form.tags.split(',').map(tag => tag.trim()).filter(Boolean) });
      onSubmitted();
    } catch (err: any) { setError(err.response?.data?.message || 'No se pudo enviar el puesto.'); }
    finally { setSaving(false); }
  };
  const input = 'w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 px-4 py-3 text-slate-900 dark:text-white outline-none focus:border-blue-500';
  return <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={onClose}>
    <form onSubmit={submit} onMouseDown={e => e.stopPropagation()} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-7 shadow-2xl dark:bg-slate-900">
      <div className="mb-6 flex items-center justify-between"><div><h2 className="text-2xl font-black text-slate-900 dark:text-white">Publicar un puesto</h2><p className="mt-1 text-sm text-slate-500">Se publicará cuando el administrador lo apruebe.</p></div><button type="button" onClick={onClose} aria-label="Cerrar"><X /></button></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <input className={input} name="title" placeholder="Puesto" value={form.title} onChange={change} required />
        <input className={input} name="company" placeholder="Empresa" value={form.company} onChange={change} required />
        <input className={input} name="location" placeholder="Ubicación (ej. Remoto)" value={form.location} onChange={change} required />
        <input className={input} name="salary" placeholder="Salario" value={form.salary} onChange={change} required />
        <select className={input} name="type" value={form.type} onChange={change}><option>Full-time</option><option>Part-time</option><option>Contract</option></select>
        <input className={input} name="tags" placeholder="Tecnologías, separadas por coma" value={form.tags} onChange={change} />
        <textarea className={`${input} sm:col-span-2`} name="description" placeholder="Descripción del puesto" rows={5} value={form.description} onChange={change} required />
      </div>
      {error && <p className="mt-4 text-sm text-red-500">{error}</p>}
      <button disabled={saving} className="mt-5 w-full rounded-xl bg-blue-600 py-3 font-bold text-white disabled:opacity-60">{saving ? 'Enviando…' : 'Enviar para revisión'}</button>
    </form>
  </div>;
};
