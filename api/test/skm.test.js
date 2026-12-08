import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bacaAbstrak,
  periodeLabel,
  pilihBerkas,
  toLaporan,
  parseSkmJenis
} from '../src/skm.js'
import { htmlToText } from '../src/html.js'

test('periodeLabel: semester dan triwulan dari judul; selain itu null', () => {
  assert.equal(
    periodeLabel('Indeks Kepuasan Masyarakat Semester I Tahun 2026'),
    'Semester I'
  )
  assert.equal(periodeLabel('IKM semester ii 2025'), 'Semester II')
  assert.equal(periodeLabel('IKM Semester 2 Tahun 2025'), 'Semester II')
  assert.equal(periodeLabel('Laporan Triwulan III 2025'), 'Triwulan III')
  assert.equal(periodeLabel('Laporan Triwulan 4'), 'Triwulan IV')
  assert.equal(periodeLabel('Indeks Kepuasan Masyarakat Tahun 2024'), null)
  assert.equal(periodeLabel('Semesteran'), null)
  assert.equal(periodeLabel(null), null)
})

test('bacaAbstrak: dua baris angka di awal menjadi ikm dan mutu, sisanya paragraf', () => {
  const r = bacaAbstrak(
    'Nilai IKM: 84,52\nMutu: B (Baik)\nPada Semester I, IKM bernilai 84,52.\n\nSurvei diikuti 214 responden.'
  )
  assert.equal(r.ikm, 84.52)
  assert.deepEqual(r.mutu, { huruf: 'B', keterangan: 'Baik' })
  assert.deepEqual(r.ringkasan, [
    'Pada Semester I, IKM bernilai 84,52.',
    'Survei diikuti 214 responden.'
  ])
})

test('bacaAbstrak: pola longgar (huruf kecil, titik desimal, tanpa keterangan, spasi)', () => {
  const r = bacaAbstrak('  nilai ikm = 79.93  \n mutu : c \nTeks')
  assert.equal(r.ikm, 79.93)
  assert.deepEqual(r.mutu, { huruf: 'C', keterangan: 'Kurang baik' })
  assert.deepEqual(r.ringkasan, ['Teks'])
  assert.equal(bacaAbstrak('Nilai IKM: 85').ikm, 85)
  assert.deepEqual(bacaAbstrak('Mutu pelayanan: A').mutu, {
    huruf: 'A',
    keterangan: 'Sangat baik'
  })
})

test('bacaAbstrak: baris angka hanya dibaca di awal; di luar rentang atau salah pola menjadi teks', () => {
  const tengah = bacaAbstrak(
    'Satu\nDua\nTiga\nEmpat\nNilai IKM: 80,00\nMutu: B (Baik)'
  )
  assert.equal(tengah.ikm, null)
  assert.equal(tengah.mutu, null)
  assert.equal(tengah.ringkasan.length, 6, 'baris tetap tampil sebagai teks')

  const luar = bacaAbstrak('Nilai IKM: 140,5\nMutu: E (Salah)\nIsi')
  assert.equal(luar.ikm, null)
  assert.equal(luar.mutu, null)
  assert.deepEqual(luar.ringkasan, [
    'Nilai IKM: 140,5',
    'Mutu: E (Salah)',
    'Isi'
  ])

  const lain = bacaAbstrak('IKM sebesar 84,52 dengan mutu B')
  assert.equal(lain.ikm, null)
  assert.deepEqual(lain.ringkasan, ['IKM sebesar 84,52 dengan mutu B'])
})

test('bacaAbstrak: kosong, null, dan HTML dari editor', () => {
  for (const kosong of [null, undefined, '', '   \n\n  '])
    assert.deepEqual(bacaAbstrak(kosong), {
      ikm: null,
      mutu: null,
      ringkasan: []
    })
  const html = bacaAbstrak(
    '<p>Nilai IKM: 82,62</p><p>Mutu: B (Baik)</p><p>Teks &amp; <strong>angka</strong> &lt;aman&gt;</p><script>x=1</script><p>Dua</p>'
  )
  assert.equal(html.ikm, 82.62)
  assert.equal(html.mutu.huruf, 'B')
  assert.deepEqual(html.ringkasan, ['Teks & angka <aman>', 'Dua'])
})

test('bacaAbstrak: batas jumlah dan panjang paragraf', () => {
  const banyak = bacaAbstrak(
    Array.from({ length: 30 }, (_, i) => `Baris ${i + 1}`).join('\n')
  )
  assert.equal(banyak.ringkasan.length, 12)
  const panjang = bacaAbstrak('x'.repeat(5000))
  assert.equal(panjang.ringkasan[0].length, 2000)
})

test('htmlToText: paragraf dan br menjadi baris, tag dan skrip dibuang, entitas didekode', () => {
  assert.equal(htmlToText('<p>a</p><p>b<br>c</p>'), 'a\nb\nc')
  assert.equal(
    htmlToText('x<script>alert(1)</script>y<style>p{}</style>'),
    'xy'
  )
  assert.equal(
    htmlToText('a&nbsp;&nbsp;b &#39;q&#39; &quot;r&quot;'),
    'a b \'q\' "r"'
  )
  assert.equal(htmlToText('1 &lt; 2 &amp;&amp; 3 &gt; 2'), '1 < 2 && 3 > 2')
  assert.equal(htmlToText(null), '')
  assert.equal(htmlToText('baris1\r\nbaris2'), 'baris1\nbaris2')
})

const HOSTS = ['bphn.jdihn.go.id']
const lamp = (id, url, extra = {}) => ({
  id,
  judul_lampiran: `L${id}`,
  url_lampiran: url,
  akses_lampiran: null,
  pembatasan_lampiran: null,
  ...extra
})

test('pilihBerkas: PDF pertama dan gambar lokal pertama; terbatas, SVG, dan gambar jauh dilewati', () => {
  const r = pilihBerkas(
    [
      lamp(1, 'rahasia.pdf', { akses_lampiran: 'Tertutup' }),
      lamp(2, 'infografis.svg'),
      lamp(3, 'https://bphn.jdihn.go.id/common/dokumen/jauh.png'),
      lamp(4, 'laporan.pdf'),
      lamp(5, 'infografis.PNG'),
      lamp(6, 'cadangan.pdf'),
      lamp(7, 'foto.jpg')
    ],
    HOSTS
  )
  assert.deepEqual(r.pdf, { lampiran_id: '4', nama: 'L4' })
  assert.deepEqual(r.gambar, { lampiran_id: '5', nama: 'L5' })
})

test('pilihBerkas: PDF pada host yang diizinkan dipakai; tanpa lampiran semuanya null', () => {
  const r = pilihBerkas(
    [lamp(1, 'https://bphn.jdihn.go.id/common/dokumen/laporan.pdf')],
    HOSTS
  )
  assert.equal(r.pdf.lampiran_id, '1')
  assert.equal(r.gambar, null)
  assert.deepEqual(pilihBerkas(undefined, HOSTS), { pdf: null, gambar: null })
  assert.deepEqual(pilihBerkas([lamp(1, 'https://evil.test/a.pdf')], HOSTS), {
    pdf: null,
    gambar: null
  })
})

test('toLaporan: tanggal terbit dari penetapan, cadangan tanggal dibuat; judul huruf besar dirapikan', () => {
  const lampiran = new Map([[10, [lamp(1, 'a.pdf'), lamp(2, 'b.png')]]])
  const ctx = { lampiran, redirectHosts: HOSTS }
  const a = toLaporan(
    {
      id: 10,
      judul: 'Indeks Kepuasan Masyarakat Semester I Tahun 2026',
      abstrak: 'Nilai IKM: 84,52\nMutu: B (Baik)\nRingkasan.',
      tanggal_penetapan: '2026-07-14',
      dibuat: '2026-07-20'
    },
    ctx
  )
  assert.equal(a.id, '10')
  assert.equal(a.periode, 'Semester I')
  assert.equal(a.tanggal_terbit, '2026-07-14')
  assert.equal(a.ikm, 84.52)
  assert.equal(a.pdf.lampiran_id, '1')
  assert.equal(a.gambar.lampiran_id, '2')

  const b = toLaporan(
    {
      id: 11,
      judul: 'INDEKS KEPUASAN MASYARAKAT TAHUN 2024',
      abstrak: null,
      tanggal_penetapan: null,
      dibuat: '2025-01-03'
    },
    { lampiran: new Map(), redirectHosts: HOSTS }
  )
  assert.equal(b.judul, 'Indeks Kepuasan Masyarakat Tahun 2024')
  assert.equal(b.periode, null)
  assert.equal(b.tanggal_terbit, '2025-01-03')
  assert.equal(b.ikm, null)
  assert.equal(b.mutu, null)
  assert.deepEqual(b.ringkasan, [])
  assert.equal(b.pdf, null)
  assert.equal(b.gambar, null)
})

test('parseSkmJenis: bawaan, daftar, dan kode tidak valid ditolak', () => {
  assert.deepEqual(parseSkmJenis(undefined), ['indeks-kepuasan-masyarakat'])
  assert.deepEqual(parseSkmJenis(''), ['indeks-kepuasan-masyarakat'])
  assert.deepEqual(parseSkmJenis('skm, Indeks-Kepuasan ,skm'), [
    'skm',
    'indeks-kepuasan'
  ])
  for (const salah of ["skm'; DROP", 'a b', 'skm,é', 'x'.repeat(81)])
    assert.throws(() => parseSkmJenis(salah), /SKM_JENIS/)
})
