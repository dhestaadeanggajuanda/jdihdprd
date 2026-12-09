// Uji pemeta tanpa database: relasi (mencabut, dicabut, mengubah, diubah) hanya untuk peraturan.
// Kasus nyata: laporan SKM (artikel, id 11) tersimpan dengan baris data_status "mengubah" ke
// Keputusan Sekretaris DPRD Nomor 1 Tahun 2026, lalu tampil sebagai riwayat di daftar Artikel.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toDetail, toRingkas } from '../src/mappers.js'

const keputusan = {
  id: 6,
  tipe_dokumen: 1,
  judul:
    'Penetapan Pembentukan Tim Pengelola Jaringan Dokumentasi dan Informasi Hukum',
  nomor_peraturan: '1',
  jenis_peraturan: 'Keputusan Sekretaris DPRD',
  tahun_calc: 2026,
  status_calc: 'berlaku',
  tanggal_penetapan: '2026-01-05'
}

const skm = {
  id: 11,
  tipe_dokumen: 3,
  judul: 'Indeks Kepuasan Masyarakat Semester II Tahun 2026',
  jenis_peraturan: 'Indeks Kepuasan Masyarakat',
  tahun_calc: 2026,
  status_calc: null,
  tanggal_penetapan: '2026-07-01',
  catatan_status_peraturan: 'Mengubah keputusan lama'
}

const ctxDengan = (docId, jenis) => ({
  relasi: {
    byDoc: new Map([
      [docId, [{ jenis, targetId: 6, catatan: null, tanggal: null }]]
    ]),
    targets: new Map([[6, keputusan]])
  },
  lampiran: new Map(),
  subyek: [],
  pengarang: [],
  redirectHosts: []
})

const kosong = {
  mencabut: [],
  dicabut_oleh: [],
  mengubah: [],
  diubah_oleh: []
}

test('artikel (SKM) dengan relasi "mengubah": tidak ada riwayat, relasi, atau linimasa', () => {
  const ctx = ctxDengan(11, 'mengubah')
  assert.equal(toRingkas(skm, ctx).riwayat, null)
  const d = toDetail(skm, ctx)
  assert.equal(d.riwayat, null, 'catatan status peraturan juga tidak dipakai')
  assert.deepEqual(d.relasi, kosong)
  assert.deepEqual(d.riwayat_status, [])
  assert.equal(d.status_keterangan, null)
  assert.equal(d.status, null)
})

test('monografi, artikel, dan putusan: semua jenis relasi diabaikan', () => {
  for (const tipe of [2, 3, 4]) {
    for (const jenis of ['mencabut', 'dicabut', 'mengubah', 'diubah']) {
      const row = { ...skm, tipe_dokumen: tipe }
      const ctx = ctxDengan(11, jenis)
      assert.equal(toRingkas(row, ctx).riwayat, null, `${tipe}/${jenis}`)
      const d = toDetail(row, ctx)
      assert.deepEqual(d.relasi, kosong, `${tipe}/${jenis}`)
      assert.deepEqual(d.riwayat_status, [], `${tipe}/${jenis}`)
    }
  }
})

test('tipe_dokumen tanpa nilai atau bukan angka: diperlakukan bukan peraturan', () => {
  for (const tipe of [null, undefined, '', 'x']) {
    const ctx = ctxDengan(11, 'mengubah')
    assert.equal(toRingkas({ ...skm, tipe_dokumen: tipe }, ctx).riwayat, null)
    assert.deepEqual(
      toDetail({ ...skm, tipe_dokumen: tipe }, ctx).relasi,
      kosong
    )
  }
})

test('peraturan tetap memakai relasi: ringkas, detail, dan linimasa', () => {
  const dokumen = { ...keputusan, id: 20, nomor_peraturan: '2' }
  const ctx = ctxDengan(20, 'mengubah')
  assert.equal(
    toRingkas(dokumen, ctx).riwayat,
    'Mengubah Keputusan Sekretaris DPRD Nomor 1 Tahun 2026'
  )
  const d = toDetail(dokumen, ctx)
  assert.deepEqual(
    d.relasi.mengubah.map(x => x.id),
    ['6']
  )
  assert.equal(
    d.riwayat,
    'Mengubah Keputusan Sekretaris DPRD Nomor 1 Tahun 2026'
  )
  assert.ok(d.riwayat_status.some(x => x.keterangan === 'Ditetapkan'))
})

test('peraturan "diubah" dan "dicabut": status keterangan tetap terisi', () => {
  const diubah = toDetail({ ...keputusan, id: 20 }, ctxDengan(20, 'diubah'))
  assert.deepEqual(
    diubah.relasi.diubah_oleh.map(x => x.id),
    ['6']
  )
  assert.match(diubah.status_keterangan, /telah diubah oleh/)
  const dicabut = toDetail(
    { ...keputusan, id: 20, status_calc: 'dicabut' },
    ctxDengan(20, 'dicabut')
  )
  assert.match(dicabut.status_keterangan, /dicabut oleh/)
})

test('tipe_dokumen berbentuk teks "1" tetap dikenali sebagai peraturan', () => {
  const ctx = ctxDengan(20, 'mengubah')
  assert.match(
    toRingkas({ ...keputusan, id: 20, tipe_dokumen: '1' }, ctx).riwayat,
    /^Mengubah /
  )
})

test('catatan status peraturan: dipakai peraturan tanpa relasi, tidak oleh tipe lain', () => {
  const tanpaRelasi = {
    relasi: { byDoc: new Map(), targets: new Map() },
    lampiran: new Map(),
    subyek: [],
    pengarang: [],
    redirectHosts: []
  }
  const peraturan = {
    ...keputusan,
    id: 21,
    catatan_status_peraturan: 'Dalam proses perubahan'
  }
  assert.equal(
    toDetail(peraturan, tanpaRelasi).riwayat,
    'Dalam proses perubahan'
  )
  assert.equal(toDetail(skm, tanpaRelasi).riwayat, null)
})
