// Survei Kepuasan Masyarakat (SKM): fungsi murni. Sumber data = artikel hukum (tipe 3) berjenis
// "Indeks Kepuasan Masyarakat" (kode jenis dapat diganti lewat SKM_JENIS). Satu dokumen = satu
// laporan, biasanya per semester; satu tahun bisa punya lebih dari satu laporan.
import { htmlToText } from './html.js'
import { cleanText, dateOnly, tidyTitle } from './util.js'
import { IMAGE_EXT, extOf, isRestricted, resolveLampiran } from './files.js'

const MUTU_NAMA = Object.freeze({
  A: 'Sangat baik',
  B: 'Baik',
  C: 'Kurang baik',
  D: 'Tidak baik'
})

const RE_IKM = /^nilai\s+ikm\s*[:=]\s*(\d{1,3}(?:[.,]\d{1,2})?)$/i
const RE_MUTU =
  /^mutu(?:\s+pelayanan)?\s*[:=]\s*([A-D])\s*(?:\(\s*([^()]{1,30}?)\s*\))?$/i
// Dua baris angka hanya dicari di awal isian; di tengah teks dibiarkan sebagai kalimat biasa.
const BARIS_DIPINDAI = 4
const MAKS_PARAGRAF = 12
const MAKS_PANJANG_PARAGRAF = 2000

const ROMAWI = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' }
const romawi = s => ROMAWI[s] ?? s.toUpperCase()

/**
 * Label periode dari judul laporan ("... Semester II Tahun 2025" -> "Semester II"). Hanya hiasan:
 * tanpa kecocokan hasilnya null dan klien memakai "Laporan N".
 */
export function periodeLabel(judul) {
  const t = String(judul ?? '')
  const sem = /\bsemester\s+(ii|i|1|2)\b/i.exec(t)
  if (sem) return `Semester ${romawi(sem[1])}`
  const tw = /\btriwulan\s+(iv|iii|ii|i|[1-4])\b/i.exec(t)
  if (tw) return `Triwulan ${romawi(tw[1])}`
  return null
}

/**
 * Membaca isian Abstrak. Dua baris opsional di awal dibaca sebagai angka sorot:
 *   Nilai IKM: 84,52
 *   Mutu: B (Baik)
 * Baris lain menjadi paragraf ringkasan (satu baris = satu paragraf). Bila baris angka tidak
 * sesuai pola atau di luar rentang, ia tetap menjadi teks ringkasan dan ubinnya tidak tampil.
 */
export function bacaAbstrak(abstrak) {
  const baris = htmlToText(abstrak).split('\n')
  let ikm = null
  let mutu = null
  let dipindai = 0
  for (let i = 0; i < baris.length && dipindai < BARIS_DIPINDAI; i++) {
    const b = baris[i]
    if (b === '') continue
    dipindai++
    const a = RE_IKM.exec(b)
    if (a && ikm === null) {
      const n = Number(a[1].replace(',', '.'))
      if (n >= 0 && n <= 100) {
        ikm = n
        baris[i] = ''
        continue
      }
    }
    const m = RE_MUTU.exec(b)
    if (m && mutu === null) {
      const huruf = m[1].toUpperCase()
      mutu = { huruf, keterangan: cleanText(m[2]) ?? MUTU_NAMA[huruf] }
      baris[i] = ''
    }
  }
  const ringkasan = baris
    .map(b => b.trim().slice(0, MAKS_PANJANG_PARAGRAF))
    .filter(Boolean)
    .slice(0, MAKS_PARAGRAF)
  return { ikm, mutu, ringkasan }
}

/**
 * Memilih berkas laporan dari lampiran (urutan lampiran dipertahankan; yang dibatasi dilewati):
 *  - pdf: lampiran PDF pertama (lokal atau pada host yang diizinkan; diunduh lewat rute lampiran)
 *  - gambar: lampiran gambar lokal pertama (png/jpg/webp/gif; SVG tidak pernah disajikan)
 */
export function pilihBerkas(lampiran, redirectHosts) {
  let pdf = null
  let gambar = null
  for (const l of lampiran ?? []) {
    if (isRestricted(l.akses_lampiran, l.pembatasan_lampiran)) continue
    const src = resolveLampiran(l.url_lampiran, redirectHosts)
    if (!src) continue
    const ext = extOf(
      src.kind === 'local' ? src.name : new URL(src.url).pathname
    )
    const berkas = {
      lampiran_id: String(l.id),
      nama: cleanText(l.judul_lampiran) ?? ''
    }
    if (ext === 'pdf' && pdf === null) pdf = berkas
    else if (src.kind === 'local' && IMAGE_EXT.has(ext) && gambar === null)
      gambar = berkas
  }
  return { pdf, gambar }
}

export function toLaporan(row, { lampiran, redirectHosts }) {
  const { ikm, mutu, ringkasan } = bacaAbstrak(row.abstrak)
  const { pdf, gambar } = pilihBerkas(lampiran?.get(row.id), redirectHosts)
  return {
    id: String(row.id),
    judul: tidyTitle(row.judul),
    periode: periodeLabel(row.judul),
    tanggal_terbit: dateOnly(row.tanggal_penetapan) ?? dateOnly(row.dibuat),
    ikm,
    mutu,
    ringkasan,
    pdf,
    gambar
  }
}

/** Daftar kode jenis SKM dari variabel lingkungan (kode slug ASCII, seperti JENIS_KODE). */
export function parseSkmJenis(value, bawaan = ['indeks-kepuasan-masyarakat']) {
  const items = String(value ?? '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
  if (items.length === 0) return bawaan
  for (const k of items)
    if (!/^[a-z0-9-]{1,80}$/.test(k))
      throw new Error(
        `SKM_JENIS memuat kode jenis tidak valid: ${k} (huruf kecil, angka, dan tanda hubung)`
      )
  return [...new Set(items)]
}
