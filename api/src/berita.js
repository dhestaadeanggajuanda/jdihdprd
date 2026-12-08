// Berita di backend JDIH (tabel `berita`): fungsi murni. Terbit bila status = 1. Isi berupa HTML dari
// editor: di detail dibersihkan `cleanHtml` (tanpa gambar sisip dan gaya), di daftar dijadikan
// ringkasan teks polos. Gambar utama = nama berkas di folder berkas dokumen.
import { cleanHtml, htmlToText } from './html.js'
import { IMAGE_EXT, extOf, safeFileName } from './files.js'
import { dateOnly, tidyTitle } from './util.js'

const RINGKASAN_MAKS = 200
const ISI_MAKS = 200_000

/** Ringkasan teks polos, dipotong di batas kata dan diberi elipsis. */
export function ringkasTeks(isi, maks = RINGKASAN_MAKS) {
  const teks = htmlToText(isi).replace(/\s+/g, ' ').trim()
  if (teks.length <= maks) return teks
  const potong = teks.slice(0, maks)
  const spasi = potong.lastIndexOf(' ')
  return `${(spasi > maks * 0.6 ? potong.slice(0, spasi) : potong).replace(/[\s,.;:!?-]+$/, '')}…`
}

/**
 * Nama berkas gambar yang aman dari kolom `image`: hanya segmen terakhir jalur (sisa jalur lama
 * atau URL localhost dibuang), harus lolos safeFileName dan berekstensi gambar. Selain itu null.
 */
export function namaGambar(image) {
  const base = String(image ?? '')
    .trim()
    .split(/[\\/]/)
    .pop()
  const name = safeFileName(base)
  return name && IMAGE_EXT.has(extOf(name)) ? name : null
}

export function toBeritaRingkas(row) {
  return {
    id: String(row.id),
    judul: tidyTitle(row.judul),
    tanggal: dateOnly(row.tanggal),
    ringkasan: ringkasTeks(row.isi_awal ?? row.isi),
    gambar: namaGambar(row.image) !== null
  }
}

export function toBeritaDetail(row) {
  return {
    id: String(row.id),
    judul: tidyTitle(row.judul),
    tanggal: dateOnly(row.tanggal),
    isi_html: cleanHtml(row.isi).slice(0, ISI_MAKS),
    gambar: namaGambar(row.image) !== null
  }
}
