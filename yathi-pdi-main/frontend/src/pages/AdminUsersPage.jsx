import React, { useState } from 'react';
import { api } from '../services/api';

export default function AdminUsersPage() {
  const [backupFile, setBackupFile] = useState(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const downloadBackup = async (excel = false) => {
    setBackupBusy(true);
    setError('');
    setNotice('');
    try {
      const { blob, filename } = await (excel ? api.downloadExcelData() : api.downloadBackup());
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      setNotice(excel ? 'Excel data downloaded.' : 'Backup downloaded. Store it in an approved, access-controlled location.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBackupBusy(false);
    }
  };

  const importBackup = async (event) => {
    event.preventDefault();
    if (!backupFile || !window.confirm('Import is permitted only before business data or template changes are added. Continue?')) return;
    setBackupBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api.importBackup(backupFile);
      setBackupFile(null);
      event.target.reset();
      setNotice(`Backup imported. ${result.imported_files} referenced files restored.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Backups</h1>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}

      <section className="space-y-4 rounded-xl border bg-white p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Business data backup</h2>
          <p className="mt-1 text-sm text-slate-600">The Excel copy updates automatically as records change. The full ZIP backup includes the SQLite database and the original uploaded documents and report files.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => downloadBackup(true)} disabled={backupBusy} className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            Download Excel data
          </button>
          <button type="button" onClick={() => downloadBackup()} disabled={backupBusy} className="min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-60">
            Download full ZIP backup
          </button>
        </div>
        <form onSubmit={importBackup} className="space-y-3 border-t pt-4">
          <label className="block text-sm font-medium text-slate-700">
            One-time import of a backup created by this application
            <input type="file" accept=".zip,application/zip" required onChange={event => setBackupFile(event.target.files?.[0] || null)} className="mt-2 block w-full text-sm" />
          </label>
          <button type="submit" disabled={!backupFile || backupBusy} className="min-h-11 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            Import into an empty app
          </button>
          <p className="text-xs text-amber-900">
            Import is permitted only before business records or template changes exist.
            {' Files are restored under new names.'}
          </p>
        </form>
      </section>
    </section>
  );
}
