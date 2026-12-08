import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ringkasTeks,
  namaGambar,
  toBeritaRingkas,
  toBeritaDetail
} from '../src/berita.js'

test('ringkasTeks: teks polos, dipotong di batas kata dengan elipsis', () => {
  assert.equal(ringkasTeks('<p>Halo <b>dunia</b></p>'), 'Halo dunia')
  const panjang = `<p>${'kata '.repeat(100)}</p>`
  const r = ringkasTeks(panjang, 50)
  assert.ok(r.endsWith('…'))
  assert.ok(r.length <= 51)
  assert.ok(!/\s…$/.test(r), 'tanpa spasi sebelum elipsis')
  assert.equal(ringkasTeks(null), '')
  assert.equal(
    ringkasTeks('<p>a</p><script>x</script><p>b</p>'),
    'a b',
    'skrip tidak bocor ke ringkasan'
  )
})

test('namaGambar: hanya segmen terakhir yang aman dan berekstensi gambar', () => {
  assert.equal(namaGambar('mobil.jpg'), 'mobil.jpg')
  assert.equal(namaGambar(' Foto Kegiatan (1).PNG '), 'Foto Kegiatan (1).PNG')
  assert.equal(
    namaGambar('http://localhost/ildis/common/dokumen/mobil.jpg'),
    'mobil.jpg'
  )
  assert.equal(namaGambar('C:\\uploads\\a.webp'), 'a.webp')
  for (const salah of [
    'laporan.pdf',
    'x.svg',
    'x.php',
    '../x.png/..',
    '',
    null,
    undefined,
    '.png',
    'a'.repeat(250) + '.png'
  ])
    assert.equal(namaGambar(salah), null, String(salah))
})

test('toBeritaRingkas dan toBeritaDetail: allowlist kolom, isi dibersihkan, gambar sisip dibuang', () => {
  const row = {
    id: 5,
    tanggal: '2026-11-18',
    judul: 'SOSIALISASI JDIH BAGI PERANGKAT DAERAH',
    isi: '<h1>Judul isi</h1><p style="color:red" onclick="x()">Teks <img src=x onerror=alert(1)> aman</p><script>alert(1)</script><iframe src="https://x.test"></iframe>',
    image: 'foto.jpg',
    status: 1,
    created_by: 7
  }
  const r = toBeritaRingkas(row)
  assert.deepEqual(Object.keys(r).sort(), [
    'gambar',
    'id',
    'judul',
    'ringkasan',
    'tanggal'
  ])
  assert.equal(r.id, '5')
  assert.equal(r.judul, 'Sosialisasi JDIH Bagi Perangkat Daerah')
  assert.equal(r.tanggal, '2026-11-18')
  assert.equal(r.gambar, true)
  assert.equal(r.ringkasan, 'Judul isi Teks aman')

  const d = toBeritaDetail(row)
  assert.deepEqual(Object.keys(d).sort(), [
    'gambar',
    'id',
    'isi_html',
    'judul',
    'tanggal'
  ])
  assert.equal(d.isi_html, '<h2>Judul isi</h2><p>Teks  aman</p>')
  assert.ok(!/script|onclick|onerror|iframe|<img|style/i.test(d.isi_html))

  assert.equal(toBeritaRingkas({ ...row, image: null }).gambar, false)
  assert.equal(toBeritaRingkas({ ...row, image: 'x.exe' }).gambar, false)
})

test('toBeritaRingkas memakai awal isi (isi_awal) bila ada', () => {
  const r = toBeritaRingkas({
    id: 1,
    tanggal: '2026-01-01',
    judul: 'Berita',
    isi_awal: '<p>Awal</p>',
    isi: '<p>Penuh</p>',
    image: null
  })
  assert.equal(r.ringkasan, 'Awal')
})
