import { describe, it, expect } from 'vitest'
import routes from '@/router/routes.js'
import { APP_NAV, MAIN_NAV } from '@/components/nav.js'

const anak = routes[0].children
const rute = nama => anak.find(r => r.name === nama)

describe('rute Profil dan kebijakan', () => {
  it('tautan lama /tentang dialihkan ke /profil (slug, kueri, dan hash terbawa)', () => {
    const lama = anak.find(r => r.path.startsWith('tentang/'))
    expect(typeof lama.redirect).toBe('function')
    expect(
      lama.redirect({
        params: { slug: 'dasar-hukum' },
        query: { a: '1' },
        hash: '#x'
      })
    ).toEqual({ path: '/profil/dasar-hukum', query: { a: '1' }, hash: '#x' })
    expect(lama.redirect({ params: {}, query: {}, hash: '' })).toEqual({
      path: '/profil',
      query: {},
      hash: ''
    })
  })

  it('slug lama subgrup Struktur Organisasi dialihkan ke satu halaman (kueri dan hash terbawa)', () => {
    for (const lama of ['jdih-instansi', 'bagian-hukum']) {
      const r = anak.find(x => x.path === `profil/${lama}`)
      expect(r, lama).toBeDefined()
      expect(r.redirect({ params: {}, query: { a: '1' }, hash: '#x' })).toEqual(
        {
          path: '/profil/struktur-organisasi',
          query: { a: '1' },
          hash: '#x'
        }
      )
    }
    // Slug baru tidak dialihkan lagi (ditangani rute profil umum).
    expect(anak.some(x => x.path === 'profil/struktur-organisasi')).toBe(false)
  })

  it('slug dibatasi huruf kecil, angka, dan tanda hubung', () => {
    const profil = rute('profil')
    expect(profil.path).toBe('profil/:slug([a-z0-9-]{1,120})?')
    const lama = anak.find(r => r.path.startsWith('tentang/'))
    expect(lama.path).toBe('tentang/:slug([a-z0-9-]{1,120})?')
  })

  it('halaman kebijakan ada, dengan induk logis hub dan menu Profil aktif', () => {
    for (const [nama, path] of [
      ['kebijakan-privasi', 'kebijakan-privasi'],
      ['kebijakan-cookie', 'kebijakan-cookie'],
      ['kebijakan-csae', 'kebijakan-csae']
    ]) {
      const r = rute(nama)
      expect(r.path).toBe(path)
      expect(r.meta).toMatchObject({
        bar: 'back',
        back: '/info',
        nav: 'profil',
        app: 'profil'
      })
    }
  })

  it('hub /info tetap ada dan berjudul Profil', () => {
    expect(rute('info').meta).toMatchObject({
      barTitle: 'Profil',
      nav: 'profil',
      app: 'profil'
    })
  })

  it('rute SKM: tahun empat digit opsional; tab Profil aktif, induk logis hub', () => {
    const r = rute('skm')
    expect(r.path).toBe('skm/:tahun(\\d{4})?')
    expect(r.meta).toMatchObject({
      bar: 'back',
      back: '/info',
      nav: 'skm',
      app: 'profil'
    })
  })

  it('rute detail berita JDIH: ID angka, induk logis daftar berita', () => {
    const r = rute('berita-detail')
    expect(r.path).toBe('berita/:id(\\d{1,10})')
    expect(r.meta).toMatchObject({
      bar: 'back',
      back: '/berita',
      nav: 'berita'
    })
    // Daftar /berita tetap rute sendiri dan berada sebelum rute tangkap-semua.
    expect(anak.findIndex(x => x.name === 'berita')).toBeLessThan(
      anak.findIndex(x => x.name === 'tidak-ditemukan')
    )
  })

  it('halaman tidak ditemukan tetap terakhir', () => {
    expect(anak.at(-1).name).toBe('tidak-ditemukan')
  })

  it('setiap kunci navigasi aktif pada rute cocok dengan kunci menu', () => {
    const kunciHeader = new Set(MAIN_NAV.map(n => n.key))
    const kunciTab = new Set(APP_NAV.map(n => n.key))
    for (const r of anak) {
      if (r.meta?.nav) expect(kunciHeader.has(r.meta.nav), r.name).toBe(true)
      const app = r.meta?.app ?? r.meta?.nav
      if (app) expect(kunciTab.has(app), r.name).toBe(true)
    }
  })
})

describe('navigasi', () => {
  it('urutan header: Profil di sebelah Beranda', () => {
    expect(MAIN_NAV.map(n => n.label)).toEqual([
      'Beranda',
      'Profil',
      'Dokumen',
      'Pembentukan PUU',
      'Berita',
      'Statistik',
      'SKM'
    ])
  })

  it('SKM: label pendek di menu atas dilengkapi nama lengkap untuk pembaca layar', () => {
    expect(MAIN_NAV.find(n => n.key === 'skm')).toMatchObject({
      label: 'SKM',
      sr: 'Survei Kepuasan Masyarakat',
      to: '/skm'
    })
  })

  it('tab bawah: Profil di posisi dua dan membuka hub', () => {
    expect(APP_NAV.map(n => n.label)).toEqual([
      'Beranda',
      'Profil',
      'Dokumen',
      'Berita',
      'Statistik'
    ])
    expect(APP_NAV[1]).toMatchObject({ to: '/info', icon: 'landmark' })
  })

  it('tidak ada kunci ganda', () => {
    expect(new Set(MAIN_NAV.map(n => n.key)).size).toBe(MAIN_NAV.length)
    expect(new Set(APP_NAV.map(n => n.key)).size).toBe(APP_NAV.length)
  })
})
