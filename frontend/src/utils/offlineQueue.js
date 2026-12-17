const DB_NAME = 'green_pledge_offline'
const DB_VERSION = 1
export const STORE_NAME = 'pending_uploads'
export const QUEUE_CHANGED_EVENT = 'gp-offline-queue-changed'
export const SYNC_COMPLETE_EVENT = 'gp-offline-synced'

export class OfflineStorageError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

export function getOfflineSavedMessage(lang) {
  return lang === 'ta'
    ? 'ஆஃப்லைனில் சேமிக்கப்பட்டது. இணையம் திரும்பும்போது பதிவேற்றப்படும்.'
    : 'Saved offline. It will upload when internet returns.'
}

export function getStorageErrorMessage(err, lang) {
  if (err?.code === 'QUOTA_EXCEEDED') {
    return lang === 'ta'
      ? 'சாதன சேமிப்பிடம் நிரம்பிவிட்டது. பழைய கோப்புகளை நீக்கி மீண்டும் முயற்சிக்கவும்.'
      : 'Device storage is full. Free up space and try again.'
  }
  return lang === 'ta'
    ? 'ஆஃப்லைன் சேமிப்பகம் (IndexedDB) இந்த உலாவியில் அனுமதிக்கப்படவில்லை.'
    : 'Offline storage is blocked in this browser. Connect to the internet to upload.'
}

export function isNetworkOfflineError(err) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  if (!err) return false
  if (!err.response) return true
  if (err.response.status === 503 && err.response.data?.detail === 'Offline') return true
  return false
}

function generateLocalId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `offline_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

function openOfflineDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new OfflineStorageError('UNAVAILABLE', 'IndexedDB is unavailable'))
      return
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = (e) => {
        const db = e.target.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(new OfflineStorageError('BLOCKED', 'IndexedDB open failed'))
      req.onblocked = () => reject(new OfflineStorageError('BLOCKED', 'IndexedDB blocked'))
    } catch {
      reject(new OfflineStorageError('BLOCKED', 'IndexedDB blocked'))
    }
  })
}

function emitQueueChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(QUEUE_CHANGED_EVENT))
  }
}

export async function enqueuePendingUpload(payload) {
  const db = await openOfflineDb()
  const record = {
    id: generateLocalId(),
    type: payload.type, // 'new_planting' | 'checkpoint'
    planting_id: payload.planting_id ?? null,
    user_id: payload.user_id,
    uploaded_by: payload.uploaded_by ?? payload.user_id,
    district_id: payload.district_id ?? null,
    day: payload.day,
    species: payload.species ?? '',
    species_id: payload.species_id ?? null,
    place_name: payload.place_name ?? '',
    language: payload.language ?? 'en',
    photo: payload.photo, // Blob
    photo_name: payload.photo_name || 'photo.jpg',
    photo_type: payload.photo_type || 'image/jpeg',
    lat: Number(payload.lat),
    lng: Number(payload.lng),
    captured_at: payload.captured_at || new Date().toISOString(),
    status: 'pending', // 'pending' | 'syncing' | 'failed'
  }

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      store.put(record)
      tx.oncomplete = () => {
        db.close()
        emitQueueChanged()
        resolve(record)
      }
      tx.onerror = (e) => {
        db.close()
        const name = e?.target?.error?.name || ''
        if (name === 'QuotaExceededError') {
          reject(new OfflineStorageError('QUOTA_EXCEEDED', 'Storage quota exceeded'))
        } else {
          reject(new OfflineStorageError('BLOCKED', 'Could not save offline upload'))
        }
      }
    } catch {
      db.close()
      reject(new OfflineStorageError('BLOCKED', 'Could not save offline upload'))
    }
  })
}

export async function getPendingUploads() {
  try {
    const db = await openOfflineDb()
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.getAll()
      req.onsuccess = () => {
        db.close()
        const list = Array.isArray(req.result) ? req.result : []
        list.sort((a, b) => String(a.captured_at).localeCompare(String(b.captured_at)))
        resolve(list)
      }
      req.onerror = () => {
        db.close()
        resolve([])
      }
    })
  } catch {
    return []
  }
}

export async function updatePendingUploadStatus(id, status) {
  try {
    const db = await openOfflineDb()
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      const getReq = store.get(id)
      getReq.onsuccess = () => {
        const rec = getReq.result
        if (rec) {
          rec.status = status
          store.put(rec)
        }
      }
      tx.oncomplete = () => {
        db.close()
        emitQueueChanged()
        resolve(true)
      }
      tx.onerror = () => {
        db.close()
        resolve(false)
      }
    })
  } catch {
    return false
  }
}

export async function deletePendingUpload(id) {
  try {
    const db = await openOfflineDb()
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = () => {
        db.close()
        emitQueueChanged()
        resolve(true)
      }
      tx.onerror = () => {
        db.close()
        resolve(false)
      }
    })
  } catch {
    return false
  }
}
