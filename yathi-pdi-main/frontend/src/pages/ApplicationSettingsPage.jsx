import React, { useEffect, useState } from 'react';
import { api } from '../services/api';

export default function ApplicationSettingsPage() {
  const [form, setForm] = useState({
    gemini_model: 'gemini-3.5-flash-lite',
    gemini_timeout_seconds: 30,
    gemini_extraction_timeout_seconds: 90,
    gemini_api_key: '',
    session_max_age_seconds: 28800,
    log_level: 'INFO',
  });
  const [apiKeyConfigured, setApiKeyConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api.getApplicationSettings()
      .then(settings => {
        setForm(current => ({
          ...current,
          gemini_model: settings.GEMINI_MODEL || current.gemini_model,
          gemini_timeout_seconds: Number(settings.GEMINI_TIMEOUT_SECONDS || 30),
          gemini_extraction_timeout_seconds: Number(settings.GEMINI_EXTRACTION_TIMEOUT_SECONDS || 90),
          session_max_age_seconds: Number(settings.SESSION_MAX_AGE_SECONDS || 28800),
          log_level: settings.LOG_LEVEL || 'INFO',
        }));
        setApiKeyConfigured(Boolean(settings.GEMINI_API_KEY_CONFIGURED));
      })
      .catch(err => setError(err.message));
  }, []);

  const submit = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = { ...form };
      if (!payload.gemini_api_key) delete payload.gemini_api_key;
      await api.updateApplicationSettings(payload);
      setForm(current => ({ ...current, gemini_api_key: '' }));
      setApiKeyConfigured(true);
      setNotice('Settings saved in the application database.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Application settings</h1>
        <p className="mt-1 text-sm text-slate-600">Configuration is stored in the local PDI database.</p>
      </header>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
      <form onSubmit={submit} className="grid gap-4 rounded-xl border bg-white p-5 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">
          Gemini model
          <input required value={form.gemini_model} onChange={event => setForm({ ...form, gemini_model: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Gemini API key
          <input type="password" value={form.gemini_api_key} onChange={event => setForm({ ...form, gemini_api_key: event.target.value })} placeholder={apiKeyConfigured ? 'Configured - enter to replace' : 'Enter API key'} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Log level
          <select value={form.log_level} onChange={event => setForm({ ...form, log_level: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 py-2">
            <option>DEBUG</option><option>INFO</option><option>WARNING</option><option>ERROR</option><option>CRITICAL</option>
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Chat timeout (seconds)
          <input type="number" min="5" max="300" required value={form.gemini_timeout_seconds} onChange={event => setForm({ ...form, gemini_timeout_seconds: Number(event.target.value) })} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Extraction timeout (seconds)
          <input type="number" min="10" max="600" required value={form.gemini_extraction_timeout_seconds} onChange={event => setForm({ ...form, gemini_extraction_timeout_seconds: Number(event.target.value) })} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2" />
        </label>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">
          Session maximum age (seconds)
          <input type="number" min="300" max="604800" required value={form.session_max_age_seconds} onChange={event => setForm({ ...form, session_max_age_seconds: Number(event.target.value) })} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2" />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-blue-700 px-5 py-2 font-semibold text-white disabled:opacity-60">
            {busy ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </form>
    </section>
  );
}
