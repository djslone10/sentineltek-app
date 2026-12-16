import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { CapacitorNfc } from '@capgo/capacitor-nfc';

export function isNativeAndroid() {
  return Capacitor.isNativePlatform();
}

/**
 * Calcule la distance en mètres entre deux coordonnées GPS (formule de Haversine)
 */
export function haversineMeters(lat1, lng1, lat2, lng2) {
  if (
    lat1 == null ||
    lng1 == null ||
    lat2 == null ||
    lng2 == null ||
    Number.isNaN(lat1) ||
    Number.isNaN(lat2)
  ) {
    return null;
  }
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Formate un UID NFC (tableau d'octets ou chaîne) en hexadécimal lisible "04:A1:2B:3C"
 */
export function formatNfcUid(rawId) {
  if (!rawId) return '';
  if (typeof rawId === 'string') {
    return rawId.toUpperCase();
  }
  if (Array.isArray(rawId) || rawId instanceof Uint8Array) {
    return Array.from(rawId)
      .map((b) => ((b & 0xff) >>> 0).toString(16).padStart(2, '0').toUpperCase())
      .join(':');
  }
  return String(rawId).toUpperCase();
}

/**
 * Tente d'extraire le texte NDEF si présent sur un tag NFC
 */
function extractNdefText(ndefMessage) {
  try {
    if (!Array.isArray(ndefMessage) || ndefMessage.length === 0) return '';
    const first = ndefMessage[0];
    if (!first || !first.payload) return '';
    const bytes = Array.isArray(first.payload)
      ? new Uint8Array(first.payload)
      : first.payload;
    if (bytes.length > 3 && first.tnf === 1) {
      const langLen = bytes[0] & 0x3f;
      return new TextDecoder().decode(bytes.slice(1 + langLen)).trim();
    }
    return new TextDecoder().decode(bytes).trim();
  } catch {
    return '';
  }
}

/**
 * Obtient la position GPS actuelle (Capacitor natif sur APK, sinon navigateur)
 */
export async function getCurrentGpsPosition() {
  if (Capacitor.isNativePlatform()) {
    let perm = await Geolocation.checkPermissions();
    if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
      perm = await Geolocation.requestPermissions();
    }
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 10000,
    });
    return {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy || 0),
    };
  }

  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Géolocalisation non supportée par ce navigateur.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
        }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    );
  });
}

/**
 * Démarre le suivi GPS continu et retourne une fonction stop()
 */
export async function startGpsWatch(onPosition, onError) {
  if (Capacitor.isNativePlatform()) {
    try {
      let perm = await Geolocation.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        perm = await Geolocation.requestPermissions();
      }
      const watchId = await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
        (pos, err) => {
          if (err) {
            onError?.(err);
            return;
          }
          if (pos) {
            onPosition({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: Math.round(pos.coords.accuracy || 0),
            });
          }
        }
      );
      return () => {
        Geolocation.clearWatch({ id: watchId }).catch(() => {});
      };
    } catch (e) {
      onError?.(e);
      return () => {};
    }
  }

  if (!navigator.geolocation) {
    onError?.(new Error('GPS indisponible sur cet appareil'));
    return () => {};
  }

  const watchId = navigator.geolocation.watchPosition(
    (pos) =>
      onPosition({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy || 0),
      }),
    (err) => onError?.(err),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
  );

  return () => navigator.geolocation.clearWatch(watchId);
}

/**
 * Démarre l'écoute NFC matérielle (APK Capacitor NFC ou Chrome Android Web NFC)
 * Retourne { mode: 'native'|'web'|'unsupported', stop: () => void }
 */
export async function startNfcListening(onTagRead, onStatus) {
  // 1. Mode natif Android APK (@capgo/capacitor-nfc)
  if (Capacitor.isNativePlatform()) {
    try {
      const { supported } = await CapacitorNfc.isSupported();
      if (!supported) {
        onStatus?.('Capteur NFC absent sur ce téléphone.');
        return { mode: 'unsupported', stop: () => {} };
      }

      const listener = await CapacitorNfc.addListener('nfcEvent', (event) => {
        const tag = event?.tag || event;
        const uid = formatNfcUid(tag?.id);
        const text = extractNdefText(tag?.ndefMessage);
        if (uid || text) {
          onTagRead({ uid: uid || text, text, raw: event });
        }
      });

      await CapacitorNfc.startScanning({
        invalidateAfterFirstRead: false,
        alertMessage: 'Approchez le dos du téléphone du pointeau NFC...',
      });

      onStatus?.('Lecteur NFC natif Android actif — approchez un badge.');
      return {
        mode: 'native',
        stop: async () => {
          try {
            await CapacitorNfc.stopScanning();
            await listener.remove();
          } catch {
            // ignore
          }
        },
      };
    } catch (err) {
      onStatus?.(`Erreur NFC natif : ${err?.message || 'Activez le NFC dans Android'}`);
      return { mode: 'unsupported', stop: () => {} };
    }
  }

  // 2. Mode navigateur Chrome Android (Web NFC API)
  if (typeof window !== 'undefined' && 'NDEFReader' in window) {
    try {
      const abortController = new AbortController();
      const ndef = new window.NDEFReader();
      await ndef.scan({ signal: abortController.signal });
      ndef.onreading = (event) => {
        const uid = formatNfcUid(event.serialNumber);
        let text = '';
        try {
          for (const record of event.message.records) {
            if (record.recordType === 'text') {
              text = new TextDecoder(record.encoding || 'utf-8').decode(record.data);
            }
          }
        } catch {
          // ignore
        }
        onTagRead({ uid: uid || text, text, raw: event });
      };
      onStatus?.('Web NFC Chrome actif — approchez un pointeau.');
      return {
        mode: 'web',
        stop: () => abortController.abort(),
      };
    } catch (err) {
      onStatus?.(`Web NFC bloqué ou inactif : ${err?.message || ''}`);
      return { mode: 'unsupported', stop: () => {} };
    }
  }

  onStatus?.('NFC matériel disponible uniquement sur Android (mode simulation actif).');
  return { mode: 'unsupported', stop: () => {} };
}
