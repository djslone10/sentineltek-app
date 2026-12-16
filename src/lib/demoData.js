export const INITIAL_SITES = [
  {
    id: 'site-1',
    name: 'Parc Logistique Aube Nord',
    address: 'Zone Industrielle, 10000 Troyes',
    lat: 48.2973,
    lng: 4.0744,
  },
];

export const INITIAL_CHECKPOINTS = [
  {
    id: 'cp-1',
    site_id: 'site-1',
    name: 'Portail Principal Entrée',
    nfc_uid: '04:A1:2B:3C:01',
    lat: 48.2978,
    lng: 4.0735,
    tolerance_m: 80,
  },
  {
    id: 'cp-2',
    site_id: 'site-1',
    name: 'Quai Chargement Sud',
    nfc_uid: '04:A1:2B:3C:02',
    lat: 48.2966,
    lng: 4.0752,
    tolerance_m: 80,
  },
  {
    id: 'cp-3',
    site_id: 'site-1',
    name: 'Local Serveurs & TGBT',
    nfc_uid: '04:A1:2B:3C:03',
    lat: 48.2971,
    lng: 4.0748,
    tolerance_m: 80,
  },
  {
    id: 'cp-4',
    site_id: 'site-1',
    name: 'Issue de Secours Est',
    nfc_uid: '04:A1:2B:3C:04',
    lat: 48.2981,
    lng: 4.076,
    tolerance_m: 80,
  },
];

export const INITIAL_TOURS = [
  {
    id: 'tour-1',
    site_id: 'site-1',
    name: 'Ronde Périmétrique Complète',
    ordered: true,
    expected_minutes: 25,
    checkpoint_ids: ['cp-1', 'cp-2', 'cp-3', 'cp-4'],
  },
  {
    id: 'tour-2',
    site_id: 'site-1',
    name: 'Ronde Fermeture Technique',
    ordered: false,
    expected_minutes: 15,
    checkpoint_ids: ['cp-3', 'cp-4'],
  },
];

export const INITIAL_AGENTS = [
  {
    id: 'ag-1',
    name: 'Karim Benali',
    role: 'Agent',
    pin: '1234',
    site_id: 'site-1',
    on_duty: false,
    sos_active: false,
    lat: 48.2975,
    lng: 4.074,
    battery: 94,
    last_seen: new Date().toISOString(),
  },
  {
    id: 'ag-2',
    name: 'Sophie Laurent',
    role: 'Superviseur',
    pin: '0000',
    site_id: 'site-1',
    on_duty: false,
    sos_active: false,
    lat: 48.2973,
    lng: 4.0744,
    battery: 100,
    last_seen: new Date().toISOString(),
  },
  {
    id: 'ag-3',
    name: 'Marc Dupont',
    role: 'Admin',
    pin: '9999',
    site_id: 'site-1',
    on_duty: false,
    sos_active: false,
    lat: 48.2973,
    lng: 4.0744,
    battery: 100,
    last_seen: new Date().toISOString(),
  },
];

export const INITIAL_EVENTS = [
  {
    id: 'ev-init-1',
    type: 'SHIFT',
    severity: 'info',
    site_id: 'site-1',
    agent_id: 'ag-2',
    agent_name: 'Sophie Laurent',
    title: 'Initialisation du poste de supervision',
    details: 'Portail SentinelTek Post prêt. Connectez Supabase pour synchroniser PC et Android en temps réel.',
    nfc_uid: null,
    lat: 48.2973,
    lng: 4.0744,
    distance_m: null,
    photo_data: null,
    acknowledged: true,
    created_at: new Date().toISOString(),
  },
];
