import React, { useState, useEffect, useRef } from 'react';
import {
  Shield,
  Radio,
  Wifi,
  WifiOff,
  AlertOctagon,
  Play,
  Square,
  CheckCircle2,
  Camera,
  MapPin,
  Nfc,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import {
  getCurrentGpsPosition,
  startGpsWatch,
  startNfcListening,
  haversineMeters,
} from '../lib/hardware';

export default function MobileApp({
  sites,
  checkpoints,
  tours,
  agents,
  onUpdateAgent,
  onAddEvent,
  onAddCheckpoint,
  isCloudConnected,
}) {
  const [selectedAgentId, setSelectedAgentId] = useState(agents[0]?.id || '');
  const [pinInput, setPinInput] = useState('');
  const [loggedAgentId, setLoggedAgentId] = useState(null);

  const [activeTourId, setActiveTourId] = useState(null);
  const [scannedCpIds, setScannedCpIds] = useState([]);
  const [nfcStatus, setNfcStatus] = useState('En attente du lecteur NFC...');
  const [lastScannedUid, setLastScannedUid] = useState('');
  const [enrollMode, setEnrollMode] = useState(false);
  const [enrollName, setEnrollName] = useState('');

  const [gps, setGps] = useState(null);
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sentineltek_offline_queue') || '[]');
    } catch {
      return [];
    }
  });

  // Formulaire incident
  const [showIncident, setShowIncident] = useState(false);
  const [incidentTitle, setIncidentTitle] = useState('');
  const [incidentDetails, setIncidentDetails] = useState('');
  const [incidentPhoto, setIncidentPhoto] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const gpsStopRef = useRef(null);
  const nfcStopRef = useRef(null);

  const currentAgent = agents.find((a) => a.id === loggedAgentId) || null;
  const activeTour = tours.find((t) => t.id === activeTourId) || null;

  // Persistance file hors-ligne
  useEffect(() => {
    localStorage.setItem('sentineltek_offline_queue', JSON.stringify(offlineQueue));
  }, [offlineQueue]);

  // Helper d'envoi événement (direct ou file hors-ligne)
  const emitEvent = (ev) => {
    if (offlineMode) {
      setOfflineQueue((prev) => [...prev, ev]);
      setFeedback({ type: 'warn', text: `Hors-ligne : "${ev.title}" stocké localement.` });
    } else {
      onAddEvent(ev);
    }
  };

  // Synchronisation automatique dès retour en ligne
  const flushOfflineQueue = () => {
    if (offlineQueue.length === 0) return;
    offlineQueue.forEach((ev) => onAddEvent(ev));
    const count = offlineQueue.length;
    setOfflineQueue([]);
    setFeedback({ type: 'ok', text: `${count} événement(s) hors-ligne synchronisé(s) !` });
  };

  useEffect(() => {
    if (!offlineMode && offlineQueue.length > 0) {
      flushOfflineQueue();
    }
  }, [offlineMode]);

  // Suivi GPS en continu quand l'agent est en service
  useEffect(() => {
    if (!currentAgent || !currentAgent.on_duty) {
      gpsStopRef.current?.();
      gpsStopRef.current = null;
      return;
    }

    let cancelled = false;
    startGpsWatch(
      (pos) => {
        if (cancelled) return;
        setGps(pos);
        if (!offlineMode) {
          onUpdateAgent(currentAgent.id, {
            lat: pos.lat,
            lng: pos.lng,
            last_seen: new Date().toISOString(),
          });
        }
      },
      () => {}
    ).then((stopFn) => {
      if (cancelled) stopFn();
      else gpsStopRef.current = stopFn;
    });

    return () => {
      cancelled = true;
      gpsStopRef.current?.();
      gpsStopRef.current = null;
    };
  }, [currentAgent?.id, currentAgent?.on_duty, offlineMode]);

  // Traitement d'un badge NFC scanné (réel ou simulé)
  const handleNfcDetected = async (uid, simulatedOutsideZone = false) => {
    if (!currentAgent) return;
    const cleanUid = (uid || '').trim().toUpperCase();
    setLastScannedUid(cleanUid);

    let pos = gps;
    if (!pos) {
      try {
        pos = await getCurrentGpsPosition();
        setGps(pos);
      } catch {
        pos = {
          lat: currentAgent.lat || sites[0]?.lat || 48.2973,
          lng: currentAgent.lng || sites[0]?.lng || 4.0744,
          accuracy: 15,
        };
      }
    }

    // Mode enrôlement d'un vrai badge NFC sur le terrain
    if (enrollMode) {
      const cpName = enrollName.trim() || `Pointeau ${cleanUid.slice(-5)}`;
      onAddCheckpoint({
        id: `cp-${Date.now()}`,
        site_id: currentAgent.site_id || sites[0]?.id || 'site-1',
        name: cpName,
        nfc_uid: cleanUid,
        lat: pos.lat,
        lng: pos.lng,
        tolerance_m: 60,
      });
      setEnrollMode(false);
      setEnrollName('');
      setFeedback({
        type: 'ok',
        text: `Badge NFC "${cpName}" (${cleanUid}) enregistré à votre position GPS !`,
      });
      return;
    }

    // Recherche du pointeau correspondant à cet UID
    const matchedCp = checkpoints.find(
      (c) => c.nfc_uid.toUpperCase() === cleanUid
    );

    if (!matchedCp) {
      emitEvent({
        id: `ev-${Date.now()}`,
        type: 'SCAN',
        severity: 'warning',
        site_id: currentAgent.site_id,
        agent_id: currentAgent.id,
        agent_name: currentAgent.name,
        title: 'Badge NFC inconnu scanné',
        details: `UID ${cleanUid} non reconnu dans la base. Utilisez "Enrôler un badge" pour l'ajouter.`,
        nfc_uid: cleanUid,
        lat: pos.lat,
        lng: pos.lng,
        distance_m: null,
        photo_data: null,
        acknowledged: false,
        created_at: new Date().toISOString(),
      });
      setFeedback({
        type: 'warn',
        text: `Badge inconnu (${cleanUid}). Activez "Enrôler un badge NFC" pour le créer !`,
      });
      return;
    }

    // Calcul distance anti-fraude GPS
    const effectiveLat = simulatedOutsideZone ? matchedCp.lat + 0.0022 : pos.lat;
    const effectiveLng = simulatedOutsideZone ? matchedCp.lng + 0.0015 : pos.lng;
    const distance = haversineMeters(effectiveLat, effectiveLng, matchedCp.lat, matchedCp.lng);
    const outOfZone = distance != null && distance > (matchedCp.tolerance_m || 60);

    // Contrôle ordre du parcours
    let outOfOrder = false;
    if (activeTour && activeTour.ordered) {
      const expectedId = activeTour.checkpoint_ids[scannedCpIds.length];
      if (expectedId && expectedId !== matchedCp.id) {
        outOfOrder = true;
      }
    }

    const severity = outOfZone || outOfOrder ? 'warning' : 'info';
    const flags = [];
    if (outOfZone) flags.push(`Hors périmètre GPS (${distance}m > ${matchedCp.tolerance_m}m)`);
    if (outOfOrder) flags.push('Pointeau scanné hors ordre');

    emitEvent({
      id: `ev-${Date.now()}`,
      type: 'SCAN',
      severity,
      site_id: matchedCp.site_id,
      agent_id: currentAgent.id,
      agent_name: currentAgent.name,
      title: `Scan NFC : ${matchedCp.name}`,
      details:
        flags.length > 0
          ? `Anomalie détectée : ${flags.join(' • ')}`
          : `Passage conforme (${distance ?? 0} m du pointeau).`,
      nfc_uid: cleanUid,
      lat: effectiveLat,
      lng: effectiveLng,
      distance_m: distance,
      photo_data: null,
      acknowledged: severity === 'info',
      created_at: new Date().toISOString(),
    });

    if (!offlineMode) {
      onUpdateAgent(currentAgent.id, {
        lat: effectiveLat,
        lng: effectiveLng,
        last_seen: new Date().toISOString(),
      });
    }

    if (activeTour && !scannedCpIds.includes(matchedCp.id)) {
      const nextScanned = [...scannedCpIds, matchedCp.id];
      setScannedCpIds(nextScanned);
      if (nextScanned.length >= activeTour.checkpoint_ids.length) {
        emitEvent({
          id: `ev-end-${Date.now()}`,
          type: 'TOUR_END',
          severity: 'info',
          site_id: activeTour.site_id,
          agent_id: currentAgent.id,
          agent_name: currentAgent.name,
          title: `Ronde terminée : ${activeTour.name}`,
          details: `${nextScanned.length}/${activeTour.checkpoint_ids.length} pointeaux validés.`,
          nfc_uid: null,
          lat: effectiveLat,
          lng: effectiveLng,
          distance_m: null,
          photo_data: null,
          acknowledged: true,
          created_at: new Date().toISOString(),
        });
      }
    }

    setFeedback({
      type: severity === 'info' ? 'ok' : 'warn',
      text:
        flags.length > 0
          ? `${matchedCp.name} : ${flags.join(' | ')}`
          : `Validé : ${matchedCp.name} (${distance ?? 0}m)`,
    });
  };

  // Référence fraîche pour le callback NFC natif
  const nfcHandlerRef = useRef(handleNfcDetected);
  nfcHandlerRef.current = handleNfcDetected;

  // Activation du lecteur NFC matériel dès que l'agent est connecté
  useEffect(() => {
    if (!currentAgent) return;
    let active = true;
    startNfcListening(
      ({ uid }) => {
        if (active) nfcHandlerRef.current(uid, false);
      },
      (msg) => {
        if (active) setNfcStatus(msg);
      }
    ).then(({ stop }) => {
      if (!active) stop();
      else nfcStopRef.current = stop;
    });

    return () => {
      active = false;
      nfcStopRef.current?.();
      nfcStopRef.current = null;
    };
  }, [currentAgent?.id]);

  // Connexion agent par code PIN
  const handleLogin = (e) => {
    e.preventDefault();
    const ag = agents.find((a) => a.id === selectedAgentId);
    if (!ag) return;
    if (pinInput && pinInput !== ag.pin) {
      setFeedback({ type: 'warn', text: `Code PIN incorrect (PIN de ${ag.name} : ${ag.pin})` });
      return;
    }
    setLoggedAgentId(ag.id);
    setPinInput('');
    setFeedback(null);
  };

  const toggleShift = async () => {
    if (!currentAgent) return;
    const nextDuty = !currentAgent.on_duty;
    let pos = gps;
    if (nextDuty) {
      try {
        pos = await getCurrentGpsPosition();
        setGps(pos);
      } catch {
        // garde dernière position
      }
    }
    onUpdateAgent(currentAgent.id, {
      on_duty: nextDuty,
      lat: pos?.lat ?? currentAgent.lat,
      lng: pos?.lng ?? currentAgent.lng,
      last_seen: new Date().toISOString(),
    });
    emitEvent({
      id: `ev-shift-${Date.now()}`,
      type: 'SHIFT',
      severity: 'info',
      site_id: currentAgent.site_id,
      agent_id: currentAgent.id,
      agent_name: currentAgent.name,
      title: nextDuty ? 'Prise de service' : 'Fin de service',
      details: nextDuty
        ? 'Suivi GPS actif pendant la vacation.'
        : 'Vacation clôturée, suivi GPS désactivé.',
      nfc_uid: null,
      lat: pos?.lat ?? currentAgent.lat,
      lng: pos?.lng ?? currentAgent.lng,
      distance_m: null,
      photo_data: null,
      acknowledged: true,
      created_at: new Date().toISOString(),
    });
    if (!nextDuty) {
      setActiveTourId(null);
      setScannedCpIds([]);
    }
  };

  const triggerSos = () => {
    if (!currentAgent) return;
    onUpdateAgent(currentAgent.id, {
      sos_active: true,
      on_duty: true,
      lat: gps?.lat ?? currentAgent.lat,
      lng: gps?.lng ?? currentAgent.lng,
      last_seen: new Date().toISOString(),
    });
    emitEvent({
      id: `ev-sos-${Date.now()}`,
      type: 'SOS',
      severity: 'critical',
      site_id: currentAgent.site_id,
      agent_id: currentAgent.id,
      agent_name: currentAgent.name,
      title: 'ALERTE SOS / PTI DÉCLENCHÉE',
      details: `Appel d'urgence immédiat depuis le terminal Android de ${currentAgent.name}.`,
      nfc_uid: null,
      lat: gps?.lat ?? currentAgent.lat,
      lng: gps?.lng ?? currentAgent.lng,
      distance_m: null,
      photo_data: null,
      acknowledged: false,
      created_at: new Date().toISOString(),
    });
    setFeedback({ type: 'warn', text: 'ALERTE SOS ENVOYÉE AU POSTE DE SUPERVISION !' });
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setIncidentPhoto(reader.result);
    reader.readAsDataURL(file);
  };

  const submitIncident = (e) => {
    e.preventDefault();
    if (!incidentTitle.trim() || !currentAgent) return;
    emitEvent({
      id: `ev-inc-${Date.now()}`,
      type: 'INCIDENT',
      severity: 'warning',
      site_id: currentAgent.site_id,
      agent_id: currentAgent.id,
      agent_name: currentAgent.name,
      title: `Incident : ${incidentTitle.trim()}`,
      details: incidentDetails.trim() || 'Signalé depuis SentinelTek mPost.',
      nfc_uid: null,
      lat: gps?.lat ?? currentAgent.lat,
      lng: gps?.lng ?? currentAgent.lng,
      distance_m: null,
      photo_data: incidentPhoto,
      acknowledged: false,
      created_at: new Date().toISOString(),
    });
    setIncidentTitle('');
    setIncidentDetails('');
    setIncidentPhoto(null);
    setShowIncident(false);
    setFeedback({ type: 'ok', text: 'Rapport d’incident transmis au portail web.' });
  };

  // Écran de connexion agent
  if (!currentAgent) {
    return (
      <div className="min-h-full bg-slate-950 flex flex-col items-center justify-center p-5">
        <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Shield className="w-8 h-8" />
            </div>
            <h1 className="text-lg font-extrabold text-white">SentinelTek mPost</h1>
            <p className="text-xs text-slate-400">
              Terminal Android de contrôle de rondes NFC &amp; GPS
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Compte agent</label>
              <select
                value={selectedAgentId}
                onChange={(e) => setSelectedAgentId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-sm text-white"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.role} — PIN: {a.pin})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Code PIN (optionnel pour test rapide)
              </label>
              <input
                type="password"
                inputMode="numeric"
                placeholder="Ex: 1234"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-sm text-white font-mono"
              />
            </div>

            {feedback && (
              <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              className="w-full bg-sky-600 hover:bg-sky-500 text-white font-bold py-3 rounded-xl text-sm shadow-lg"
            >
              Ouvrir la session agent
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 max-w-md mx-auto w-full border-x border-slate-800/70">
      {/* Barre supérieure mobile */}
      <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between">
        <div>
          <div className="text-sm font-bold text-white flex items-center gap-1.5">
            {currentAgent.name}
            <span
              className={`w-2 h-2 rounded-full ${
                currentAgent.on_duty ? 'bg-emerald-400' : 'bg-slate-500'
              }`}
            />
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-2">
            <span>{isCloudConnected ? 'Cloud Live' : 'Mode Local'}</span>
            {gps && (
              <span>
                &bull; GPS &plusmn;{gps.accuracy}m
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setOfflineMode(!offlineMode)}
            title="Basculer mode hors-ligne"
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ${
              offlineMode
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
            }`}
          >
            {offlineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            {offlineMode ? `OFF (${offlineQueue.length})` : '4G'}
          </button>

          <button
            onClick={triggerSos}
            className="bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 shadow-lg shadow-red-600/30"
          >
            <AlertOctagon className="w-4 h-4" /> SOS
          </button>
        </div>
      </div>

      {/* Corps scrollable */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {feedback && (
          <div
            className={`p-3 rounded-xl text-xs font-medium border ${
              feedback.type === 'ok'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Prise / Fin de service */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Statut vacation</div>
            <div className="text-sm font-bold text-white">
              {currentAgent.on_duty ? 'En service (GPS actif)' : 'Hors service'}
            </div>
          </div>
          <button
            onClick={toggleShift}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              currentAgent.on_duty
                ? 'bg-slate-800 text-red-300 border border-red-500/30'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {currentAgent.on_duty ? (
              <>
                <Square className="w-3.5 h-3.5" /> Fin de service
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" /> Prendre le service
              </>
            )}
          </button>
        </div>

        {/* Statut NFC natif + Enrôlement de vrais tags NFC */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
              <Nfc className="w-4 h-4" /> Lecteur NFC
            </div>
            <button
              onClick={() => setEnrollMode(!enrollMode)}
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1 ${
                enrollMode
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              {enrollMode ? 'Annuler enrôlement' : 'Enrôler un badge'}
            </button>
          </div>

          <p className="text-[11px] text-slate-400">{nfcStatus}</p>

          {enrollMode && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 space-y-2">
              <div className="text-xs font-semibold text-amber-200">
                Mode enrôlement actif : nommez le pointeau puis approchez un badge NFC du dos du téléphone.
              </div>
              <input
                placeholder="Nom du nouveau pointeau (ex: Entrée Bureau)"
                value={enrollName}
                onChange={(e) => setEnrollName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
          )}

          {lastScannedUid && (
            <div className="text-[11px] font-mono text-slate-300 bg-slate-950 rounded-lg px-3 py-1.5">
              Dernier UID lu : {lastScannedUid}
            </div>
          )}
        </div>

        {/* Parcours de ronde */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Parcours programmés
            </h3>
            {activeTour && (
              <button
                onClick={() => {
                  setActiveTourId(null);
                  setScannedCpIds([]);
                }}
                className="text-[11px] text-red-400 font-semibold"
              >
                Arrêter ronde
              </button>
            )}
          </div>

          {!activeTour ? (
            <div className="space-y-2">
              {tours.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    if (!currentAgent.on_duty) toggleShift();
                    setActiveTourId(t.id);
                    setScannedCpIds([]);
                    emitEvent({
                      id: `ev-start-${Date.now()}`,
                      type: 'TOUR_START',
                      severity: 'info',
                      site_id: t.site_id,
                      agent_id: currentAgent.id,
                      agent_name: currentAgent.name,
                      title: `Début de ronde : ${t.name}`,
                      details: `${t.checkpoint_ids.length} pointeaux à valider (${t.ordered ? 'ordre imposé' : 'ordre libre'}).`,
                      nfc_uid: null,
                      lat: gps?.lat ?? currentAgent.lat,
                      lng: gps?.lng ?? currentAgent.lng,
                      distance_m: null,
                      photo_data: null,
                      acknowledged: true,
                      created_at: new Date().toISOString(),
                    });
                  }}
                  className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-between"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{t.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {t.checkpoint_ids.length} pointeaux &bull; {t.expected_minutes} min &bull;{' '}
                      {t.ordered ? 'Ordre imposé' : 'Ordre libre'}
                    </div>
                  </div>
                  <Play className="w-4 h-4 text-sky-400 shrink-0" />
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-sky-300">{activeTour.name}</span>
                <span className="text-slate-300 font-mono">
                  {scannedCpIds.length}/{activeTour.checkpoint_ids.length}
                </span>
              </div>

              <div className="space-y-2">
                {activeTour.checkpoint_ids.map((cpId, index) => {
                  const cp = checkpoints.find((c) => c.id === cpId);
                  if (!cp) return null;
                  const done = scannedCpIds.includes(cp.id);
                  return (
                    <div
                      key={cp.id}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                        done
                          ? 'bg-emerald-500/10 border-emerald-500/30'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {index + 1}. {cp.name}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">{cp.nfc_uid}</div>
                      </div>
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      ) : (
                        <button
                          onClick={() => handleNfcDetected(cp.nfc_uid, false)}
                          className="shrink-0 text-[11px] font-semibold bg-sky-600/20 text-sky-300 border border-sky-500/30 px-2.5 py-1 rounded-lg"
                        >
                          Simuler scan
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bouton Incident + Caméra */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <button
            onClick={() => setShowIncident(!showIncident)}
            className="w-full py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold text-xs flex items-center justify-center gap-2"
          >
            <Camera className="w-4 h-4" />
            {showIncident ? 'Masquer le formulaire' : 'Déclarer un incident + Photo'}
          </button>

          {showIncident && (
            <form onSubmit={submitIncident} className="space-y-2.5 pt-1">
              <input
                required
                placeholder="Objet (ex: Porte coupe-feu ouverte)"
                value={incidentTitle}
                onChange={(e) => setIncidentTitle(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={2}
                placeholder="Observations terrain..."
                value={incidentDetails}
                onChange={(e) => setIncidentDetails(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
              <label className="block w-full text-center py-2 rounded-xl bg-slate-950 border border-dashed border-slate-700 text-xs text-slate-300 cursor-pointer">
                {incidentPhoto ? 'Photo jointe (cliquez pour changer)' : 'Prendre / joindre une photo'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
              >
                Envoyer le rapport d&apos;incident
              </button>
            </form>
          )}
        </div>

        {/* Déconnexion agent */}
        <button
          onClick={() => setLoggedAgentId(null)}
          className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 text-xs font-semibold"
        >
          Changer de compte agent
        </button>
      </div>
    </div>
  );
}
