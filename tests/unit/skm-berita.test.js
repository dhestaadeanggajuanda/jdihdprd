import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import {
  skmTahunList,
  skm,
  beritaList,
  beritaDetail
} from '@/services/normalizers.js'
import { SchemaError } from '@/utils/schema.js'
import { isValidTahun, pickSumber } from '@/utils/validators.js'
import { formatDecimal } from '@/utils/format.js'
import { skmGambarUrl, beritaGambarUrl } from '@/services/api.js'
import { fetchBerita, jdihToPost, mergeBerita } from '@/services/berita.js'
import { clearNewsCache } from '@/services/news.js'
import { handle } from '../../dev/mock-api/handlers.js'
import { SKM, BERITA_JDIH } from '../../dev/mock-api/data.js'

const q = (s = '') => new URLSearchParams(s)
const get = (path, search) => handle('GET', path, q(search))

describe('validasi tahun dan sumber', () => {
  it('tahun SKM: empat digit, 1900 sampai 2100', () => {
    for (const v of ['1900', '2026', '2100'])
      expect(isValidTahun(v), v).toBe(true)
    for (const v of [
      '1899',
      '2101',
      '202',
      '20260',
      '2026 ',
      '2e3',
      '',
      null,
      2026
    ])
      expect(isValidTahun(v), String(v)).toBe(false)
  })
  it('sumber berita: nilai tak dikenal menjadi "semua"', () => {
    expect(pickSumber('mc')).toBe('mc')
    expect(pickSumber('jdih')).toBe('jdih')
    expect(pickSumber(['jdih', 'mc'])).toBe('jdih')
    for (const v of ['', 'x', 'MC', undefined, null, '<script>'])
      expect(pickSumber(v), String(v)).toBe('semua')
  })
  it('formatDecimal memakai koma', () => {
    expect(formatDecimal(84.52)).toBe('84,52')
    expect(formatDecimal(85)).toBe('85,00')
    expect(formatDecimal(79.9, 1)).toBe('79,9')
    expect(formatDecimal(NaN)).toBe('')
  })
})

describe('URL gambar dibentuk dari ID tervalidasi', () => {
  it('SKM dan berita', () => {
    expect(skmGambarUrl(2026, '13')).toMatch(/\/skm\/2026\/gambar\/13$/)
    expect(beritaGambarUrl('5')).toMatch(/\/berita\/5\/gambar$/)
    expect(() => skmGambarUrl('2026/../x', '1')).toThrow(RangeError)
    expect(() => skmGambarUrl(1800, '1')).toThrow(RangeError)
    expect(() => skmGambarUrl(2026, '../x')).toThrow()
    expect(() => beritaGambarUrl('5/../x')).toThrow(RangeError)
  })
})

describe('normalizer SKM', () => {
  it('daftar tahun', () => {
    expect(
      skmTahunList({
        data: [
          { tahun: 2026, laporan: 1 },
          { tahun: 2025, laporan: 2 }
        ]
      })
    ).toEqual([
      { tahun: 2026, laporan: 1 },
      { tahun: 2025, laporan: 2 }
    ])
    expect(() => skmTahunList({ data: [{ tahun: 'x', laporan: 1 }] })).toThrow(
      SchemaError
    )
  })

  it('laporan: memetakan kolom, membuang kolom lain, dan memberi nilai aman', () => {
    const r = skm({
      data: {
        tahun: 2026,
        laporan: [
          {
            id: '18',
            judul: 'IKM Semester I 2026',
            periode: 'Semester I',
            tanggal_terbit: '2026-07-14',
            ikm: 84.52,
            mutu: { huruf: 'B', keterangan: 'Baik' },
            ringkasan: ['Satu', '', 'Dua'],
            pdf: { lampiran_id: '12', nama: 'Laporan', jalur: '/etc/passwd' },
            gambar: null,
            abstrak: 'tidak dikenal'
          }
        ]
      },
      meta: { sample: true }
    })
    expect(r.tahun).toBe(2026)
    expect(r.meta.sample).toBe(true)
    expect(r.laporan[0]).toEqual({
      id: '18',
      judul: 'IKM Semester I 2026',
      periode: 'Semester I',
      tanggalTerbit: '2026-07-14',
      ikm: 84.52,
      mutu: { huruf: 'B', keterangan: 'Baik' },
      ringkasan: ['Satu', 'Dua'],
      pdf: { lampiranId: '12', nama: 'Laporan' },
      gambar: null
    })
  })

  it('angka di luar rentang, mutu tak dikenal, dan kolom kosong menjadi null atau kosong', () => {
    const l = skm({
      data: {
        tahun: 2025,
        laporan: [
          {
            id: '20',
            judul: 'IKM',
            ikm: 140,
            mutu: { huruf: 'Z', keterangan: 'x' }
          }
        ]
      }
    }).laporan[0]
    expect(l.ikm).toBeNull()
    expect(l.mutu).toBeNull()
    expect(l.periode).toBeNull()
    expect(l.tanggalTerbit).toBeNull()
    expect(l.ringkasan).toEqual([])
    expect(l.pdf).toBeNull()
    expect(l.gambar).toBeNull()
  })

  it('ID berbahaya pada laporan atau lampiran ditolak', () => {
    const dasar = { id: '1', judul: 'x' }
    expect(() =>
      skm({ data: { tahun: 2026, laporan: [{ ...dasar, id: '../1' }] } })
    ).toThrow(SchemaError)
    expect(() =>
      skm({
        data: {
          tahun: 2026,
          laporan: [{ ...dasar, pdf: { lampiran_id: '1/../x', nama: 'a' } }]
        }
      })
    ).toThrow(SchemaError)
  })
})

describe('normalizer berita JDIH', () => {
  it('daftar: allowlist kolom dan gambar sebagai boolean', () => {
    const r = beritaList({
      data: [
        {
          id: '5',
          judul: 'Judul',
          tanggal: '2026-11-18',
          ringkasan: 'Ringkas',
          gambar: true,
          status: 1
        },
        { id: '6', judul: 'Tanpa', tanggal: null, ringkasan: '', gambar: false }
      ],
      meta: { page: 1, per_page: 10, total: 2, total_pages: 1 }
    })
    expect(r.items[0]).toEqual({
      id: '5',
      judul: 'Judul',
      tanggal: '2026-11-18',
      ringkasan: 'Ringkas',
      gambar: true
    })
    expect(r.items[1].tanggal).toBeNull()
    expect(r.meta.total).toBe(2)
  })

  it('detail: HTML mentah dibawa apa adanya untuk dibersihkan SafeHtml; ID berbahaya ditolak', () => {
    const d = beritaDetail({
      data: {
        id: '5',
        judul: 'J',
        tanggal: '2026-11-18',
        gambar: false,
        isi_html: '<p>x</p>'
      }
    })
    expect(d.isiHtml).toBe('<p>x</p>')
    expect(() => beritaDetail({ data: { id: '5;x', judul: 'J' } })).toThrow(
      SchemaError
    )
  })
})

describe('rute API palsu SKM dan berita lolos penormal klien', () => {
  it('daftar tahun dan laporan; tahun tanpa data 404; format salah 400', () => {
    const tahun = skmTahunList(get('/skm').body)
    expect(tahun.map(t => t.tahun)).toEqual(SKM.map(s => s.tahun))
    const dua = skm(get('/skm/2025').body)
    expect(dua.laporan).toHaveLength(2)
    expect(dua.laporan[1].gambar).toBeNull()
    const tanpa = skm(get('/skm/2024').body).laporan[0]
    expect([tanpa.ikm, tanpa.mutu, tanpa.periode, tanpa.gambar]).toEqual([
      null,
      null,
      null,
      null
    ])
    expect(get('/skm/2031').status).toBe(404)
    expect(get('/skm/abcd').status).toBe(400)
  })
  it('gambar dan PDF laporan', () => {
    expect(get('/skm/2026/gambar/9201').binary.type).toBe('image/svg+xml')
    expect(get('/skm/2025/gambar/9201').status).toBe(404)
    expect(get('/dokumen/9101/lampiran/9101').binary).toBeTruthy()
    expect(get('/dokumen/9101/lampiran/1').status).toBe(404)
  })
  it('berita: daftar terpaginasi, detail, gambar', () => {
    const l = beritaList(get('/berita', 'per_page=2').body)
    expect(l.items.map(i => i.id)).toEqual(['11', '12'])
    expect(l.meta).toMatchObject({ total: BERITA_JDIH.length, totalPages: 2 })
    expect(beritaDetail(get('/berita/11').body).isiHtml).toContain('<h2>')
    expect(get('/berita/11/gambar').binary).toBeTruthy()
    expect(get('/berita/12/gambar').status).toBe(404)
    expect(get('/berita/999').status).toBe(404)
    expect(get('/berita/x').status).toBe(400)
  })
  it('mode kosong: tidak ada tahun dan berita', () => {
    expect(handle('GET', '/skm', q(), 'empty').body.data).toEqual([])
    expect(handle('GET', '/berita', q(), 'empty').body.data).toEqual([])
  })
})

describe('berita gabungan', () => {
  const MC = 'https://mediacenter.singkawangkota.go.id'
  const wpPost = (id, date, title) => ({
    id,
    date: `${date}T08:00:00`,
    link: `${MC}/berita/p-${id}/`,
    title: { rendered: title },
    excerpt: { rendered: '<p>Ringkas</p>' },
    featured_media: 0
  })
  const json = (body, url) => {
    const res = new Response(JSON.stringify(body), {
      headers: { 'content-type': 'application/json' }
    })
    Object.defineProperty(res, 'url', { value: url })
    return res
  }
  const jdihBody = items => ({
    data: items,
    meta: { page: 1, per_page: 6, total: items.length, total_pages: 1 }
  })
  const ITEM = (id, tanggal, gambar = false) => ({
    id,
    judul: `Berita ${id}`,
    tanggal,
    ringkasan: 'Ringkas JDIH',
    gambar
  })

  // fetch palsu: Media Center (WordPress) dan API JDIH, masing-masing dapat dimatikan.
  function stub({ mc = true, jdih = true, jdihItems = [] } = {}) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async url => {
        const u = String(url)
        if (u.includes('mediacenter')) {
          if (!mc) throw new TypeError('Failed to fetch')
          return json(
            [
              wpPost(1, '2026-11-10', 'MC satu'),
              wpPost(2, '2026-11-17', 'MC dua')
            ],
            u
          )
        }
        if (!jdih) throw new TypeError('Failed to fetch')
        return json(jdihBody(jdihItems), u)
      })
    )
  }

  beforeEach(() => clearNewsCache())
  afterEach(() => vi.unstubAllGlobals())

  it('jdihToPost: tautan rute dalam aplikasi dan gambar dari API sendiri', () => {
    const p = jdihToPost({
      id: '5',
      judul: 'J',
      tanggal: '2026-11-18',
      ringkasan: 'R',
      gambar: true
    })
    expect(p).toMatchObject({
      key: 'jdih-5',
      sumber: 'jdih',
      to: '/berita/5',
      date: '2026-11-18'
    })
    expect(p.image.url).toMatch(/\/berita\/5\/gambar$/)
    expect(
      jdihToPost({
        id: '6',
        judul: 'J',
        tanggal: null,
        ringkasan: '',
        gambar: false
      }).image
    ).toBeNull()
  })

  it('mergeBerita: terbaru dulu, tanggal kosong terakhir, seri tanggal deterministik', () => {
    const a = [
      { key: 'mc-1', date: '2026-11-10' },
      { key: 'mc-2', date: '2026-11-17' }
    ]
    const b = [
      { key: 'jdih-9', date: '2026-11-17' },
      { key: 'jdih-8', date: null }
    ]
    expect(mergeBerita([a, b], 10).map(p => p.key)).toEqual([
      'mc-2',
      'jdih-9',
      'mc-1',
      'jdih-8'
    ])
    expect(mergeBerita([a, b], 2)).toHaveLength(2)
  })

  it('kedua sumber digabung dan diurutkan menurut tanggal', async () => {
    stub({ jdihItems: [ITEM('11', '2026-11-18'), ITEM('12', '2026-11-09')] })
    const r = await fetchBerita({ limit: 6 })
    // 18 Nov JDIH, 17 Nov MC, 10 Nov MC, 9 Nov JDIH
    expect(r.posts.map(p => p.key)).toEqual([
      'jdih-11',
      'mc-2',
      'mc-1',
      'jdih-12'
    ])
    expect(r.gagal).toEqual([])
    expect(r.posts.find(p => p.key === 'mc-1').sumber).toBe('mc')
  })

  it('pilihan sumber hanya memanggil sumber itu', async () => {
    stub({ jdihItems: [ITEM('11', '2026-11-18')] })
    const hanyaJdih = await fetchBerita({ sumber: 'jdih', limit: 6 })
    expect(hanyaJdih.posts.map(p => p.sumber)).toEqual(['jdih'])
    expect(
      fetch.mock.calls.every(([u]) => !String(u).includes('mediacenter'))
    ).toBe(true)

    clearNewsCache()
    stub({ jdihItems: [ITEM('11', '2026-11-18')] })
    const hanyaMc = await fetchBerita({ sumber: 'mc', limit: 6 })
    expect(hanyaMc.posts.every(p => p.sumber === 'mc')).toBe(true)
    expect(
      fetch.mock.calls.every(([u]) => String(u).includes('mediacenter'))
    ).toBe(true)
  })

  it('satu sumber gagal: yang lain tetap tampil dan sumber yang gagal disebut', async () => {
    stub({ jdih: false })
    const a = await fetchBerita({ limit: 6 })
    expect(a.gagal).toEqual(['jdih'])
    expect(a.posts.every(p => p.sumber === 'mc')).toBe(true)

    clearNewsCache()
    stub({ mc: false, jdihItems: [ITEM('11', '2026-11-18')] })
    const b = await fetchBerita({ limit: 6 })
    expect(b.gagal).toEqual(['mc'])
    expect(b.posts.map(p => p.key)).toEqual(['jdih-11'])
  })

  it('kedua sumber gagal melempar galat; satu sumber yang diminta lalu gagal juga melempar', async () => {
    stub({ mc: false, jdih: false })
    await expect(fetchBerita({ limit: 6 })).rejects.toMatchObject({
      kind: 'network'
    })
    clearNewsCache()
    stub({ jdih: false })
    await expect(fetchBerita({ sumber: 'jdih', limit: 6 })).rejects.toBeTruthy()
  })

  it('hasMore menyala bila JDIH punya lebih banyak berita daripada yang dimuat', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async url =>
        json(
          {
            data: [ITEM('11', '2026-11-18')],
            meta: { page: 1, per_page: 6, total: 9, total_pages: 2 }
          },
          String(url)
        )
      )
    )
    const r = await fetchBerita({ sumber: 'jdih', limit: 6 })
    expect(r.hasMore).toBe(true)
  })
})
