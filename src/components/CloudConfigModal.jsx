import React, { useState } from 'react';
import { Cloud, X, CheckCircle2, AlertTriangle, Trash2 } from 'lucide-react';
import { getCloudConfig, saveCloudConfig, getSupabaseClient } from '../lib/supabase';

export default function CloudConfigModal({ isOpen, onClose, onConfigChanged }) {
  const existing = getCloudConfig();
  const [url, setUrl] = useState(existing.url);
  const [anonKey, setAnonKey] = useState(existing.anonKey);
  const [status, setStatus] = useState(null);
  const [testing, setTesting] = useState(false);

  if (!isOpen) return null;

  const handleSaveAndTest = async (e) => {
    e.preventDefault();
    setTesting(true);
    setStatus(null);
    saveCloudConfig(url, anonKey);
    const client = getSupabaseClient();
    if (!client) {
      setTesting(false);
      setStatus({ ok: false, msg: 'URL ou clé Anon vide. Mode démo local conservé.' });
      onConfigChanged();
      return;
    }
    try {
      const { error } = await client.from('sites').select('id').limit(1);
      if (error) {
        setStatus({
          ok: false,
          msg: `Connexion atteinte mais erreur SQL : ${error.message}. Avez-vous exécuté supabase/schema.sql ?`,
        });
      } else {
        setStatus({
          ok: true,
          msg: 'Connexion Supabase réussie ! Synchronisation temps réel PC <-> Android active.',
        });
        onConfigChanged();
      }
    } catch (err) {
      setStatus({ ok: false, msg: `Impossible de joindre Supabase : ${err.message}` });
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = () => {
    saveCloudConfig('', '');
    setUrl('');
    setAnonKey('');
    setStatus({ ok: true, msg: 'Déconnecté : retour en Mode Démo Local.' });
    onConfigChanged();
  };

  return (
    <div className="fixed inset-0 z-[2000] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-500/15 text-sky-400 rounded-xl">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base">
                Synchronisation Cloud (Supabase)
              </h3>
              <p className="text-xs text-slate-400">
                Reliez le portail web PC et votre téléphone Android en temps réel
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSaveAndTest} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Project URL (Supabase &rarr; Project Settings &rarr; API)
            </label>
            <input
              type="url"
              placeholder="https://abcdefghijk.supabase.co"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Clé publique Anon Key (anon / public)
            </label>
            <textarea
              rows={3}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          {status && (
            <div
              className={`flex items-start gap-2.5 p-3 rounded-xl text-xs ${
                status.ok
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              }`}
            >
              {status.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{status.msg}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={handleDisconnect}
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-red-400 px-3 py-2 rounded-lg"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Mode local
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
              >
                Fermer
              </button>
              <button
                type="submit"
                disabled={testing}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-50"
              >
                {testing ? 'Test en cours...' : 'Enregistrer et tester'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
