// Berita gabungan: Media Center (WordPress, news.js) dan berita yang diterbitkan di
// backend JDIH (API, getBeritaJdih). Satu sumber gagal tidak mematikan yang lain;
// keduanya gagal melempar galat. Tanpa deduplikasi antarsumber.

import { getBeritaJdih, beritaGambarUrl } from './api.js'
import { HttpError } from './http.js'
import { fetchNews } from './news.js'

/** Berita JDIH dari API menjadi bentuk kartu yang sama dengan berita Media Center. */
export function jdihToPost(item) {
  return {
    key: `jdih-${item.id}`,
    sumber: 'jdih',
    id: item.id,
    date: item.tanggal,
    title: item.judul,
    excerpt: item.ringkasan,
    image: item.gambar
      ? { url: beritaGambarUrl(item.id), width: null, height: null }
      : null,
    // Dibuka di dalam aplikasi (rute /berita/:id), bukan tautan keluar.
    to: `/berita/${item.id}`
  }
}

/** Terbaru dulu (tanggal kosong paling akhir); seri tanggal menurut kunci, menurun. */
export function mergeBerita(groups, limit) {
  return groups
    .flat()
    .sort((a, b) => {
      const da = a.date ?? ''
      const db = b.date ?? ''
      if (da !== db) return da < db ? 1 : -1
      return a.key < b.key ? 1 : a.key > b.key ? -1 : 0
    })
    .slice(0, limit)
}

/**
 * @param {{ sumber?: 'semua'|'mc'|'jdih', limit?: number, signal?: AbortSignal }} [opts]
 * @returns {Promise<{ posts: Array, hasMore: boolean, gagal: Array<'mc'|'jdih'>, topikSebagian: boolean }>}
 *   `gagal` memuat sumber yang gagal dimuat padahal diminta; `topikSebagian` bila sebagian
 *   topik Media Center gagal (hasil Media Center tetap ditampilkan).
 */
export async function fetchBerita({
  sumber = 'semua',
  limit = 6,
  signal
} = {}) {
  const tugas = []
  if (sumber !== 'jdih') tugas.push(['mc', fetchNews({ limit, signal })])
  if (sumber !== 'mc')
    tugas.push([
      'jdih',
      getBeritaJdih({ perPage: Math.min(limit, 50), signal })
    ])

  const hasil = await Promise.allSettled(tugas.map(t => t[1]))
  if (signal?.aborted) throw new HttpError('aborted')

  const gagal = []
  const posts = []
  let hasMore = false
  let topikSebagian = false
  hasil.forEach((r, i) => {
    const nama = tugas[i][0]
    if (r.status === 'rejected') {
      gagal.push(nama)
      return
    }
    if (nama === 'mc') {
      posts.push(r.value.posts)
      hasMore ||= r.value.hasMore
      topikSebagian = r.value.partial
    } else {
      posts.push(r.value.items.map(jdihToPost))
      hasMore ||= r.value.meta.total > r.value.items.length
    }
  })

  if (gagal.length === tugas.length) {
    const first = hasil.find(r => r.status === 'rejected')?.reason
    throw first instanceof HttpError ? first : new HttpError('network')
  }

  const jumlah = posts.reduce((n, g) => n + g.length, 0)
  return {
    posts: mergeBerita(posts, limit),
    hasMore: hasMore || jumlah > limit,
    gagal,
    topikSebagian
  }
}
