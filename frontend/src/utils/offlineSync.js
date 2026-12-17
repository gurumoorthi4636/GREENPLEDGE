import axios from 'axios'
import { API } from '../config'
import {
  getPendingUploads,
  updatePendingUploadStatus,
  deletePendingUpload,
  SYNC_COMPLETE_EVENT,
} from './offlineQueue'

let isSyncing = false

export async function syncPendingUploads(onProgress) {
  if (isSyncing) return null
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null

  const items = await getPendingUploads()
  if (!items || items.length === 0) return { synced: 0, failed: 0, total: 0 }

  isSyncing = true
  let synced = 0
  let failed = 0

  try {
    for (let i = 0; i < items.length; i++) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) break

      const item = items[i]
      onProgress?.({ status: 'syncing', current: i + 1, total: items.length })
      await updatePendingUploadStatus(item.id, 'syncing')

      try {
        const fd = new FormData()
        const photoBlob = item.photo instanceof Blob
          ? item.photo
          : new Blob([item.photo], { type: item.photo_type || 'image/jpeg' })

        fd.append('user_id', String(item.user_id))
        fd.append('uploaded_by', String(item.uploaded_by ?? item.user_id))
        fd.append('lat', String(item.lat))
        fd.append('lng', String(item.lng))
        fd.append('place_name', item.place_name || '')
        fd.append('language', item.language || 'en')
        fd.append('captured_at', item.captured_at)
        fd.append('is_offline_sync', '1')
        fd.append('photo', photoBlob, item.photo_name || 'photo.jpg')

        if (item.type === 'new_planting') {
          fd.append('species_id', String(item.species_id ?? item.species))
          fd.append('district_id', String(item.district_id))
          await axios.post(`${API}/plantings/start-with-photo`, fd)
        } else {
          fd.append('day', String(item.day))
          await axios.post(`${API}/plantings/${item.planting_id}/checkpoint`, fd)
        }

        await deletePendingUpload(item.id)
        synced += 1
      } catch {
        await updatePendingUploadStatus(item.id, 'failed')
        failed += 1
      }
    }

    if (synced > 0 && failed === 0) {
      onProgress?.({ status: 'done', current: items.length, total: items.length })
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SYNC_COMPLETE_EVENT))
      }
    } else if (synced > 0) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SYNC_COMPLETE_EVENT))
      }
      onProgress?.({ status: 'idle', current: 0, total: 0 })
    } else {
      onProgress?.({ status: 'idle', current: 0, total: 0 })
    }

    return { synced, failed, total: items.length }
  } finally {
    isSyncing = false
  }
}
