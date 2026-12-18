
import React, { useState, useEffect, useCallback } from 'react';

import {
  Shield,
  Monitor,
  Smartphone,
  Columns2,
  Cloud
} from 'lucide-react';

import { isNativeAndroid } from './lib/hardware';
import { getSupabaseClient } from './lib/supabase';

import {
  INITIAL_SITES,
  INITIAL_CHECKPOINTS,
  INITIAL_TOURS,
  INITIAL_AGENTS,
  INITIAL_EVENTS
} from './lib/demoData';

import WebPortal from './components/WebPortal';
import MobileApp from './components/MobileApp';
import CloudConfigModal from './components/CloudConfigModal';

// =====================================================
// CHARGEMENT DES DONNÉES LOCALES
// =====================================================

function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// =====================================================
// APPLICATION PRINCIPALE SENTINELTEK
// =====================================================

export default function App() {
  const native = isNativeAndroid();

  const [viewMode, setViewMode] = useState(() => {
    if (native) return 'mobile';

    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return 'mobile';
    }

    return 'web';
  });

  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [cloudVersion, setCloudVersion] = useState(0);
  const [isCloudConnected, setIsCloudConnected] = useState(false);

  const [sites, setSites] = useState(() =>
    loadLocal('st_sites', INITIAL_SITES)
  );

  const [checkpoints, setCheckpoints] = useState(() =>
    loadLocal('st_cps', INITIAL_CHECKPOINTS)
  );

  const [tours, setTours] = useState(() =>
    loadLocal('st_tours', INITIAL_TOURS)
  );

  const [agents, setAgents] = useState(() =>
    loadLocal('st_agents', INITIAL_AGENTS)
  );

  const [events, setEvents] = useState(() =>
    loadLocal('st_events', INITIAL_EVENTS)
  );

  // =====================================================
  // SAUVEGARDE LOCALE DE SECOURS
  // =====================================================

  useEffect(() => {
    if (!isCloudConnected) {
      localStorage.setItem('st_sites', JSON.stringify(sites));
      localStorage.setItem('st_cps', JSON.stringify(checkpoints));
      localStorage.setItem('st_tours', JSON.stringify(tours));
      localStorage.setItem('st_agents', JSON.stringify(agents));
      localStorage.setItem('st_events', JSON.stringify(events));
    }
  }, [
    sites,
    checkpoints,
    tours,
    agents,
    events,
    isCloudConnected
  ]);

  // =====================================================
  // CHARGEMENT DES DONNÉES DEPUIS SUPABASE
  // =====================================================

  const fetchAllFromCloud = useCallback(async () => {
    const sb = getSupabaseClient();

    if (!sb) {
      setIsCloudConnected(false);
      return;
    }

    const [
      rSites,
      rCps,
      rTours,
      rAgents,
      rEvents
    ] = await Promise.all([
      sb.from('sites')
        .select('*')
        .order('created_at', { ascending: true }),

      sb.from('checkpoints')
        .select('*')
        .order('created_at', { ascending: true }),

      sb.from('tours')
        .select('*')
        .order('created_at', { ascending: true }),

      sb.from('agents')
        .select('*')
        .order('created_at', { ascending: true }),

      sb.from('events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150)
    ]);

    if (!rSites.error) {
      setIsCloudConnected(true);

      if (rSites.data) setSites(rSites.data);
      if (rCps.data) setCheckpoints(rCps.data);
      if (rTours.data) setTours(rTours.data);
      if (rAgents.data) setAgents(rAgents.data);
      if (rEvents.data) setEvents(rEvents.data);
    } else {
      setIsCloudConnected(false);
    }
  }, []);

  // =====================================================
  // SYNCHRONISATION TEMPS RÉEL SUPABASE
  // =====================================================

  useEffect(() => {
    fetchAllFromCloud();

    const sb = getSupabaseClient();

    if (!sb) return;

    const channel = sb
      .channel('sentineltek-realtime')

      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sites' },
        fetchAllFromCloud
      )

      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'checkpoints' },
        fetchAllFromCloud
      )

      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tours' },
        fetchAllFromCloud
      )

      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'agents' },
        fetchAllFromCloud
      )

      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'events' },
        fetchAllFromCloud
      )

      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };

  }, [cloudVersion, fetchAllFromCloud]);

  // =====================================================
  // ACTIONS CRUD - SITES
  // =====================================================

  const onAddSite = async (site) => {
    setSites((prev) => [...prev, site]);

    const sb = getSupabaseClient();

    if (sb) await sb.from('sites').insert(site);
  };

  // =====================================================
  // ACTIONS CRUD - POINTEAUX NFC
  // =====================================================

  const onAddCheckpoint = async (cp) => {
    setCheckpoints((prev) => [...prev, cp]);

    const sb = getSupabaseClient();

    if (sb) await sb.from('checkpoints').insert(cp);
  };

  const onDeleteCheckpoint = async (id) => {
    setCheckpoints((prev) =>
      prev.filter((c) => c.id !== id)
    );

    const sb = getSupabaseClient();

    if (sb) await sb.from('checkpoints').delete().eq('id', id);
  };

  // =====================================================
  // ACTIONS CRUD - RONDES
  // =====================================================

  const onAddTour = async (tour) => {
    setTours((prev) => [...prev, tour]);

    const sb = getSupabaseClient();

    if (sb) await sb.from('tours').insert(tour);
  };

  const onUpdateTour = async (id, patch) => {
    setTours((prev) =>
      prev.map((t) => t.id === id ? { ...t, ...patch } : t)
    );

    const sb = getSupabaseClient();

    if (sb) await sb.from('tours').update(patch).eq('id', id);
  };

  const onDeleteTour = async (id) => {
    setTours((prev) =>
      prev.filter((t) => t.id !== id)
    );

    const sb = getSupabaseClient();

    if (sb) await sb.from('tours').delete().eq('id', id);
  };

  // =====================================================
  // ACTIONS CRUD - AGENTS
  // =====================================================

  const onAddAgent = async (agent) => {
    setAgents((prev) => [...prev, agent]);

    const sb = getSupabaseClient();

    if (sb) await sb.from('agents').insert(agent);
  };

  const onDeleteAgent = async (id) => {
    setAgents((prev) =>
      prev.filter((a) => a.id !== id)
    );

    const sb = getSupabaseClient();

    if (sb) await sb.from('agents').delete().eq('id', id);
  };

  const onUpdateAgent = async (id, patch) => {
    setAgents((prev) =>
      prev.map((a) => a.id === id ? { ...a, ...patch } : a)
    );

    const sb = getSupabaseClient();

    if (sb) await sb.from('agents').update(patch).eq('id', id);
  };

  // =====================================================
  // ACTIONS CRUD - ÉVÉNEMENTS ET MAIN COURANTE
  // =====================================================

  const onAddEvent = async (ev) => {
    setEvents((prev) => [ev, ...prev]);

    const sb = getSupabaseClient();

    if (sb) await sb.from('events').insert(ev);
  };

  const onAcknowledgeEvent = async (id) => {
    setEvents((prev) =>
      prev.map((e) =>
        e.id === id ? { ...e, acknowledged: true } : e
      )
    );

    const sb = getSupabaseClient();

    if (sb) {
      await sb.from('events')
        .update({ acknowledged: true })
        .eq('id', id);
    }
  };

  // =====================================================
  // DÉSACTIVATION ALERTE SOS
  // =====================================================

  const onClearSos = async (agentId) => {
    await onUpdateAgent(agentId, {
      sos_active: false
    });
  };

  // =====================================================
  // AFFICHAGE DE L'APPLICATION
  // =====================================================

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-950 text-slate-100">

      {/* EN-TÊTE GLOBAL */}

      <header className="bg-slate-900 border-b border-slate-800 px-4 py-2.5 flex items-center justify-between gap-2 shrink-0">

        <div className="flex items-center gap-2.5">

          <div className="p-1.5 rounded-xl bg-sky-500/15 text-sky-400">
            <Shield className="w-5 h-5" />
          </div>

          <div>
            <div className="font-extrabold text-sm tracking-tight text-white">
              SentinelTek
            </div>

            <div className="text-[10px] text-slate-400 hidden sm:block">
              Supervision Web &amp; Contrôle de Rondes Android NFC
            </div>
          </div>

        </div>

        <div className="flex items-center gap-2">

          {!native && (
            <div className="hidden sm:flex bg-slate-950 border border-slate-800 rounded-xl p-1 gap-1">

              {[
                { id: 'web', label: 'Portail PC', icon: Monitor },
                { id: 'split', label: 'Vue Mixte', icon: Columns2 },
                { id: 'mobile', label: 'Mobile', icon: Smartphone }
              ].map(({ id, label, icon: Icon }) => (

                <button
                  key={id}
                  onClick={() => setViewMode(id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    viewMode === id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>

              ))}

            </div>
          )}

          <button
            onClick={() => setCloudModalOpen(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              isCloudConnected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />

            {isCloudConnected
              ? 'Cloud Connecté'
              : 'Configurer Cloud'
            }

          </button>

        </div>

      </header>

      {/* CORPS PRINCIPAL */}

      <main className="flex-1 overflow-hidden flex">

        {/* PORTAIL WEB */}

        {(viewMode === 'web' || viewMode === 'split') && (

          <div
            className={
              viewMode === 'split'
                ? 'flex-1 overflow-hidden border-r border-slate-800'
                : 'w-full h-full overflow-hidden'
            }
          >

            <WebPortal
              sites={sites}
              checkpoints={checkpoints}
              tours={tours}
              agents={agents}
              events={events}

              onAddSite={onAddSite}

              onAddCheckpoint={onAddCheckpoint}
              onDeleteCheckpoint={onDeleteCheckpoint}

              onAddTour={onAddTour}
              onUpdateTour={onUpdateTour}
              onDeleteTour={onDeleteTour}

              onAddAgent={onAddAgent}
              onDeleteAgent={onDeleteAgent}

              onAcknowledgeEvent={onAcknowledgeEvent}
              onClearSos={onClearSos}
            />

          </div>

        )}

        {/* APPLICATION MOBILE */}

        {(viewMode === 'mobile' || viewMode === 'split') && (

          <div
            className={
              viewMode === 'split'
                ? 'w-[390px] shrink-0 overflow-hidden'
                : 'w-full h-full overflow-hidden'
            }
          >

            <MobileApp
              sites={sites}
              checkpoints={checkpoints}
              tours={tours}
              agents={agents}

              onUpdateAgent={onUpdateAgent}
              onAddEvent={onAddEvent}
              onAddCheckpoint={onAddCheckpoint}

              isCloudConnected={isCloudConnected}
            />

          </div>

        )}

      </main>

      {/* CONFIGURATION CLOUD */}

      <CloudConfigModal
        isOpen={cloudModalOpen}
        onClose={() => setCloudModalOpen(false)}
        onConfigChanged={() => setCloudVersion((v) => v + 1)}
      />

    </div>
  );
}
