import React, { useState, useMemo, useEffect } from 'react';
import {
  MapPin,
  Radio,
  Users,
  FileText,
  Plus,
  Download,
  CheckCircle2,
  ShieldAlert,
  Navigation,
  Trash2,
  Pencil,
  Route,
  Building2,
} from 'lucide-react';
import LeafletMap from './LeafletMap';

export default function WebPortal({
  sites,
  checkpoints,
  tours,
  agents,
  events,
  onAddSite,
  onAddCheckpoint,
  onDeleteCheckpoint,
  onAddTour,
  onUpdateTour,
  onDeleteTour,
  onAddAgent,
  onDeleteAgent,
  onAcknowledgeEvent,
  onClearSos,
}) {
  const [tab, setTab] = useState('live'); // live | sites | accounts | logs
  const [selectedSiteFilter, setSelectedSiteFilter] = useState('ALL');
  const [selectedTourId, setSelectedTourId] = useState('');
  const [logFilter, setLogFilter] = useState('ALL');
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  // Formulaires (sans repli codé en dur vers 'site-1')
  const [newSite, setNewSite] = useState({ name: '', address: '', lat: 48.2973, lng: 4.0744 });
  const [newCp, setNewCp] = useState({
    site_id: '',
    name: '',
    nfc_uid: '',
    lat: 48.2973,
    lng: 4.0744,
    tolerance_m: 60,
  });
  const [pickOnMapMode, setPickOnMapMode] = useState(false);
  const [editingTourId, setEditingTourId] = useState(null);
  const [newTour, setNewTour] = useState({
    site_id: '',
    name: '',
    ordered: true,
    expected_minutes: 20,
    checkpoint_ids: [],
  });
  const [newAgent, setNewAgent] = useState({
    name: '',
    role: 'Agent',
    pin: '1234',
    site_id: '',
  });

  // Tri alphabétique des parkings et table de correspondance id -> parking
  const sortedSites = useMemo(
    () => [...sites].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fr')),
    [sites]
  );

  const siteById = useMemo(() => {
    const map = {};
    for (const s of sites) map[s.id] = s;
    return map;
  }, [sites]);

  const getSiteName = (siteId) => siteById[siteId]?.name || 'Parking non défini';

  const resolveSiteId = (candidate) => {
    if (candidate && sites.some((s) => s.id === candidate)) return candidate;
    if (selectedSiteFilter !== 'ALL' && sites.some((s) => s.id === selectedSiteFilter)) {
      return selectedSiteFilter;
    }
    const cathedrale = sortedSites.find((s) => (s.name || '').toLowerCase().includes('cath'));
    return cathedrale?.id || sortedSites[0]?.id || '';
  };

  // Réinitialise le filtre si la liste des parkings change après le chargement Cloud
  useEffect(() => {
    if (selectedSiteFilter !== 'ALL' && !sites.some((s) => s.id === selectedSiteFilter)) {
      setSelectedSiteFilter('ALL');
    }
  }, [sites, selectedSiteFilter]);

  // Aligne les formulaires sur le parking choisi dans le filtre global
  useEffect(() => {
    if (selectedSiteFilter !== 'ALL') {
      setNewCp((prev) => ({ ...prev, site_id: selectedSiteFilter }));
      setNewAgent((prev) => ({ ...prev, site_id: selectedSiteFilter }));
      if (!editingTourId) {
        setNewTour((prev) => ({ ...prev, site_id: selectedSiteFilter }));
      }
    }
  }, [selectedSiteFilter, editingTourId]);

  const visibleCheckpoints = useMemo(
    () =>
      selectedSiteFilter === 'ALL'
        ? checkpoints
        : checkpoints.filter((c) => c.site_id === selectedSiteFilter),
    [checkpoints, selectedSiteFilter]
  );

  const visibleTours = useMemo(
    () =>
      selectedSiteFilter === 'ALL'
        ? tours
        : tours.filter((t) => t.site_id === selectedSiteFilter),
    [tours, selectedSiteFilter]
  );

  const visibleAgents = useMemo(
    () =>
      selectedSiteFilter === 'ALL'
        ? agents
        : agents.filter((a) => a.site_id === selectedSiteFilter),
    [agents, selectedSiteFilter]
  );

  useEffect(() => {
    if (selectedTourId && !visibleTours.some((t) => t.id === selectedTourId)) {
      setSelectedTourId('');
    }
  }, [visibleTours, selectedTourId]);

  const tourFormSiteId = resolveSiteId(newTour.site_id);

  const sortedTourCheckpoints = useMemo(() => {
    const base = selectedSiteFilter === 'ALL' ? checkpoints : visibleCheckpoints;
    const missingSelected = checkpoints.filter(
      (cp) => newTour.checkpoint_ids.includes(cp.id) && !base.some((b) => b.id === cp.id)
    );
    return [...base, ...missingSelected].sort((a, b) => {
      const aMatch = a.site_id === tourFormSiteId ? 0 : 1;
      const bMatch = b.site_id === tourFormSiteId ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return (a.name || '').localeCompare(b.name || '', 'fr');
    });
  }, [checkpoints, visibleCheckpoints, selectedSiteFilter, newTour.checkpoint_ids, tourFormSiteId]);

  // Les alertes SOS restent toujours visibles quel que soit le parking filtré
  const activeSosAgents = agents.filter((a) => a.sos_active);
  const activeAgents = visibleAgents.filter((a) => a.on_duty);
  const unackAlerts = events.filter((e) => !e.acknowledged && e.severity !== 'info');
  const selectedTour = visibleTours.find((t) => t.id === selectedTourId);

  const activeFilterSite = selectedSiteFilter !== 'ALL' ? siteById[selectedSiteFilter] : null;
  const mapCenter = [
    activeFilterSite?.lat || visibleCheckpoints[0]?.lat || sites[0]?.lat || 48.2973,
    activeFilterSite?.lng || visibleCheckpoints[0]?.lng || sites[0]?.lng || 4.0744,
  ];

  const filteredEvents = events.filter((ev) => {
    if (logFilter === 'ALL') return true;
    if (logFilter === 'ALERTS') return ev.severity !== 'info';
    return ev.type === logFilter;
  });

  const exportCsv = () => {
    const header = ['Date', 'Type', 'Gravité', 'Agent', 'Titre', 'Détails', 'UID NFC', 'Latitude', 'Longitude', 'Distance (m)'];
    const rows = filteredEvents.map((e) => [
      new Date(e.created_at).toLocaleString('fr-FR'),
      e.type,
      e.severity,
      e.agent_name,
      `"${(e.title || '').replace(/"/g, '""')}"`,
      `"${(e.details || '').replace(/"/g, '""')}"`,
      e.nfc_uid || '',
      e.lat ?? '',
      e.lng ?? '',
      e.distance_m ?? '',
    ]);
    const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentineltek-main-courante-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateSite = (e) => {
    e.preventDefault();
    if (!newSite.name.trim()) return;
    onAddSite({
      id: `site-${Date.now()}`,
      name: newSite.name.trim(),
      address: newSite.address.trim(),
      lat: Number(newSite.lat) || 48.2973,
      lng: Number(newSite.lng) || 4.0744,
    });
    setNewSite({ name: '', address: '', lat: 48.2973, lng: 4.0744 });
  };

  const handleCreateCp = (e) => {
    e.preventDefault();
    const siteId = resolveSiteId(newCp.site_id);
    if (!siteId || !newCp.name.trim() || !newCp.nfc_uid.trim()) return;
    onAddCheckpoint({
      id: `cp-${Date.now()}`,
      site_id: siteId,
      name: newCp.name.trim(),
      nfc_uid: newCp.nfc_uid.trim().toUpperCase(),
      lat: Number(newCp.lat) || 48.2973,
      lng: Number(newCp.lng) || 4.0744,
      tolerance_m: Number(newCp.tolerance_m) || 60,
    });
    setNewCp((prev) => ({ ...prev, site_id: siteId, name: '', nfc_uid: '' }));
    setPickOnMapMode(false);
  };

  const resetTourForm = () => {
    setEditingTourId(null);
    setNewTour({
      site_id: selectedSiteFilter !== 'ALL' ? selectedSiteFilter : '',
      name: '',
      ordered: true,
      expected_minutes: 20,
      checkpoint_ids: [],
    });
  };

  const handleStartEditTour = (tour) => {
    setEditingTourId(tour.id);
    setNewTour({
      site_id: resolveSiteId(tour.site_id),
      name: tour.name || '',
      ordered: Boolean(tour.ordered),
      expected_minutes: tour.expected_minutes ?? 20,
      checkpoint_ids: Array.isArray(tour.checkpoint_ids) ? [...tour.checkpoint_ids] : [],
    });
  };

  const handleSaveTour = (e) => {
    e.preventDefault();
    const siteId = resolveSiteId(newTour.site_id);
    if (!siteId || !newTour.name.trim() || newTour.checkpoint_ids.length === 0) return;

    const payload = {
      site_id: siteId,
      name: newTour.name.trim(),
      ordered: Boolean(newTour.ordered),
      expected_minutes: Number(newTour.expected_minutes) || 20,
      checkpoint_ids: newTour.checkpoint_ids,
    };

    if (editingTourId) {
      if (onUpdateTour) onUpdateTour(editingTourId, payload);
      resetTourForm();
    } else {
      onAddTour({
        id: `tour-${Date.now()}`,
        ...payload,
      });
      setNewTour((prev) => ({ ...prev, site_id: siteId, name: '', checkpoint_ids: [] }));
    }
  };

  const handleCreateAgent = (e) => {
    e.preventDefault();
    const siteId = resolveSiteId(newAgent.site_id);
    if (!siteId || !newAgent.name.trim()) return;
    const targetSite = siteById[siteId];
    onAddAgent({
      id: `ag-${Date.now()}`,
      name: newAgent.name.trim(),
      role: newAgent.role,
      pin: newAgent.pin || '1234',
      site_id: siteId,
      on_duty: false,
      sos_active: false,
      lat: targetSite?.lat || 48.2973,
      lng: targetSite?.lng || 4.0744,
      battery: 100,
      last_seen: new Date().toISOString(),
    });
    setNewAgent((prev) => ({ ...prev, site_id: siteId, name: '', pin: '1234' }));
  };

  const toggleCpInTour = (cpId) => {
    setNewTour((prev) => ({
      ...prev,
      checkpoint_ids: prev.checkpoint_ids.includes(cpId)
        ? prev.checkpoint_ids.filter((id) => id !== cpId)
        : [...prev.checkpoint_ids, cpId],
    }));
  };

  return (
    <div className="flex flex-col h-full">
      {/* Bannière SOS critique */}
      {activeSosAgents.length > 0 && (
        <div className="bg-red-600 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 animate-pulse">
          <div className="flex items-center gap-2.5 font-bold text-sm">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <span>
              ALERTE SOS / PTI ACTIVE : {activeSosAgents.map((a) => a.name).join(', ')}
            </span>
          </div>
          <div className="flex gap-2">
            {activeSosAgents.map((a) => (
              <button
                key={a.id}
                onClick={() => onClearSos(a.id)}
                className="bg-white text-red-700 font-bold text-xs px-3 py-1.5 rounded-lg hover:bg-red-50"
              >
                Acquitter SOS ({a.name})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Navigation du Portail Web + Filtre global par parking */}
      <div className="bg-slate-900/90 border-b border-slate-800 px-4 py-2 flex flex-wrap items-center gap-2">
        {[
          { id: 'live', label: 'Carte & Live GPS', icon: Navigation },
          { id: 'sites', label: 'Sites, NFC & Parcours', icon: Route },
          { id: 'accounts', label: 'Comptes & Agents', icon: Users },
          {
            id: 'logs',
            label: `Main Courante${unackAlerts.length ? ` (${unackAlerts.length})` : ''}`,
            icon: FileText,
          },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              tab === id
                ? 'bg-sky-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2">
          <Building2 className="w-4 h-4 text-sky-400 shrink-0" />
          <select
            value={selectedSiteFilter}
            onChange={(e) => setSelectedSiteFilter(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-100 font-semibold max-w-[220px]"
          >
            <option value="ALL">Tous les parkings ({sortedSites.length})</option>
            {sortedSites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Contenu principal */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* ONGLET 1 : CARTE & LIVE GPS */}
        {tab === 'live' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                <div className="text-xs text-slate-400">Agents en service</div>
                <div className="text-2xl font-bold text-emerald-400 mt-1">{activeAgents.length}</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                <div className="text-xs text-slate-400">Pointeaux NFC actifs</div>
                <div className="text-2xl font-bold text-sky-400 mt-1">{visibleCheckpoints.length}</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                <div className="text-xs text-slate-400">Parcours programmés</div>
                <div className="text-2xl font-bold text-indigo-400 mt-1">{visibleTours.length}</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                <div className="text-xs text-slate-400">Alertes à traiter</div>
                <div className="text-2xl font-bold text-amber-400 mt-1">{unackAlerts.length}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <div className="xl:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-bold text-sm text-white flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-sky-400" />
                    Géolocalisation temps réel (OpenStreetMap)
                  </h2>
                  <select
                    value={selectedTourId}
                    onChange={(e) => setSelectedTourId(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="">Afficher tous les pointeaux</option>
                    {visibleTours.map((t) => (
                      <option key={t.id} value={t.id}>
                        Tracé : {t.name} ({getSiteName(t.site_id)})
                      </option>
                    ))}
                  </select>
                </div>

                <LeafletMap
                  center={mapCenter}
                  checkpoints={selectedTour ? checkpoints : visibleCheckpoints}
                  agents={visibleAgents}
                  activeTourCheckpointIds={selectedTour?.checkpoint_ids || []}
                />
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <h2 className="font-bold text-sm text-white flex items-center gap-2">
                  <Radio className="w-4 h-4 text-emerald-400" />
                  Statut des téléphones Android
                </h2>
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {visibleAgents.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      Aucun agent rattaché à ce parking.
                    </div>
                  ) : (
                    visibleAgents.map((ag) => (
                      <div
                        key={ag.id}
                        className={`p-3 rounded-xl border ${
                          ag.sos_active
                            ? 'bg-red-950/50 border-red-500/60'
                            : ag.on_duty
                            ? 'bg-emerald-950/20 border-emerald-500/30'
                            : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm text-white">{ag.name}</span>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              ag.sos_active
                                ? 'bg-red-500 text-white'
                                : ag.on_duty
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {ag.sos_active ? 'SOS' : ag.on_duty ? 'En service' : 'Hors service'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1 flex items-center justify-between gap-2">
                          <span>
                            {ag.role} &bull; <span className="text-sky-300">{getSiteName(ag.site_id)}</span>
                          </span>
                          <span>
                            {ag.lat && ag.lng
                              ? `${ag.lat.toFixed(4)}, ${ag.lng.toFixed(4)}`
                              : 'GPS en attente'}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 2 : SITES, POINTEAUX NFC & PARCOURS */}
        {tab === 'sites' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Formulaire nouveau pointeau NFC */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-sky-400" />
                  Ajouter un pointeau NFC
                </h2>
                <button
                  type="button"
                  onClick={() => setPickOnMapMode(!pickOnMapMode)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-semibold ${
                    pickOnMapMode
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-sky-300 hover:bg-slate-700'
                  }`}
                >
                  {pickOnMapMode ? 'Cliquez sur la carte...' : 'Pointer sur la carte'}
                </button>
              </div>

              {pickOnMapMode && (
                <LeafletMap
                  center={[Number(newCp.lat) || 48.2973, Number(newCp.lng) || 4.0744]}
                  checkpoints={visibleCheckpoints}
                  agents={[]}
                  heightClass="h-[220px]"
                  onMapClick={({ lat, lng }) => {
                    setNewCp((prev) => ({ ...prev, lat, lng }));
                    setPickOnMapMode(false);
                  }}
                />
              )}

              <form onSubmit={handleCreateCp} className="space-y-3">
                <select
                  required
                  value={resolveSiteId(newCp.site_id)}
                  onChange={(e) => setNewCp({ ...newCp, site_id: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {sortedSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      Parking : {s.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Nom du pointeau (ex: Portail Nord)"
                    value={newCp.name}
                    onChange={(e) => setNewCp({ ...newCp, name: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    required
                    placeholder="UID NFC (ex: 04:A1:2B:3C)"
                    value={newCp.nfc_uid}
                    onChange={(e) => setNewCp({ ...newCp, nfc_uid: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    step="0.000001"
                    placeholder="Latitude"
                    value={newCp.lat}
                    onChange={(e) => setNewCp({ ...newCp, lat: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    step="0.000001"
                    placeholder="Longitude"
                    value={newCp.lng}
                    onChange={(e) => setNewCp({ ...newCp, lng: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    placeholder="Rayon (m)"
                    value={newCp.tolerance_m}
                    onChange={(e) => setNewCp({ ...newCp, tolerance_m: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs py-2.5 rounded-xl"
                >
                  <Plus className="w-4 h-4" /> Enregistrer le pointeau NFC
                </button>
              </form>

              <div className="space-y-2 max-h-[260px] overflow-y-auto pt-2 border-t border-slate-800">
                {visibleCheckpoints.length === 0 ? (
                  <div className="text-xs text-slate-400 py-3 text-center">
                    Aucun pointeau enregistré sur ce parking.
                  </div>
                ) : (
                  visibleCheckpoints.map((cp) => (
                    <div
                      key={cp.id}
                      className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white flex items-center gap-2 flex-wrap">
                          <span>{cp.name}</span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300">
                            {getSiteName(cp.site_id)}
                          </span>
                        </div>
                        <div className="text-slate-400 font-mono text-[11px]">
                          UID: {cp.nfc_uid} &bull; Tolérance {cp.tolerance_m}m
                        </div>
                      </div>
                      <button
                        onClick={() => onDeleteCheckpoint(cp.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Création / modification de parcours programmé + Parkings */}
            <div className="space-y-4">
              <div
                className={`bg-slate-900 rounded-2xl p-4 space-y-3 border ${
                  editingTourId ? 'border-indigo-500/70' : 'border-slate-800'
                }`}
              >
                <h2 className="font-bold text-sm text-white flex items-center gap-2">
                  {editingTourId ? (
                    <Pencil className="w-4 h-4 text-indigo-400" />
                  ) : (
                    <Route className="w-4 h-4 text-indigo-400" />
                  )}
                  {editingTourId
                    ? 'Modifier le parcours de ronde'
                    : 'Créer un parcours de ronde programmé'}
                </h2>
                <form onSubmit={handleSaveTour} className="space-y-3">
                  <select
                    required
                    value={tourFormSiteId}
                    onChange={(e) => setNewTour({ ...newTour, site_id: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    {sortedSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        Parking : {s.name}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder="Nom du parcours (ex: Ronde Nuit 23h)"
                      value={newTour.name}
                      onChange={(e) => setNewTour({ ...newTour, name: e.target.value })}
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="number"
                      placeholder="Durée prévue (min)"
                      value={newTour.expected_minutes}
                      onChange={(e) =>
                        setNewTour({ ...newTour, expected_minutes: e.target.value })
                      }
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={newTour.ordered}
                      onChange={(e) => setNewTour({ ...newTour, ordered: e.target.checked })}
                      className="rounded"
                    />
                    Imposer l&apos;ordre exact des pointeaux (anomalie si hors ordre)
                  </label>

                  <div className="space-y-1.5">
                    <div className="text-[11px] text-slate-400">
                      Sélectionnez les pointeaux dans l&apos;ordre :
                    </div>
                    {sortedTourCheckpoints.length === 0 ? (
                      <div className="text-[11px] text-amber-300">
                        Ajoutez d&apos;abord au moins un pointeau NFC sur ce parking.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {sortedTourCheckpoints.map((cp) => {
                          const idx = newTour.checkpoint_ids.indexOf(cp.id);
                          const active = idx !== -1;
                          return (
                            <button
                              type="button"
                              key={cp.id}
                              onClick={() => toggleCpInTour(cp.id)}
                              className={`text-xs px-2.5 py-1.5 rounded-lg border transition ${
                                active
                                  ? 'bg-indigo-600 border-indigo-400 text-white font-semibold'
                                  : 'bg-slate-950 border-slate-800 text-slate-300'
                              }`}
                            >
                              {active ? `${idx + 1}. ` : '+ '}
                              {cp.name}
                              {sortedSites.length > 1 && selectedSiteFilter === 'ALL'
                                ? ` (${getSiteName(cp.site_id)})`
                                : ''}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs py-2.5 rounded-xl"
                    >
                      {editingTourId ? 'Enregistrer les modifications' : 'Créer le parcours'}
                    </button>
                    {editingTourId && (
                      <button
                        type="button"
                        onClick={resetTourForm}
                        className="px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs py-2.5 rounded-xl"
                      >
                        Annuler
                      </button>
                    )}
                  </div>
                </form>

                <div className="space-y-2 pt-2 border-t border-slate-800">
                  {visibleTours.length === 0 ? (
                    <div className="text-xs text-slate-400 py-3 text-center">
                      Aucun parcours programmé sur ce parking.
                    </div>
                  ) : (
                    visibleTours.map((t) => (
                      <div
                        key={t.id}
                        className={`flex items-center justify-between rounded-xl p-2.5 text-xs border ${
                          editingTourId === t.id
                            ? 'bg-indigo-950/30 border-indigo-500/60'
                            : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-white flex items-center gap-2 flex-wrap">
                            <span>{t.name}</span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300">
                              {getSiteName(t.site_id)}
                            </span>
                          </div>
                          <div className="text-slate-400 text-[11px]">
                            {(t.checkpoint_ids || []).length} pointeaux &bull; {t.expected_minutes} min &bull;{' '}
                            {t.ordered ? 'Ordre imposé' : 'Ordre libre'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Modifier ce parcours"
                            onClick={() => handleStartEditTour(t)}
                            className="p-1.5 text-slate-400 hover:text-indigo-400"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="Supprimer ce parcours"
                            onClick={() => {
                              if (editingTourId === t.id) resetTourForm();
                              onDeleteTour(t.id);
                            }}
                            className="p-1.5 text-slate-500 hover:text-red-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <h2 className="font-bold text-sm text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  Ajouter un parking ({sortedSites.length} enregistrés)
                </h2>
                <form onSubmit={handleCreateSite} className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Nom du parking"
                    value={newSite.name}
                    onChange={(e) => setNewSite({ ...newSite, name: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    placeholder="Adresse"
                    value={newSite.address}
                    onChange={(e) => setNewSite({ ...newSite, address: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="col-span-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs py-2 rounded-xl"
                  >
                    Ajouter le parking
                  </button>
                </form>
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800 max-h-[140px] overflow-y-auto">
                  {sortedSites.map((s) => (
                    <span
                      key={s.id}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300"
                    >
                      {s.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 3 : COMPTES UTILISATEURS */}
        {tab === 'accounts' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h2 className="font-bold text-sm text-white">Créer un compte utilisateur</h2>
              <form onSubmit={handleCreateAgent} className="space-y-3">
                <input
                  required
                  placeholder="Nom et prénom"
                  value={newAgent.name}
                  onChange={(e) => setNewAgent({ ...newAgent, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
                <select
                  required
                  value={resolveSiteId(newAgent.site_id)}
                  onChange={(e) => setNewAgent({ ...newAgent, site_id: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {sortedSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      Parking principal : {s.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newAgent.role}
                    onChange={(e) => setNewAgent({ ...newAgent, role: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="Agent">Agent</option>
                    <option value="Superviseur">Superviseur</option>
                    <option value="Admin">Admin</option>
                    <option value="Client">Client</option>
                  </select>
                  <input
                    required
                    maxLength={6}
                    placeholder="Code PIN (ex: 1234)"
                    value={newAgent.pin}
                    onChange={(e) => setNewAgent({ ...newAgent, pin: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs py-2.5 rounded-xl"
                >
                  Créer le compte
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <h2 className="font-bold text-sm text-white mb-3">
                Comptes enregistrés ({selectedSiteFilter === 'ALL' ? agents.length : `${visibleAgents.length} / ${agents.length}`})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="pb-2">Utilisateur</th>
                      <th className="pb-2">Parking</th>
                      <th className="pb-2">Rôle</th>
                      <th className="pb-2">Code PIN</th>
                      <th className="pb-2">Statut</th>
                      <th className="pb-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {visibleAgents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-center text-slate-400">
                          Aucun compte rattaché à ce parking.
                        </td>
                      </tr>
                    ) : (
                      visibleAgents.map((ag) => (
                        <tr key={ag.id}>
                          <td className="py-2.5 font-semibold text-white">{ag.name}</td>
                          <td className="py-2.5 text-sky-300">{getSiteName(ag.site_id)}</td>
                          <td className="py-2.5 text-slate-300">{ag.role}</td>
                          <td className="py-2.5 font-mono text-sky-300">{ag.pin}</td>
                          <td className="py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                ag.on_duty
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {ag.on_duty ? 'En service' : 'Déconnecté'}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              onClick={() => onDeleteAgent(ag.id)}
                              className="p-1 text-slate-500 hover:text-red-400"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 4 : MAIN COURANTE & EXPORT */}
        {tab === 'logs' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'ALL', label: 'Tout' },
                  { id: 'ALERTS', label: 'Anomalies & SOS' },
                  { id: 'SCAN', label: 'Scans NFC' },
                  { id: 'INCIDENT', label: 'Incidents' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setLogFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      logFilter === f.id
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                onClick={exportCsv}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" /> Exporter CSV
              </button>
            </div>

            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    ev.severity === 'critical'
                      ? 'bg-red-950/40 border-red-500/40'
                      : ev.severity === 'warning'
                      ? 'bg-amber-950/30 border-amber-500/40'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono text-slate-400">
                        {new Date(ev.created_at).toLocaleString('fr-FR')}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-sky-300">
                        {ev.type}
                      </span>
                      <span className="text-xs font-bold text-white">{ev.title}</span>
                    </div>
                    <p className="text-xs text-slate-300">{ev.details}</p>
                    <div className="text-[11px] text-slate-400 flex flex-wrap gap-3">
                      <span>Agent : {ev.agent_name}</span>
                      {ev.nfc_uid && <span className="font-mono">UID : {ev.nfc_uid}</span>}
                      {ev.distance_m != null && <span>Distance GPS : {ev.distance_m} m</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {ev.photo_data && (
                      <button
                        onClick={() => setSelectedPhoto(ev.photo_data)}
                        className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 text-sky-300 hover:bg-slate-700"
                      >
                        Voir photo
                      </button>
                    )}
                    {!ev.acknowledged && ev.severity !== 'info' && (
                      <button
                        onClick={() => onAcknowledgeEvent(ev.id)}
                        className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Acquitter
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Visionneuse photo d'incident */}
      {selectedPhoto && (
        <div
          onClick={() => setSelectedPhoto(null)}
          className="fixed inset-0 z-[2000] bg-black/85 flex items-center justify-center p-4"
        >
          <img
            src={selectedPhoto}
            alt="Preuve incident"
            className="max-h-[85vh] max-w-full rounded-2xl border border-slate-700"
          />
        </div>
      )}
    </div>
  );
}
