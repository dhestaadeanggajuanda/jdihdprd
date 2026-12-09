// Uji ujung-ke-ujung fitur tambahan: menu Profil dan kebijakan, widget aksesibilitas,
// tombol WhatsApp dan Asisten (kanan bawah), dan pratinjau PDF.
//
// Pemakaian (server dev dengan API palsu, lihat check.mjs):
//   JDIH_WHATSAPP=6281234567890 JDIH_ASISTEN_URL=/asisten/chat npm run dev
//   FITUR_WHATSAPP=6281234567890 FITUR_ASISTEN=1 BASE_URL=http://localhost:9000 npm run test:e2e:fitur
// Keadaan "Asisten dan WhatsApp kosong" (tanpa variabel di atas):
//   FITUR_WHATSAPP= FITUR_ASISTEN=0 BASE_URL=http://localhost:9000 npm run test:e2e:fitur
// Dengan Survei (alamat embed palsu berbentuk SPBE; server dev memakai JDIH_SURVEI_URL yang sama):
//   JDIH_SURVEI_URL='https://surveidigital.spbe.go.id/embed/survey/dG9rZW4tcGFsc3UtdW50dWstdWppLWJlbnR1aw/embed/view/?jenis_layanan=JDIH DPRD UJI' npm run dev
//   FITUR_SURVEI=1 BASE_URL=http://localhost:9000 npm run test:e2e:fitur   (boleh digabung dengan FITUR_WHATSAPP dan FITUR_ASISTEN)
// Permintaan ke surveidigital.spbe.go.id dicegat dan dijawab halaman palsu: SPBE menolak Referer dari
// localhost, jadi isi survei asli hanya bisa dilihat di hostname produksi.
//
// Hanya SKM dan Berita gabungan (tanpa variabel di atas; Media Center dipalsukan oleh pencegat):
//   FITUR_HANYA='^(skm|berita)' BASE_URL=http://localhost:9000 npm run test:e2e:fitur
//
// Berkas lampiran dicegat dan dikembalikan lewat Node: Chrome headless menjawab 204 untuk
// fetch berkas berkepala attachment dari server dev, jadi jalur klien diuji dengan
// isi PDF yang sama dari API palsu.
import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const BASE = process.env.BASE_URL ?? 'http://localhost:9000'
const CHROME =
  process.env.CHROME_PATH ??
  'C:/Program Files/Google/Chrome/Application/chrome.exe'
const WA = process.env.FITUR_WHATSAPP ?? ''
const ASISTEN = process.env.FITUR_ASISTEN === '1'
const SURVEI = process.env.FITUR_SURVEI === '1'
// Jumlah butir widget kanan bawah yang aktif (0-3): menentukan bentuknya.
const N_BUTIR = [SURVEI, ASISTEN, WA !== ''].filter(Boolean).length
const axeSource = readFileSync(
  createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
  'utf8'
)

const PHONE = {
  width: 360,
  height: 800,
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true
}
const TABLET = {
  width: 768,
  height: 1024,
  deviceScaleFactor: 1,
  hasTouch: true
}
const DESKTOP = { width: 1280, height: 800, deviceScaleFactor: 1 }
const DOC_ID = process.env.DOC_ID ?? '117'

const results = []
const pass = (name, detail = '') => results.push({ ok: true, name, detail })
const fail = (name, detail = '') => results.push({ ok: false, name, detail })
const check = (cond, name, detail = '') =>
  cond ? pass(name) : fail(name, detail)

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', ...JSON.parse(process.env.CHROME_ARGS ?? '[]')]
})

// FITUR_HANYA=<regex> menjalankan hanya bagian yang judulnya cocok, mis. FITUR_HANYA='^(skm|berita)'.
const HANYA = process.env.FITUR_HANYA
  ? new RegExp(process.env.FITUR_HANYA, 'i')
  : null

let sectionNo = 0
async function section(titulo, fn) {
  sectionNo += 1
  if (HANYA && !HANYA.test(titulo)) return
  try {
    await fn()
  } catch (err) {
    fail(`bagian "${titulo}" terhenti`, String(err.message).split('\n')[0])
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

// Permintaan yang dicegat diambil lewat Node. Di balik nginx uji (host produksi dipetakan oleh Chrome,
// bukan oleh DNS), LAMPIRAN_UPSTREAM=http://127.0.0.1:3000 mengganti origin ke API lokal.
const keAsal = u =>
  process.env.LAMPIRAN_UPSTREAM
    ? process.env.LAMPIRAN_UPSTREAM + new URL(u).pathname + new URL(u).search
    : u

async function openPage(viewport, { scheme = 'light', touch } = {}) {
  const page = await browser.newPage()
  await page.setViewport(viewport)
  await page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value: scheme }
  ])
  page.log = {
    pageErrors: [],
    console: [],
    asisten: 0,
    lampiran: 0,
    survei: []
  }
  page.on('pageerror', e => page.log.pageErrors.push(String(e.message)))
  page.on('console', m => {
    if (m.type() === 'error') page.log.console.push(m.text())
  })
  await page.evaluateOnNewDocument(() => {
    window.__csp = []
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)
    )
  })
  void touch
  return page
}

// Halaman survei palsu untuk bingkai. Isinya bukan survei SPBE; hanya cukup untuk menguji bingkai kita.
const HALAMAN_SURVEI =
  '<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Survei uji</title></head><body><h1 id="ok">Survei uji</h1><button id="tombol" type="button">Kirim</button></body></html>'

// Media Center palsu (WordPress REST) supaya uji Berita tidak bergantung pada situs sungguhan.
// Tanggal 2026-11-10 dan 2026-11-17 sengaja berselang dengan berita JDIH contoh (2026-11-18,
// 2026-11-09, 2026-10-02) agar urutan gabungan dapat diperiksa.
const MC_ASAL = 'https://mediacenter.singkawangkota.go.id'
const wpPost = (id, tanggal, judul) => ({
  id,
  date: `${tanggal}T08:00:00`,
  link: `${MC_ASAL}/berita/p-${id}/`,
  title: { rendered: judul },
  excerpt: { rendered: '<p>Ringkasan berita Media Center contoh.</p>' },
  featured_media: 0
})
const MC_POSTS = [
  wpPost(1, '2026-11-10', 'MC satu'),
  wpPost(2, '2026-11-17', 'MC dua')
]

// Pencegat: lampiran (PDF), survei, Media Center, berita JDIH, infografis SKM, dan POST Asisten.
// `opsi` dapat diubah selama uji. mc/jdih/gambarSkm: null = jaringan sungguhan; 'ok' atau 'gagal'.
async function pasangPencegat(page, opsi = {}) {
  page.opsi = {
    lampiran: 'ok',
    asisten: null,
    detail: null,
    survei: 'ok',
    mc: null,
    jdih: null,
    gambarSkm: null,
    ...opsi
  }
  await page.setRequestInterception(true)
  page.on('request', async req => {
    const u = req.url()
    try {
      if (page.opsi.mc && u.startsWith(MC_ASAL)) {
        if (page.opsi.mc === 'gagal') return await req.abort('failed')
        return await req.respond({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify(u.includes('/media?') ? [] : MC_POSTS)
        })
      }
      if (page.opsi.jdih === 'gagal' && /\/api\/v1\/berita(\?|$)/.test(u))
        return await req.abort('failed')
      if (page.opsi.gambarSkm === 'gagal' && /\/skm\/\d{4}\/gambar\//.test(u))
        return await req.abort('failed')
      if (u.includes('/lampiran/')) {
        page.log.lampiran += 1
        const mode = page.opsi.lampiran
        if (mode === 'ok') {
          const r = await fetch(keAsal(u))
          return await req.respond({
            status: 200,
            contentType: 'application/pdf',
            body: Buffer.from(await r.arrayBuffer())
          })
        }
        if (mode === 'galat') {
          return await req.respond({
            status: 503,
            contentType: 'application/json',
            body: '{}'
          })
        }
        if (mode === 'alih') {
          return await req.respond({
            status: 302,
            headers: { location: 'https://situs-lain.example/berkas.pdf' }
          })
        }
        return await req.continue()
      }
      if (u.startsWith('https://surveidigital.spbe.go.id/')) {
        page.log.survei.push({
          url: u,
          referer: req.headers().referer ?? null
        })
        // 'macet': permintaan ditahan (tidak dijawab) untuk menguji batas waktu memuat.
        if (page.opsi.survei === 'macet') return
        return await req.respond({
          status: 200,
          contentType: 'text/html; charset=utf-8',
          body: HALAMAN_SURVEI
        })
      }
      if (u.includes('/asisten/')) {
        page.log.asisten += 1
        if (page.opsi.asisten && req.method() === 'POST') {
          return await req.respond({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(page.opsi.asisten)
          })
        }
        return await req.continue()
      }
      if (page.opsi.detail && /\/api\/v1\/dokumen\/\d+$/.test(u)) {
        const r = await fetch(keAsal(u))
        const json = await r.json()
        return await req.respond({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(page.opsi.detail(json))
        })
      }
      return await req.continue()
    } catch {
      try {
        await req.abort()
      } catch {
        // permintaan sudah ditangani
      }
    }
  })
}

async function go(page, path) {
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#main', { timeout: 15000 })
  await page
    .waitForNetworkIdle({ idleTime: 600, timeout: 20000 })
    .catch(() => {})
}

const vis = (page, sel) =>
  page.evaluate(s => {
    const el = document.querySelector(s)
    if (!el) return false
    const st = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return (
      st.display !== 'none' &&
      st.visibility !== 'hidden' &&
      r.width > 0 &&
      r.height > 0
    )
  }, sel)

const rect = (page, sel) =>
  page.evaluate(s => {
    const el = document.querySelector(s)
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }
  }, sel)

// Menggulir mentok lalu mengembalikan potongan teks footer yang beririsan dengan tombol
// mengambang atau widget aksesibilitas (kosong = tidak ada yang tertutup).
const tumpangFooter = async page => {
  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight)
  )
  await sleep(300)
  return page.evaluate(() => {
    const f = document.querySelector('.footer')
    if (!f) return ['tidak ada .footer']
    const zona = [
      ...document.querySelectorAll('.fabs a, .fabs button, .a11y-trigger')
    ]
      .map(el => el.getBoundingClientRect())
      .filter(r => r.width > 0 && r.height > 0)
    const kena = []
    const walker = document.createTreeWalker(f, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const n = walker.currentNode
      if (!n.textContent.trim()) continue
      const rg = document.createRange()
      rg.selectNodeContents(n)
      for (const t of rg.getClientRects()) {
        if (
          zona.some(
            z =>
              t.left < z.right &&
              t.right > z.left &&
              t.top < z.bottom &&
              t.bottom > z.top
          )
        ) {
          kena.push(n.textContent.trim().slice(0, 30))
          break
        }
      }
    }
    return kena
  })
}

const text = (page, sel) =>
  page
    .$eval(sel, el => el.textContent.replace(/\s+/g, ' ').trim())
    .catch(() => null)

const ultimaBot = page =>
  page.$$eval('.msg.bot', els =>
    (els[els.length - 1]?.textContent ?? '').replace(/\s+/g, ' ').trim()
  )

const active = page =>
  page.evaluate(() => {
    const a = document.activeElement
    return a ? `${a.tagName}#${a.id}.${a.className}`.replace(/\s+/g, ' ') : null
  })

const hasHtmlAttr = (page, name) =>
  page.evaluate(n => document.documentElement.hasAttribute(n), name)

const storage = page =>
  page.evaluate(() => {
    const o = {}
    for (const k of Object.keys(localStorage)) o[k] = localStorage.getItem(k)
    return o
  })

const intersects = (a, b) =>
  a && b && a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y

async function axe(page, label) {
  // Menyuntikkan axe-core (berkas lokal dari node_modules, bukan masukan pengguna) ke halaman
  // uji, seperti di check.mjs. Hanya di alat uji; kode aplikasi tidak memakai eval atau injeksi skrip.
  await page.evaluate(axeSource)
  const res = await page.evaluate(() =>
    window.axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
      }
    })
  )
  const v = res.violations.map(
    x => `${x.id}(${x.nodes.length}): ${x.nodes[0].target.join(' ')}`
  )
  check(
    v.length === 0,
    `${label}: axe WCAG 2.2 AA tanpa pelanggaran`,
    v.join(' ; ')
  )
}

async function sehat(page, label) {
  const csp = await page.evaluate(() => window.__csp)
  check(csp.length === 0, `${label}: tanpa pelanggaran CSP`, csp.join(' | '))
  check(
    page.log.pageErrors.length === 0,
    `${label}: tanpa galat JavaScript`,
    page.log.pageErrors.join(' | ')
  )
  const luapan = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth
  )
  check(luapan <= 0, `${label}: tanpa luapan horizontal`, `${luapan}px`)
}

try {
  // ---------- Menu Profil, halaman Profil, dan kebijakan ----------
  await section('profil: navigasi desktop', async () => {
    const page = await openPage(DESKTOP)
    await go(page, '/tentang/dasar-hukum')
    check(
      new URL(page.url()).pathname === '/profil/dasar-hukum',
      'profil: tautan lama /tentang/dasar-hukum dialihkan ke /profil/dasar-hukum',
      page.url()
    )
    const nav = await page.$$eval('.mainnav a', a =>
      a.map(x => x.textContent.trim())
    )
    check(
      nav.join('|') ===
        'Beranda|Profil|Dokumen|Pembentukan PUU|Berita|Statistik|SKM (Survei Kepuasan Masyarakat)',
      'profil: urutan menu header Beranda, Profil, Dokumen, ..., SKM',
      nav.join('|')
    )
    for (const path of [
      '/profil',
      '/profil/dasar-hukum',
      '/kebijakan-privasi',
      '/kebijakan-cookie',
      '/kebijakan-csae',
      '/info'
    ]) {
      await go(page, path)
      const cur = await page.$$eval('.mainnav a[aria-current=page]', a =>
        a.map(x => x.textContent.trim())
      )
      check(
        cur.join() === 'Profil',
        `profil: menu Profil aktif di ${path}`,
        cur.join()
      )
    }
    await go(page, '/kebijakan-cookie')
    const grup = await page.$$eval('.sidenav .grp', g =>
      g.map(x => x.textContent.trim())
    )
    check(
      grup.includes('Kebijakan'),
      'profil: menu samping memuat grup Kebijakan',
      grup.join('|')
    )
    const cur = await page.$$eval('.sidenav a[aria-current=page]', a =>
      a.map(x => x.textContent.trim())
    )
    check(
      cur.join() === 'Cookie',
      'profil: Cookie ditandai aktif di menu samping',
      cur.join()
    )
    await page.close()
  })

  await section(
    'profil: Struktur Organisasi (satu menu, isinya gambar dari backend)',
    async () => {
      const page = await openPage(DESKTOP)
      await go(page, '/profil/dasar-hukum')
      const tautan = await page.$$eval('.sidenav a', a =>
        a.map(x => x.textContent.trim())
      )
      check(
        tautan.filter(t => t === 'Struktur Organisasi').length === 1 &&
          !tautan.some(t => /JDIH Instansi|Biro\/Bagian Hukum/.test(t)),
        'struktur: menu samping punya satu "Struktur Organisasi", tanpa JDIH Instansi dan Biro/Bagian Hukum',
        tautan.join('|')
      )
      const grup = await page.$$eval('.sidenav .grp', g =>
        g.map(x => x.textContent.trim())
      )
      check(
        !grup.includes('Struktur Organisasi'),
        'struktur: tidak ada lagi subgrup "Struktur Organisasi"',
        grup.join('|')
      )
      check(
        !(await page.$eval(
          '.sidenav a[href="/profil/struktur-organisasi"]',
          a => a.classList.contains('sub')
        )),
        'struktur: butirnya sejajar dengan halaman lain (bukan sub-menu)'
      )
      check(
        (await page.$('.footer a[href="/profil/struktur-organisasi"]')) !==
          null,
        'struktur: footer menautkan /profil/struktur-organisasi'
      )

      await page.click('.sidenav a[href="/profil/struktur-organisasi"]')
      await page.waitForFunction(
        () => location.pathname === '/profil/struktur-organisasi',
        { timeout: 5000 }
      )
      await page.waitForSelector('.page-figure img', { timeout: 8000 })
      await page.waitForFunction(
        () => {
          const i = document.querySelector('.page-figure img')
          return i && i.complete && i.naturalWidth > 0
        },
        { timeout: 8000 }
      )
      check(
        (await text(page, '.prose h1')) === 'Struktur Organisasi',
        'struktur: halaman berjudul "Struktur Organisasi"'
      )
      const gambar = await page.$eval('.page-figure img', i => ({
        src: i.getAttribute('src'),
        alt: i.alt
      }))
      check(
        gambar.src.endsWith('/halaman/struktur-organisasi/berkas') &&
          /Struktur Organisasi/.test(gambar.alt),
        'struktur: gambar dimuat dari /halaman/struktur-organisasi/berkas dengan teks alternatif',
        JSON.stringify(gambar)
      )
      const penuh = await page.$eval('.page-figure-cap a', a => ({
        href: a.getAttribute('href'),
        t: a.target,
        rel: a.rel,
        nama: a.textContent.replace(/\s+/g, ' ').trim()
      }))
      check(
        penuh.href === gambar.src &&
          penuh.t === '_blank' &&
          /noopener/.test(penuh.rel) &&
          /noreferrer/.test(penuh.rel) &&
          /Buka gambar ukuran penuh/.test(penuh.nama) &&
          /tab baru/.test(penuh.nama),
        'struktur: tautan "Buka gambar ukuran penuh" ke gambar yang sama, tab baru, rel aman',
        JSON.stringify(penuh)
      )
      await axe(page, 'struktur/desktop')
      await sehat(page, 'struktur/desktop')

      // Alamat lama dari subgrup (2.0.1) tetap bekerja.
      for (const lama of [
        '/profil/jdih-instansi',
        '/profil/bagian-hukum',
        '/tentang/jdih-instansi?a=1'
      ]) {
        await go(page, lama)
        const u = new URL(page.url())
        check(
          u.pathname === '/profil/struktur-organisasi',
          `struktur: ${lama} dialihkan ke /profil/struktur-organisasi`,
          page.url()
        )
      }
      await page.close()

      // Hub /info (ponsel): satu butir, tanpa awalan grup.
      const hp = await openPage(PHONE)
      await go(hp, '/info')
      const hub = await hp.$$eval('.srow p, .srow', els =>
        els.map(e => e.textContent.replace(/\s+/g, ' ').trim())
      )
      check(
        hub.some(t => t === 'Struktur Organisasi') &&
          !hub.some(t =>
            /Struktur Organisasi:|JDIH Instansi|Biro\/Bagian Hukum/.test(t)
          ),
        'struktur/ponsel: hub /info memuat satu "Struktur Organisasi" tanpa awalan grup',
        hub.slice(0, 12).join('|')
      )
      await hp.close()

      // Gambar gagal dimuat: keadaan jelas dengan Coba lagi, bukan ikon gambar rusak.
      const gagal = await openPage(DESKTOP)
      let blokir = true
      await gagal.setRequestInterception(true)
      gagal.on('request', req => {
        if (blokir && req.url().includes('/halaman/struktur-organisasi/berkas'))
          return req.respond({
            status: 503,
            contentType: 'text/plain',
            body: 'x'
          })
        return req.continue()
      })
      await go(gagal, '/profil/struktur-organisasi')
      await gagal.waitForSelector('.page-figure-gagal', { timeout: 8000 })
      check(
        (await gagal.$('.page-figure img')) === null &&
          /belum dapat ditampilkan/.test(
            (await text(gagal, '.page-figure-gagal')) ?? ''
          ),
        'struktur/gagal: gambar yang gagal dimuat diganti keadaan "belum dapat ditampilkan"'
      )
      check(
        (await gagal.$eval('.page-figure-gagal', e =>
          e.getAttribute('role')
        )) === 'status',
        'struktur/gagal: keadaan diumumkan (role=status)'
      )
      await axe(gagal, 'struktur/gagal')
      blokir = false
      await gagal.click('.page-figure-gagal button')
      await gagal.waitForFunction(
        () => {
          const i = document.querySelector('.page-figure img')
          return i && i.complete && i.naturalWidth > 0
        },
        { timeout: 8000 }
      )
      pass('struktur/gagal: "Coba lagi" memuat gambar setelah jaringan pulih')
      await gagal.close()
    }
  )

  await section('profil: ponsel', async () => {
    const page = await openPage(PHONE)
    await go(page, '/info')
    const tabs = await page.$$eval('.appnav a', a =>
      a.map(x => `${x.textContent.trim()}=${x.getAttribute('href')}`)
    )
    check(
      tabs.join('|') ===
        'Beranda=/|Profil=/info|Dokumen=/dokumen|Berita=/berita|Statistik=/statistik',
      'profil: tab bawah Beranda, Profil (/info), Dokumen, Berita, Statistik',
      tabs.join('|')
    )
    for (const path of [
      '/info',
      '/kebijakan-privasi',
      '/kebijakan-cookie',
      '/kebijakan-csae',
      '/profil/dasar-hukum'
    ]) {
      await go(page, path)
      const cur = await page.$$eval('.appnav a[aria-current=page]', a =>
        a.map(x => x.textContent.trim())
      )
      check(
        cur.join() === 'Profil',
        `profil: tab Profil aktif di ${path}`,
        cur.join()
      )
    }
    await go(page, '/info')
    const grup = await page.$$eval('#main .group-h', g =>
      g.map(x => x.textContent.trim())
    )
    check(
      grup.join('|') ===
        'Profil instansi|Layanan|Kebijakan|Notifikasi|Tampilan|Tautan terkait',
      'profil: hub memuat grup Profil instansi, Layanan, Kebijakan, Notifikasi, Tampilan, Tautan terkait',
      grup.join('|')
    )
    // Dibawa ke tengah layar dulu: tab bawah (fixed) dapat menutupi baris di dekat tepi bawah.
    await page.$eval('a.srow[href="/kebijakan-privasi"]', el =>
      el.scrollIntoView({ block: 'center' })
    )
    await page.click('a.srow[href="/kebijakan-privasi"]')
    await page.waitForFunction(
      () => location.pathname === '/kebijakan-privasi',
      { timeout: 5000 }
    )
    check(
      (await text(page, 'h1')) === 'Kebijakan Privasi',
      'profil: baris Privasi di hub membuka Kebijakan Privasi'
    )
    await page.close()
  })

  await section('kebijakan: isi dan daftar isi', async () => {
    for (const vp of [DESKTOP, PHONE]) {
      const nama = vp === DESKTOP ? 'desktop' : 'ponsel'
      const page = await openPage(vp)
      await go(page, '/kebijakan-privasi')
      check(
        (await page.$('.badge.sample')) !== null,
        `kebijakan/${nama}: berlabel "Naskah contoh" selama isian instansi belum diisi`
      )
      const fill = await page.$$eval('.fill', f => f.length)
      check(
        fill >= 4,
        `kebijakan/${nama}: isian instansi yang kosong bertanda [diisi instansi]`,
        `n=${fill}`
      )
      const isi = await page.$eval('.policy', el =>
        el.textContent.replace(/\s+/g, ' ')
      )
      check(
        /Asisten AI\./.test(isi) === ASISTEN,
        `kebijakan/${nama}: butir Asisten AI hanya terbit bila Asisten aktif (${ASISTEN})`
      )
      check(
        /Survei Digital SPBE/.test(isi) === SURVEI,
        `kebijakan/${nama}: butir Survei Digital SPBE hanya terbit bila Survei aktif (${SURVEI})`
      )
      check(
        /WhatsApp\./.test(isi.replace(/Tombol WhatsApp membuka/g, '')) ===
          (WA !== ''),
        `kebijakan/${nama}: butir WhatsApp hanya terbit bila nomor diisi (${WA !== ''})`
      )
      // Daftar isi: bentuk sesuai lebar (di dalam naskah < 1280 px, di samping >= 1280 px).
      const sel =
        vp === DESKTOP ? '.toc-side a[href="#s4"]' : '.toc-inline summary'
      // Elemen dibawa ke tengah layar dulu: di ponsel tab bawah (fixed) bisa menutupi elemen
      // yang "terlihat" di dekat tepi bawah, dan klik tengah akan mengenai tab itu.
      const klik = async s => {
        await page.$eval(s, el => el.scrollIntoView({ block: 'center' }))
        await page.click(s)
      }
      if (vp === PHONE) await klik(sel)
      await klik(vp === DESKTOP ? sel : '.toc-inline a[href="#s4"]')
      await page.waitForFunction(() => location.hash === '#s4', {
        timeout: 4000
      })
      await sleep(500)
      const foc = await page.evaluate(() => document.activeElement?.id)
      check(
        foc === 's4',
        `kebijakan/${nama}: daftar isi menuju bagian dan memindahkan fokus ke judulnya`,
        String(foc)
      )
      await sehat(page, `kebijakan/${nama}`)
      await page.close()
    }
  })

  await section('kebijakan cookie: hapus data tersimpan', async () => {
    const page = await openPage(DESKTOP)
    await go(page, '/kebijakan-cookie')
    const baris = await page.$$eval('.tbl tbody tr th code', c =>
      c.map(x => x.textContent.trim())
    )
    check(
      baris.join('|') === 'jdih:tampilan|jdih:aksesibilitas|jdih:notifikasi',
      'cookie: tabel memuat ketiga entri penyimpanan lokal',
      baris.join('|')
    )
    await page.evaluate(() => {
      localStorage.setItem(
        'jdih:tampilan',
        JSON.stringify({ theme: 'dark', text: 'large' })
      )
      localStorage.setItem('jdih:aksesibilitas', JSON.stringify({ gray: true }))
      localStorage.setItem(
        'jdih:notifikasi',
        JSON.stringify({ aktif: true, jenis: ['perda'] })
      )
      localStorage.setItem('situs-lain:kunci', 'tetap')
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#main')
    check(
      await hasHtmlAttr(page, 'data-a11y-gray'),
      'cookie: pilihan tersimpan diterapkan saat muat'
    )
    await page.click('.manage button')
    await sleep(500)
    const s = await storage(page)
    check(
      !('jdih:tampilan' in s) &&
        !('jdih:aksesibilitas' in s) &&
        !('jdih:notifikasi' in s),
      'cookie: Hapus data tersimpan menghapus ketiga entri',
      JSON.stringify(s)
    )
    check(
      s['situs-lain:kunci'] === 'tetap',
      'cookie: kunci milik pihak lain tidak disentuh'
    )
    check(
      !(await hasHtmlAttr(page, 'data-a11y-gray')),
      'cookie: efek aksesibilitas langsung hilang'
    )
    check(
      (await page.evaluate(() => document.documentElement.dataset.text)) ===
        'normal',
      'cookie: ukuran teks kembali normal'
    )
    check(
      /dihapus/.test(String(await text(page, '.toast'))),
      'cookie: ada pesan konfirmasi (snackbar)'
    )
    await page.close()
  })

  await section(
    'kebijakan CSAE: naskah final, kontak, dan navigasi',
    async () => {
      for (const vp of [DESKTOP, PHONE]) {
        const nama = vp === DESKTOP ? 'desktop' : 'ponsel'
        const page = await openPage(vp)
        await go(page, '/kebijakan-csae')
        check(
          (await text(page, 'h1')) ===
            'Kebijakan Standar Keselamatan Anak (CSAE)',
          `csae/${nama}: judul halaman`
        )
        // Naskah dari instansi, tidak memakai isian env: tanpa label contoh,
        // penanda isian kosong, baris tanggal, ringkasan, maupun catatan akhir.
        const tanda = await page.evaluate(() =>
          [
            '.badge.sample',
            '.fill',
            '.policy-meta',
            '.summary',
            '.note-end'
          ].map(s => document.querySelector(s) !== null)
        )
        check(
          tanda.every(ada => !ada),
          `csae/${nama}: naskah final tanpa label contoh, penanda isian, tanggal, dan ringkasan`,
          tanda.join()
        )
        const bagian = await page.$$eval('.prose h2[id]', h => h.map(x => x.id))
        check(
          bagian.join() === 's1,s2,s3,s4,s5',
          `csae/${nama}: lima bagian`,
          bagian.join()
        )
        const isi = await page.$eval('.policy', el =>
          el.textContent.replace(/\s+/g, ' ')
        )
        check(
          /CSAE/.test(isi) && /CSAM/.test(isi) && /dilarang keras/.test(isi),
          `csae/${nama}: naskah memuat CSAE, CSAM, dan larangan`
        )
        const surel = await page.$$eval('.prose a[href^="mailto:"]', a =>
          a.map(x => `${x.textContent.trim()}=${x.getAttribute('href')}`)
        )
        check(
          surel.join('|') ===
            'sekretariatdprd@singkawangkota.go.id=mailto:sekretariatdprd@singkawangkota.go.id|dinaskominfosingkawang@gmail.com=mailto:dinaskominfosingkawang@gmail.com',
          `csae/${nama}: kedua kontak resmi berupa tautan email`,
          surel.join('|')
        )
        // Daftar isi seperti halaman kebijakan lain: samping >= 1280 px, di dalam naskah di bawahnya.
        const klik = async s => {
          await page.$eval(s, el => el.scrollIntoView({ block: 'center' }))
          await page.click(s)
        }
        if (vp === PHONE) await klik('.toc-inline summary')
        await klik(
          vp === DESKTOP
            ? '.toc-side a[href="#s5"]'
            : '.toc-inline a[href="#s5"]'
        )
        await page.waitForFunction(() => location.hash === '#s5', {
          timeout: 4000
        })
        await sleep(500)
        const foc = await page.evaluate(() => document.activeElement?.id)
        check(
          foc === 's5',
          `csae/${nama}: daftar isi menuju bagian dan memindahkan fokus ke judulnya`,
          String(foc)
        )
        await sehat(page, `csae/${nama}`)
        await page.close()
      }

      // Menu samping Profil (desktop): grup Kebijakan memuat halaman ini dan menandainya aktif.
      const desk = await openPage(DESKTOP)
      await go(desk, '/kebijakan-csae')
      const cur = await desk.$$eval('.sidenav a[aria-current=page]', a =>
        a.map(x => x.textContent.trim())
      )
      check(
        cur.join() === 'Keselamatan Anak',
        'csae: Keselamatan Anak ditandai aktif di menu samping',
        cur.join()
      )
      await desk.close()

      // Hub Profil (ponsel): baris baru di grup Kebijakan membuka halaman.
      const hp = await openPage(PHONE)
      await go(hp, '/info')
      await hp.$eval('a.srow[href="/kebijakan-csae"]', el =>
        el.scrollIntoView({ block: 'center' })
      )
      await hp.click('a.srow[href="/kebijakan-csae"]')
      await hp.waitForFunction(() => location.pathname === '/kebijakan-csae', {
        timeout: 5000
      })
      check(
        (await text(hp, 'h1')) === 'Kebijakan Standar Keselamatan Anak (CSAE)',
        'csae: baris Keselamatan Anak di hub membuka halamannya'
      )
      await hp.close()
    }
  )

  await section('footer: tautan hukum dan pengaturan tampilan', async () => {
    const page = await openPage(DESKTOP)
    await go(page, '/')
    const legal = await page.$$eval('.footer .legal nav a', a =>
      a.map(x => `${x.textContent.trim()}=${x.getAttribute('href')}`)
    )
    check(
      legal.join('|') ===
        'Kebijakan Privasi=/kebijakan-privasi|Kebijakan Cookie=/kebijakan-cookie|Keselamatan Anak (CSAE)=/kebijakan-csae',
      'footer: bilah hukum menautkan ketiga kebijakan',
      legal.join('|')
    )
    const kolom = await page.$$eval('.footer h2', h =>
      h.map(x => x.textContent.trim())
    )
    check(
      kolom.includes('Profil') && !kolom.includes('Tentang'),
      'footer: kolom Profil menggantikan Tentang',
      kolom.join('|')
    )
    await page.click('.footer .fbtn')
    await sleep(300)
    check(
      await vis(page, '#a11y-panel'),
      'footer: tombol Pengaturan tampilan membuka panel aksesibilitas (>= 1024 px)'
    )
    check(
      (await active(page)).includes('a11y-title'),
      'footer: fokus pindah ke judul panel',
      String(await active(page))
    )
    await page.keyboard.press('Escape')
    await sleep(200)
    check(!(await vis(page, '#a11y-panel')), 'footer: Esc menutup panel')
    check(
      (await active(page)).includes('fbtn'),
      'footer: fokus kembali ke tombol footer',
      String(await active(page))
    )
    await page.close()

    const tab = await openPage(TABLET)
    await go(tab, '/')
    const href = await tab.$$eval('.footer a', a =>
      a
        .filter(x => x.textContent.trim() === 'Pengaturan tampilan')
        .map(x => x.getAttribute('href'))
    )
    check(
      href.join() === '/info#tampilan',
      'footer: di bawah 1024 px menjadi tautan ke Profil > Tampilan',
      href.join()
    )
    await tab.close()
  })

  // ---------- Widget aksesibilitas ----------
  await section('aksesibilitas: panel di desktop', async () => {
    const page = await openPage(DESKTOP)
    await go(page, '/')
    check(
      await vis(page, '.a11y-trigger'),
      'a11y: tombol terlihat di >= 1024 px'
    )
    const t = await rect(page, '.a11y-trigger')
    check(
      t.w === 48 && t.h === 48 && t.x === 16,
      'a11y: tombol 48 px di kiri bawah',
      JSON.stringify(t)
    )
    check(!(await vis(page, '#a11y-panel')), 'a11y: panel tertutup saat dimuat')
    check(
      !(await active(page)).includes('a11y'),
      'a11y: tidak ada autofokus saat dimuat'
    )
    check(
      (await page.$eval('.a11y-trigger', b =>
        b.getAttribute('aria-expanded')
      )) === 'false',
      'a11y: aria-expanded false saat tertutup'
    )
    await page.click('.a11y-trigger')
    await sleep(250)
    check(await vis(page, '#a11y-panel'), 'a11y: klik membuka panel')
    check(
      (await active(page)).includes('a11y-title'),
      'a11y: fokus ke judul panel saat dibuka',
      String(await active(page))
    )
    check(
      (await page.$eval('.a11y-trigger', b =>
        b.getAttribute('aria-expanded')
      )) === 'true',
      'a11y: aria-expanded true saat terbuka'
    )
    await page.keyboard.press('Escape')
    await sleep(200)
    check(!(await vis(page, '#a11y-panel')), 'a11y: Esc menutup panel')
    check(
      (await active(page)).includes('a11y-trigger'),
      'a11y: fokus kembali ke tombol',
      String(await active(page))
    )

    // Sakelar: atribut di <html>, penyimpanan, dan efek.
    await page.click('.a11y-trigger')
    const tile = label =>
      page.evaluate(l => {
        const b = [...document.querySelectorAll('.a11y-tile')].find(
          x => x.textContent.trim() === l
        )
        b?.click()
        return b?.getAttribute('aria-pressed')
      }, label)
    await tile('Kontras tinggi')
    await tile('Jarak teks lebih lega')
    await tile('Garis bawah dan sorot tautan')
    await tile('Skala abu-abu')
    await tile('Hentikan animasi')
    await sleep(300)
    for (const [attr, nilai] of [
      ['a11yContrast', 'high'],
      ['a11yMotion', 'off']
    ]) {
      check(
        (await page.evaluate(
          a => document.documentElement.dataset[a],
          attr
        )) === nilai,
        `a11y: atribut ${attr}=${nilai} terpasang`
      )
    }
    for (const attr of [
      'data-a11y-spacing',
      'data-a11y-links',
      'data-a11y-gray'
    ]) {
      check(await hasHtmlAttr(page, attr), `a11y: atribut ${attr} terpasang`)
    }
    const st = JSON.parse((await storage(page))['jdih:aksesibilitas'] ?? '{}')
    check(
      st.contrast === true &&
        st.spacing === true &&
        st.links === true &&
        st.gray === true &&
        st.motion === true &&
        st.cursor === false,
      'a11y: pilihan tersimpan di jdih:aksesibilitas',
      JSON.stringify(st)
    )
    check(
      (await text(page, '.a11y [role=status]')).includes('Hentikan animasi'),
      'a11y: perubahan diumumkan lewat wilayah aria-live',
      String(await text(page, '.a11y [role=status]'))
    )
    const hero = await page.$eval('.hero .pp', b =>
      b.getAttribute('aria-label')
    )
    check(
      hero === 'Putar pergantian foto latar',
      'a11y: Hentikan animasi menghentikan slider hero',
      hero
    )
    check(
      (await page.evaluate(
        () => getComputedStyle(document.documentElement).filter
      )) === 'grayscale(1)',
      'a11y: skala abu-abu menerapkan filter pada <html>'
    )
    await axe(page, 'a11y/desktop semua pilihan aktif, panel terbuka')
    await sehat(page, 'a11y/desktop')

    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#main')
    check(
      await hasHtmlAttr(page, 'data-a11y-gray'),
      'a11y: pilihan bertahan setelah muat ulang'
    )

    // Fokus yang keluar menutup panel tanpa merebut fokus.
    await page.click('.a11y-trigger')
    await sleep(200)
    await page.evaluate(() => document.querySelector('a.skip').focus())
    await sleep(200)
    check(!(await vis(page, '#a11y-panel')), 'a11y: fokus keluar menutup panel')
    check(
      (await active(page)).includes('skip'),
      'a11y: fokus tidak direbut kembali',
      String(await active(page))
    )

    // Atur ulang.
    await page.click('.a11y-trigger')
    await sleep(200)
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('.a11y button')].find(x =>
        x.textContent.includes('Atur ulang')
      )
      b.click()
    })
    await sleep(300)
    check(
      !(await hasHtmlAttr(page, 'data-a11y-contrast')) &&
        !(await hasHtmlAttr(page, 'data-a11y-gray')),
      'a11y: Atur ulang melepas semua efek'
    )
    const st2 = JSON.parse((await storage(page))['jdih:aksesibilitas'] ?? '{}')
    check(
      Object.values(st2).every(v => v === false),
      'a11y: Atur ulang menyimpan semua pilihan mati',
      JSON.stringify(st2)
    )
    const link = await page.$eval('.a11y-note a', a => a.getAttribute('href'))
    check(
      link === '/kebijakan-cookie',
      'a11y: catatan penyimpanan menaut ke Kebijakan Cookie',
      link
    )
    await page.close()
  })

  await section('aksesibilitas: tema dan ukuran teks satu sumber', async () => {
    const page = await openPage(DESKTOP)
    await go(page, '/')
    await page.click('.a11y-trigger')
    await sleep(200)
    await page.evaluate(() => {
      const klik = l =>
        [...document.querySelectorAll('.a11y .seg button')]
          .find(x => x.textContent.trim() === l)
          .click()
      klik('Gelap')
      klik('Besar')
    })
    await sleep(300)
    const dari = await page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      text: document.documentElement.dataset.text
    }))
    check(
      dari.theme === 'dark' && dari.text === 'large',
      'a11y: tema dan ukuran teks dari panel diterapkan',
      JSON.stringify(dari)
    )
    const tampil = JSON.parse((await storage(page))['jdih:tampilan'])
    check(
      tampil.theme === 'dark' && tampil.text === 'large',
      'a11y: tema dan ukuran teks tetap di jdih:tampilan',
      JSON.stringify(tampil)
    )
    // Tombol tema di header memakai sumber yang sama.
    await page.keyboard.press('Escape')
    await page.click('.theme-toggle')
    await sleep(200)
    check(
      (await page.evaluate(() => document.documentElement.dataset.theme)) ===
        'light',
      'a11y: tombol tema di header memakai sumber yang sama'
    )
    await page.close()
  })

  await section(
    'aksesibilitas: di bawah 1024 px (Profil > Tampilan)',
    async () => {
      const tab = await openPage(TABLET)
      await go(tab, '/')
      check(
        !(await vis(tab, '.a11y-trigger')),
        'a11y: tombol melayang tidak ada di tablet'
      )
      await go(tab, '/info')
      const baris = await tab.$$eval('.srow-sw', r =>
        r
          .filter(x => x.getBoundingClientRect().height > 0)
          .map(x => x.textContent.trim())
      )
      check(
        baris.length === 5 || baris.length === 6,
        'a11y: baris sakelar tampil di Profil > Tampilan',
        baris.join('|')
      )
      const tinggi = await tab.$$eval('.srow-sw', r =>
        r.map(x => x.getBoundingClientRect().height)
      )
      check(
        tinggi.every(h => h === 0 || h >= 56),
        'a11y: tiap baris sakelar >= 56 px',
        tinggi.join()
      )
      await tab.evaluate(() => {
        const b = [...document.querySelectorAll('.srow-sw')].find(x =>
          x.textContent.includes('Kontras tinggi')
        )
        b.click()
      })
      await sleep(300)
      check(
        await hasHtmlAttr(tab, 'data-a11y-contrast'),
        'a11y: sakelar di Profil menerapkan kontras tinggi'
      )
      const aria = await tab.$$eval('.srow-sw', r =>
        r
          .find(x => x.textContent.includes('Kontras tinggi'))
          .getAttribute('aria-checked')
      )
      check(aria === 'true', 'a11y: sakelar berstatus aria-checked true', aria)
      check(
        !(await vis(tab, '.srow-open')),
        'a11y: baris pembuka panel tersembunyi di tablet'
      )
      await axe(tab, 'a11y/tablet Profil > Tampilan')
      await tab.close()

      const dsk = await openPage(DESKTOP)
      await go(dsk, '/info')
      check(
        await vis(dsk, '.srow-open'),
        'a11y: desktop menampilkan satu baris "Aksesibilitas dan tampilan"'
      )
      check(
        (await dsk.$$eval(
          '.srow-sw',
          r => r.filter(x => x.getBoundingClientRect().height > 0).length
        )) === 0,
        'a11y: desktop tidak menduplikasi sakelar'
      )
      await dsk.click('.srow-open')
      await sleep(250)
      check(await vis(dsk, '#a11y-panel'), 'a11y: baris pembuka membuka panel')
      await dsk.keyboard.press('Escape')
      await sleep(200)
      check(
        (await active(dsk)).includes('srow-open'),
        'a11y: Esc mengembalikan fokus ke baris pembuka',
        String(await active(dsk))
      )
      await dsk.close()

      const hp = await openPage(PHONE)
      await go(hp, '/')
      check(
        !(await vis(hp, '.a11y-trigger')),
        'a11y: tombol melayang tidak ada di ponsel'
      )
      await hp.close()
    }
  )

  // ---------- Tombol kanan bawah ----------
  await section('kanan bawah: keadaan konfigurasi', async () => {
    const page = await openPage(DESKTOP)
    await pasangPencegat(page)
    await go(page, '/')
    const ada = (await page.$('.fabs')) !== null
    check(
      ada === N_BUTIR > 0,
      `kanan bawah: widget dirender hanya bila ada fitur aktif (${SURVEI}, ${ASISTEN}, ${WA !== ''})`
    )
    check(
      ((await page.$('#survei-panel')) !== null) === SURVEI &&
        ((await page.$('.fab-survei')) !== null) === SURVEI,
      `kanan bawah: tombol dan panel Survei hanya dirender bila Survei aktif (${SURVEI})`
    )
    check(
      (await page.$('iframe')) === null,
      'kanan bawah: tidak ada bingkai (iframe) sebelum panel Survei dibuka'
    )
    if (ada) {
      const bentuk = await page.$eval('.fabs', el => ({
        mode: el.dataset.mode,
        n: el.dataset.n,
        fabs: document.documentElement.dataset.fabs
      }))
      check(
        bentuk.n === String(N_BUTIR) &&
          bentuk.fabs === String(N_BUTIR) &&
          bentuk.mode === (N_BUTIR === 1 ? 'satu' : 'menu'),
        `kanan bawah: bentuk mengikuti jumlah butir aktif (${N_BUTIR})`,
        JSON.stringify(bentuk)
      )
    }
    check(
      ((await page.$('#chat-panel')) !== null) === ASISTEN,
      'kanan bawah: panel Asisten hanya dirender bila Asisten aktif'
    )
    check(
      ((await page.$('.fab-wa')) !== null) === (WA !== ''),
      'kanan bawah: tombol WhatsApp hanya dirender bila nomor diisi'
    )
    check(
      ((await page.$('.fab-chat')) !== null) === ASISTEN,
      'kanan bawah: tombol Asisten hanya dirender bila Asisten aktif'
    )
    if (N_BUTIR <= 1) {
      check(
        (await page.$('.fab-trigger')) === null,
        'kanan bawah: satu butir atau kurang tidak punya pemicu menu'
      )
      check(
        (await page.$('#fab-menu')) === null,
        'kanan bawah: satu butir atau kurang tidak punya menu'
      )
    }
    check(
      page.log.asisten === 0,
      'kanan bawah: tidak ada permintaan ke Asisten sebelum dibuka',
      `n=${page.log.asisten}`
    )
    check(
      page.log.survei.length === 0,
      'kanan bawah: tidak ada permintaan ke SPBE sebelum panel Survei dibuka',
      JSON.stringify(page.log.survei)
    )
    await page.close()
  })

  if (ASISTEN && WA !== '' && !SURVEI) {
    await section('kanan bawah: desktop dua tombol', async () => {
      const page = await openPage(DESKTOP)
      await go(page, '/')
      check(
        !(await vis(page, '.fab-trigger')),
        'kanan bawah/desktop: pemicu menu tersembunyi'
      )
      const opts = await page.$$eval('.fab-opt', o =>
        o.map(x => {
          const r = x.getBoundingClientRect()
          return {
            c: x.className,
            w: r.width,
            h: r.height,
            r: innerWidth - r.right,
            b: innerHeight - r.bottom,
            y: r.y
          }
        })
      )
      check(
        opts.length === 2 &&
          opts.every(o => o.w === 52 && o.h === 52 && o.r === 16),
        'kanan bawah/desktop: dua tombol bulat 52 px di kanan',
        JSON.stringify(opts)
      )
      check(
        opts[0].c.includes('fab-chat') && opts[0].y < opts[1].y,
        'kanan bawah/desktop: Asisten di atas, WhatsApp di bawah'
      )
      check(
        opts[1].b === 16,
        'kanan bawah/desktop: tombol bawah 16 px dari tepi',
        String(opts[1].b)
      )
      const wa = await page.$eval('.fab-wa', a => ({
        href: a.getAttribute('href'),
        t: a.target,
        rel: a.rel,
        name: a.textContent.replace(/\s+/g, ' ').trim()
      }))
      check(
        wa.href.startsWith(`https://wa.me/${WA}?text=`),
        'kanan bawah: tautan https://wa.me/<nomor>?text=...',
        wa.href
      )
      check(
        wa.t === '_blank' &&
          /noopener/.test(wa.rel) &&
          /noreferrer/.test(wa.rel),
        'kanan bawah: WhatsApp dibuka di tab baru dengan rel aman',
        `${wa.t} ${wa.rel}`
      )
      check(
        /membuka WhatsApp di tab baru/.test(wa.name),
        'kanan bawah: nama aksesibel WhatsApp menyebut tab baru',
        wa.name
      )
      const scripts = await page.$$eval('script[src]', s =>
        s.map(x => x.src).filter(x => /whatsapp|wa\.me|facebook/i.test(x))
      )
      check(
        scripts.length === 0,
        'kanan bawah: tidak ada skrip WhatsApp atau Meta'
      )
      await axe(page, 'kanan bawah/desktop')
      await sehat(page, 'kanan bawah/desktop')
      await page.close()
    })

    await section(
      'kanan bawah: satu tombol dan menu (ponsel, tablet)',
      async () => {
        for (const [nama, vp, rail] of [
          ['ponsel', PHONE, false],
          ['tablet', TABLET, true]
        ]) {
          const page = await openPage(vp)
          await go(page, '/')
          check(
            await vis(page, '.fab-trigger'),
            `menu/${nama}: satu pemicu terlihat`
          )
          const pm = await rect(page, '.fab-trigger')
          check(
            pm.w === 52 && pm.h === 52,
            `menu/${nama}: pemicu 52 px`,
            JSON.stringify(pm)
          )
          check(
            !(await vis(page, '.fab-menu')),
            `menu/${nama}: menu tertutup saat dimuat`
          )
          check(
            !(await active(page)).includes('fab'),
            `menu/${nama}: tidak ada autofokus`
          )
          await page.click('.fab-trigger')
          await sleep(250)
          check(
            (await page.$eval('.fab-trigger', b =>
              b.getAttribute('aria-expanded')
            )) === 'true',
            `menu/${nama}: aria-expanded true saat terbuka`
          )
          const tinggi = await page.$$eval('.fab-opt', o =>
            o.map(x => x.getBoundingClientRect().height)
          )
          check(
            tinggi.length === 2 && tinggi.every(h => h >= 56),
            `menu/${nama}: dua pilihan >= 56 px`,
            tinggi.join()
          )
          const menu = await rect(page, '.fab-menu')
          check(
            menu.x >= 0 &&
              menu.y >= 0 &&
              menu.r <= vp.width &&
              menu.b <= vp.height,
            `menu/${nama}: menu di dalam layar`,
            JSON.stringify(menu)
          )
          const nav = await rect(page, '.appnav')
          check(
            !intersects(menu, nav) &&
              !intersects(await rect(page, '.fab-trigger'), nav),
            `menu/${nama}: tidak menimpa ${rail ? 'rail kiri' : 'tab bawah'}`,
            JSON.stringify({ menu, nav })
          )
          await page.keyboard.press('Escape')
          await sleep(200)
          check(
            !(await vis(page, '.fab-menu')),
            `menu/${nama}: Esc menutup menu`
          )
          check(
            (await active(page)).includes('fab-trigger'),
            `menu/${nama}: fokus kembali ke pemicu`,
            String(await active(page))
          )
          // Klik di luar menutup.
          await page.click('.fab-trigger')
          await sleep(200)
          await page.mouse.click(10, 300)
          await sleep(200)
          check(
            !(await vis(page, '.fab-menu')),
            `menu/${nama}: klik di luar menutup menu`
          )
          // Papan ketik: Enter membuka, panah/Tab ke pilihan.
          await page.focus('.fab-trigger')
          await page.keyboard.press('Enter')
          await sleep(200)
          check(
            await vis(page, '.fab-menu'),
            `menu/${nama}: Enter membuka menu`
          )
          await page.keyboard.press('Tab')
          check(
            (await active(page)).includes('fab-chat'),
            `menu/${nama}: Tab dari pemicu ke pilihan Asisten`,
            String(await active(page))
          )
          // Memilih Asisten membuka panel dan menyembunyikan pemicu.
          await page.keyboard.press('Enter')
          await sleep(300)
          check(
            await vis(page, '#chat-panel'),
            `menu/${nama}: memilih Asisten membuka panel`
          )
          check(
            !(await vis(page, '.fab-menu')),
            `menu/${nama}: menu menutup saat Asisten dipilih`
          )
          check(
            !(await vis(page, '.fab-trigger')),
            `menu/${nama}: pemicu disembunyikan selama panel terbuka`
          )
          check(
            (await active(page)).includes('chat-title'),
            `menu/${nama}: fokus ke judul panel`,
            String(await active(page))
          )
          if (rail) {
            const p = await rect(page, '#chat-panel')
            check(
              p.x >= 80,
              'menu/tablet: panel tidak menimpa rail kiri',
              JSON.stringify(p)
            )
          }
          await page.keyboard.press('Escape')
          await sleep(250)
          check(
            !(await vis(page, '#chat-panel')),
            `menu/${nama}: Esc menutup panel`
          )
          check(
            (await active(page)).includes('fab-trigger'),
            `menu/${nama}: fokus kembali ke pemicu setelah panel`,
            String(await active(page))
          )
          await axe(page, `menu/${nama}`)
          await page.click('.fab-trigger')
          await sleep(250)
          await axe(page, `menu/${nama} terbuka`)
          await sehat(page, `menu/${nama}`)
          await page.close()
        }
      }
    )
  }

  if (WA !== '' && !ASISTEN && !SURVEI) {
    await section('kanan bawah: hanya WhatsApp', async () => {
      for (const [nama, vp] of [
        ['desktop', DESKTOP],
        ['ponsel', PHONE],
        ['tablet', TABLET]
      ]) {
        const page = await openPage(vp)
        await go(page, '/')
        const solo = await page.$$eval('.fabs a, .fabs button', e =>
          e.map(x => `${x.tagName}.${x.className}`)
        )
        check(
          solo.length === 1 && solo[0].includes('fab-solo'),
          `wa-saja/${nama}: tepat satu tombol`,
          solo.join('|')
        )
        const r = await rect(page, '.fab-solo')
        check(
          r.w === 52 && r.h === 52,
          `wa-saja/${nama}: bulat 52 px`,
          JSON.stringify(r)
        )
        check(
          (await page.$('.fabs [aria-expanded], .fabs [aria-controls]')) ===
            null,
          `wa-saja/${nama}: tanpa menu dan atribut disclosure`
        )
        const href = await page.$eval('.fab-solo', a => a.getAttribute('href'))
        check(
          href.startsWith(`https://wa.me/${WA}?text=`),
          `wa-saja/${nama}: langsung membuka WhatsApp`,
          href
        )
        await axe(page, `wa-saja/${nama}`)
        await page.close()
      }
    })
  }

  if (ASISTEN && WA === '' && !SURVEI) {
    await section('kanan bawah: hanya Asisten', async () => {
      for (const [nama, vp] of [
        ['desktop', DESKTOP],
        ['ponsel', PHONE]
      ]) {
        const page = await openPage(vp)
        await go(page, '/')
        const solo = await page.$$eval('.fabs > a, .fabs > button', e =>
          e.map(x => x.className)
        )
        check(
          solo.length === 1 && solo[0].includes('fab-solo'),
          `asisten-saja/${nama}: tepat satu tombol`,
          solo.join('|')
        )
        check(
          (await page.$('.fab-wa')) === null,
          `asisten-saja/${nama}: tanpa WhatsApp`
        )
        await page.click('.fab-solo')
        await sleep(300)
        check(
          await vis(page, '#chat-panel'),
          `asisten-saja/${nama}: tombol langsung membuka panel`
        )
        if (vp === PHONE) {
          check(
            !(await vis(page, '.fab-solo')),
            'asisten-saja/ponsel: tombol disembunyikan selama panel terbuka'
          )
        }
        await page.keyboard.press('Escape')
        await sleep(250)
        check(
          !(await vis(page, '#chat-panel')),
          `asisten-saja/${nama}: Esc menutup panel`
        )
        check(
          (await active(page)).includes('fab-solo'),
          `asisten-saja/${nama}: fokus kembali ke tombol`,
          String(await active(page))
        )
        await axe(page, `asisten-saja/${nama}`)
        await page.close()
      }
    })
  }

  if (ASISTEN) {
    await section('asisten: percakapan', async () => {
      const page = await openPage(DESKTOP)
      await pasangPencegat(page)
      await go(page, '/')
      await page.click('.fab-chat')
      await sleep(300)
      check(
        page.log.asisten === 0,
        'asisten: membuka panel tidak mengirim permintaan',
        `n=${page.log.asisten}`
      )
      check(
        (await page.$$eval('.chips-q .chip', c => c.length)) === 3,
        'asisten: sapaan dengan tiga contoh pertanyaan'
      )
      check(
        /belum bisa membaca isi pasal/.test(
          String(await text(page, '.chat-log'))
        ),
        'asisten: sapaan menyebut lingkup yang jujur'
      )
      await axe(page, 'asisten/awal')

      await page.click('.chips-q .chip')
      await page.waitForSelector('.msg.bot .srcs', { timeout: 6000 })
      const me = await text(page, '.msg.me .bub')
      check(
        /retribusi pasar/i.test(String(me)),
        'asisten: pertanyaan tampil sebagai gelembung pengguna',
        String(me)
      )
      const src = await page.$$eval('.srcs .src', s =>
        s.map(x => ({
          tag: x.tagName,
          href: x.getAttribute('href'),
          t: x.textContent.replace(/\s+/g, ' ').trim()
        }))
      )
      check(src.length === 2, 'asisten: dua kartu sumber', JSON.stringify(src))
      check(
        src[0].tag === 'A' && src[0].href === '/dokumen/117',
        'asisten: sumber dari host sendiri menjadi rute /dokumen/117',
        JSON.stringify(src[0])
      )
      check(
        src[1].tag === 'DIV' && src[1].href === null,
        'asisten: sumber dari situs lain tampil tanpa tautan',
        JSON.stringify(src[1])
      )
      check(
        /Berlaku/.test(src[0].t) && /Dicabut/.test(src[1].t),
        'asisten: status berlaku dan dicabut ditampilkan'
      )
      check(
        (await page.$$eval('.chat-log a[target=_blank]', a => a.length)) === 0,
        'asisten: tidak ada tautan keluar di jawaban'
      )
      check(
        (await page.$('.chips-q')) === null,
        'asisten: contoh pertanyaan hilang setelah percakapan dimulai'
      )
      await axe(page, 'asisten/jawaban')
      // Tautan sumber membuka dokumen di dalam aplikasi.
      await page.click('.srcs a.src')
      await page.waitForFunction(() => location.pathname === '/dokumen/117', {
        timeout: 6000
      })
      check(true, 'asisten: kartu sumber membuka halaman dokumen di aplikasi')
      await sleep(600)
      // Berpindah halaman memindahkan fokus ke judul; fokus yang keluar menutup panel (seperti
      // menu dan widget aksesibilitas), tetapi percakapan bertahan selama halaman tidak dimuat ulang.
      check(
        !(await vis(page, '#chat-panel')),
        'asisten: berpindah halaman memindahkan fokus ke judul dan menutup panel'
      )
      await page.click('.fab-chat')
      await sleep(300)
      check(
        (await page.$$eval('.msg.me', m => m.length)) === 1,
        'asisten: percakapan bertahan setelah panel dibuka kembali'
      )

      // Masukan: batas panjang, Enter, Shift+Enter.
      await page.click('#chat-q')
      await page.type('#chat-q', 'ab')
      await page.keyboard.press('Enter')
      await sleep(200)
      check(
        /minimal 3/.test(String(await text(page, '#chat-err'))),
        'asisten: pertanyaan < 3 karakter ditolak dengan pesan',
        String(await text(page, '#chat-err'))
      )
      check(
        (await page.$eval('#chat-q', t => t.getAttribute('aria-invalid'))) ===
          'true',
        'asisten: kolom ditandai aria-invalid'
      )
      check(
        (await page.$$eval('.msg.me', m => m.length)) === 1,
        'asisten: pertanyaan yang ditolak tidak dikirim'
      )
      await page.type('#chat-q', 'c')
      await page.keyboard.down('Shift')
      await page.keyboard.press('Enter')
      await page.keyboard.up('Shift')
      check(
        (await page.$eval('#chat-q', t => t.value)).includes('\n'),
        'asisten: Shift+Enter membuat baris baru, tidak mengirim'
      )
      check(
        (await text(page, '.chat-count')) === '4/500',
        'asisten: penghitung karakter',
        String(await text(page, '.chat-count'))
      )
      check(
        (await page.$eval('#chat-q', t => t.maxLength)) === 500,
        'asisten: batas 500 karakter pada kolom'
      )
      await page.$eval('#chat-q', t => {
        t.value = ''
        t.dispatchEvent(new Event('input'))
      })
      await page.type('#chat-q', 'kosong sama sekali')
      await page.keyboard.press('Enter')
      await page.waitForFunction(
        () =>
          document.querySelectorAll('.msg.bot').length >= 2 &&
          !document.querySelector('.msg.bot[aria-busy=true]'),
        { timeout: 6000 }
      )
      check(
        (await page.$eval('#chat-q', t => t.value)) === '',
        'asisten: kolom dikosongkan setelah terkirim'
      )
      check(
        /Cari di Dokumen/.test(String(await ultimaBot(page))),
        'asisten: tanpa sumber menawarkan "Cari di Dokumen"',
        await ultimaBot(page)
      )

      // Keadaan galat.
      await page.type('#chat-q', 'tes limit')
      await page.keyboard.press('Enter')
      await page.waitForSelector('.chat-banner.warn', { timeout: 6000 })
      check(
        (await page.$eval('.chat-banner', b => b.getAttribute('role'))) ===
          'alert' &&
          /Terlalu banyak pertanyaan/.test(
            String(await text(page, '.chat-banner'))
          ),
        'asisten: 429 menampilkan "Terlalu banyak pertanyaan" (role=alert)'
      )
      await page.type('#chat-q', 'tes galat')
      await page.keyboard.press('Enter')
      await page.waitForSelector('.chat-banner.bad', { timeout: 6000 })
      check(
        (
          await page.$$eval('.chat-banner.bad .acts .btn', b =>
            b.map(x => x.textContent.trim().replace(/\s+/g, ' '))
          )
        )
          .join('|')
          .startsWith(
            WA !== ''
              ? 'Coba lagi|Cari manual|WhatsApp'
              : 'Coba lagi|Cari manual'
          ),
        'asisten: gangguan layanan menawarkan Coba lagi, Cari manual, dan WhatsApp bila nomor diisi'
      )
      const before = await page.$$eval('.msg.me', m => m.length)
      await page.click('.chat-banner.bad .acts button')
      await page.waitForSelector('.chat-banner.bad', { timeout: 6000 })
      check(
        (await page.$$eval('.msg.me', m => m.length)) === before,
        'asisten: Coba lagi tidak menggandakan gelembung pengguna'
      )
      await axe(page, 'asisten/galat')

      // Memuat dan Batal.
      await page.type('#chat-q', 'pertanyaan lambat')
      await page.keyboard.press('Enter')
      await page.waitForSelector('.msg.bot[aria-busy=true]', { timeout: 3000 })
      check(
        await page.$eval('.chat-send', b => b.disabled),
        'asisten: tombol kirim nonaktif saat memuat'
      )
      await page.evaluate(() =>
        [...document.querySelectorAll('.msg.bot button')]
          .find(b => b.textContent.trim() === 'Batal')
          .click()
      )
      await sleep(2300)
      check(
        (await page.$('.msg.bot[aria-busy=true]')) === null,
        'asisten: Batal menghentikan pemuatan'
      )
      check(
        !/lambat/.test(String(await ultimaBot(page))),
        'asisten: jawaban yang dibatalkan tidak muncul'
      )

      // Offline.
      await page.setOfflineMode(true)
      await page.type('#chat-q', 'ada perda pasar')
      await page.keyboard.press('Enter')
      await page.waitForSelector('.chat-banner.warn', { timeout: 6000 })
      check(
        /Tidak ada koneksi/.test(String(await text(page, '.chat-banner.warn'))),
        'asisten: offline menampilkan "Tidak ada koneksi"'
      )
      await page.setOfflineMode(false)

      // Tidak ada riwayat di perangkat.
      // Profil peramban dipakai bersama bagian uji lain: hanya kunci aplikasi (jdih:) yang dinilai.
      const keys = Object.keys(await storage(page)).filter(k =>
        k.startsWith('jdih:')
      )
      check(
        keys.every(k =>
          ['jdih:tampilan', 'jdih:aksesibilitas', 'jdih:notifikasi'].includes(k)
        ),
        'asisten: percakapan tidak disimpan di perangkat',
        keys.join()
      )
      // Hapus percakapan.
      await page.click('[aria-label="Hapus percakapan"]')
      await sleep(200)
      check(
        (await page.$$eval('.chips-q .chip', c => c.length)) === 3 &&
          (await page.$$eval('.msg.me', m => m.length)) === 0,
        'asisten: Hapus percakapan mengembalikan sapaan awal'
      )
      check(
        (await active(page)).includes('chat-title'),
        'asisten: fokus ke judul setelah hapus'
      )
      await sehat(page, 'asisten/desktop')
      await page.close()
    })

    await section('asisten: jawaban tak tepercaya', async () => {
      const page = await openPage(DESKTOP)
      await pasangPencegat(page, {
        asisten: {
          answer:
            '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script> jawaban',
          sources: [
            {
              judul: '<b>x</b>',
              jenis_peraturan: 'Perda',
              nomor_peraturan: '1',
              tahun_terbit: '2020',
              status: 'berlaku',
              url: 'javascript:window.__xss=1'
            },
            {
              judul: 'y',
              jenis_peraturan: 'Perda',
              nomor_peraturan: '2',
              tahun_terbit: '2020',
              url: 'https://evil.test/dokumen/5'
            },
            {
              judul: 'z',
              jenis_peraturan: 'Perda',
              nomor_peraturan: '3',
              tahun_terbit: '2020',
              url: '//evil.test/dokumen/5'
            }
          ]
        }
      })
      await go(page, '/')
      await page.click('.fab-chat')
      await page.type('#chat-q', 'apa saja')
      await page.keyboard.press('Enter')
      await page.waitForFunction(
        () =>
          /jawaban/.test(
            document.querySelector('.chat-log')?.textContent ?? ''
          ),
        { timeout: 6000 }
      )
      const hasil = await page.$eval('.chat-log', el => ({
        img: el.querySelectorAll('img,script,iframe,object,embed,svg:not(.i)')
          .length,
        on: [...el.querySelectorAll('*')].some(n =>
          [...n.attributes].some(a => /^on/i.test(a.name))
        ),
        links: [...el.querySelectorAll('a')].map(a => a.getAttribute('href')),
        xss: window.__xss,
        teks:
          [...el.querySelectorAll('.msg.bot .bub p')]
            .map(p => p.textContent)
            .find(t => /jawaban/.test(t)) ?? ''
      }))
      check(
        hasil.img === 0 && !hasil.on && !hasil.xss,
        'asisten: jawaban berupa teks biasa, HTML tidak dijalankan',
        JSON.stringify(hasil)
      )
      check(
        hasil.teks.includes('<img'),
        'asisten: markup dalam jawaban ditampilkan sebagai teks',
        hasil.teks
      )
      check(
        hasil.links.every(h => !h || h.startsWith('/')),
        'asisten: tautan sumber asing (javascript:, host lain) tidak menjadi tautan',
        JSON.stringify(hasil.links)
      )
      await page.close()
    })
  }

  if (WA !== '') {
    await section('whatsapp: pesan awal di halaman dokumen', async () => {
      const page = await openPage(DESKTOP)
      await go(page, `/dokumen/${DOC_ID}`)
      await page.waitForSelector('h1.dtitle', { timeout: 8000 })
      await sleep(300)
      const href = await page.$eval('.fab-wa', a => a.getAttribute('href'))
      const pesan = decodeURIComponent(href.split('?text=')[1] ?? '')
      check(
        /Perda|Peraturan Daerah/.test(pesan) &&
          pesan.includes(`/dokumen/${DOC_ID}`),
        'whatsapp: pesan awal memuat judul dan tautan dokumen',
        pesan
      )
      await go(page, '/')
      const href2 = await page.$eval('.fab-wa', a => a.getAttribute('href'))
      check(
        decodeURIComponent(href2.split('?text=')[1]).startsWith(
          'Halo, saya ingin bertanya tentang JDIH'
        ),
        'whatsapp: halaman lain memakai pesan bawaan'
      )
      await page.close()
    })
  }

  if (N_BUTIR > 0) {
    await section('kanan bawah: footer dan konten', async () => {
      for (const [nama, vp] of [
        ['desktop', DESKTOP],
        ['tablet', TABLET],
        ['desktop-1024', { width: 1024, height: 768 }],
        ['desktop-1320', { width: 1320, height: 800 }],
        ['desktop-1440', { width: 1440, height: 900 }]
      ]) {
        for (const path of ['/', '/dokumen', '/kebijakan-privasi']) {
          const page = await openPage(vp)
          await go(page, path)
          await page.evaluate(() =>
            window.scrollTo(0, document.documentElement.scrollHeight)
          )
          await sleep(500)
          const tabrak = await page.evaluate(() => {
            const fab = [
              ...document.querySelectorAll(
                '.fabs button:not([hidden]), .fabs a, .a11y-trigger'
              )
            ]
              .map(e => e.getBoundingClientRect())
              .filter(r => r.width > 0)
            const kena = []
            for (const el of document.querySelectorAll(
              '.footer a, .footer p, .footer h2, .footer img, .footer button'
            )) {
              const r = el.getBoundingClientRect()
              if (r.width === 0) continue
              for (const f of fab) {
                if (
                  r.left < f.right + 6 &&
                  r.right > f.left - 6 &&
                  r.top < f.bottom + 6 &&
                  r.bottom > f.top - 6
                ) {
                  kena.push(el.textContent.trim().slice(0, 30))
                }
              }
            }
            return kena
          })
          check(
            tabrak.length === 0,
            `kanan bawah/${nama}${path}: digulir mentok, tombol tidak menimpa teks, tautan, atau gambar footer`,
            tabrak.join('|')
          )
          await page.close()
        }
      }
    })
  }

  // ---------- Survei layanan (bingkai Survei Digital SPBE) ----------
  if (SURVEI) {
    const URUTAN = [
      'survei',
      ...(ASISTEN ? ['chat'] : []),
      ...(WA !== '' ? ['wa'] : [])
    ]
    const bukaSurvei = async page => {
      await page.click('.fab-survei')
      await page.waitForSelector('#survei-panel:not([hidden])', {
        timeout: 4000
      })
    }
    const bingkaiSurvei = page =>
      page
        .frames()
        .find(f => f.url().startsWith('https://surveidigital.spbe.go.id/'))

    await section('survei: tombol dan panel di desktop', async () => {
      const page = await openPage(DESKTOP)
      await pasangPencegat(page)
      await go(page, '/')

      // Urutan dan ukuran: Survei paling atas, lalu Asisten, lalu WhatsApp.
      const tombol = await page.$$eval(
        '.fabs .fab-survei, .fabs .fab-chat, .fabs .fab-wa',
        els =>
          els.map(x => {
            const r = x.getBoundingClientRect()
            return {
              nama: /fab-(survei|chat|wa)/.exec(x.className)[1],
              w: r.width,
              h: r.height,
              kanan: innerWidth - r.right,
              y: r.y,
              b: r.bottom
            }
          })
      )
      tombol.sort((a, b) => a.y - b.y)
      check(
        tombol.map(t => t.nama).join() === URUTAN.join(),
        'survei/desktop: urutan tombol dari atas: Survei, Asisten, WhatsApp (yang aktif)',
        JSON.stringify(tombol)
      )
      check(
        tombol.every(t => t.w === 52 && t.h === 52 && t.kanan === 16),
        'survei/desktop: tombol bulat 52 px, 16 px dari tepi kanan',
        JSON.stringify(tombol)
      )
      check(
        tombol.every((t, i) => i === 0 || t.y - tombol[i - 1].b === 12),
        'survei/desktop: celah antartombol 12 px'
      )
      const nama = await page.$eval('.fab-survei', b => ({
        label: b.textContent.replace(/\s+/g, ' ').trim(),
        exp: b.getAttribute('aria-expanded'),
        ctl: b.getAttribute('aria-controls')
      }))
      check(
        /survei/i.test(nama.label) &&
          nama.exp === 'false' &&
          nama.ctl === 'survei-panel',
        'survei/desktop: nama aksesibel memuat "survei", aria-expanded=false, aria-controls=survei-panel',
        JSON.stringify(nama)
      )
      check(
        (await page.$('iframe')) === null && page.log.survei.length === 0,
        'survei/desktop: tanpa bingkai dan tanpa permintaan ke SPBE sebelum panel dibuka'
      )

      await bukaSurvei(page)
      await page.waitForSelector('#survei-panel iframe', { timeout: 4000 })
      check(
        (await active(page)).includes('sv-title'),
        'survei/desktop: fokus pindah ke judul panel',
        String(await active(page))
      )
      check(
        (await page.$eval('.fab-survei', b =>
          b.getAttribute('aria-expanded')
        )) === 'true',
        'survei/desktop: aria-expanded=true saat panel terbuka'
      )
      const kerangka = await page.$eval('#survei-panel iframe', f => ({
        src: f.getAttribute('src'),
        ref: f.getAttribute('referrerpolicy'),
        sandbox: f.getAttribute('sandbox'),
        allow: f.getAttribute('allow'),
        title: f.getAttribute('title')
      }))
      check(
        /^https:\/\/surveidigital\.spbe\.go\.id\/embed\/survey\/[\w=-]+\/embed\/view\/\?jenis_layanan=[^ ]+$/.test(
          kerangka.src
        ) && !/ /.test(kerangka.src),
        'survei/desktop: src bingkai berasal dari alamat resmi SPBE dan spasi dienkode',
        kerangka.src
      )
      check(
        kerangka.ref === 'origin' &&
          kerangka.sandbox === 'allow-scripts allow-same-origin allow-forms' &&
          kerangka.allow === '' &&
          /Survei/.test(kerangka.title ?? ''),
        'survei/desktop: bingkai memakai referrerpolicy=origin, sandbox tanpa navigasi/popup/modal, allow kosong, dan title',
        JSON.stringify(kerangka)
      )
      await page.waitForFunction(
        () => !document.querySelector('#survei-panel .sv-load'),
        { timeout: 5000 }
      )
      check(
        page.log.survei.length === 1 &&
          page.log.survei[0].referer === `${new URL(BASE).origin}/`,
        'survei/desktop: satu permintaan ke SPBE, Referer hanya asal situs (bukan jalur) walau kebijakan dokumen no-referrer',
        JSON.stringify(page.log.survei)
      )
      const fr = bingkaiSurvei(page)
      check(
        fr !== undefined && (await fr.$('#ok')) !== null,
        'survei/desktop: isi bingkai termuat dari SPBE (halaman palsu)'
      )
      check(
        !(await page.$eval('#survei-panel iframe', f =>
          f.classList.contains('is-wait')
        )),
        'survei/desktop: bingkai tampil setelah selesai dimuat'
      )

      // Fokus yang masuk ke bingkai (lintas origin) tidak menutup panel.
      await fr?.click('#tombol')
      await sleep(300)
      check(
        (await vis(page, '#survei-panel')) &&
          (await page.$eval('.fab-survei', b =>
            b.getAttribute('aria-expanded')
          )) === 'true',
        'survei/desktop: klik di dalam bingkai tidak menutup panel'
      )
      await axe(page, 'survei/desktop terbuka')

      // Esc (fokus di panel) menutup, bingkai dilepas, fokus kembali ke tombol Survei.
      await page.focus('#sv-title')
      await page.keyboard.press('Escape')
      await sleep(250)
      check(
        !(await vis(page, '#survei-panel')) &&
          (await page.$('iframe')) === null,
        'survei/desktop: Esc menutup panel dan melepas bingkai'
      )
      check(
        (await active(page)).includes('fab-survei'),
        'survei/desktop: fokus kembali ke tombol Survei',
        String(await active(page))
      )

      // Dibuka lagi: bingkai dibuat ulang (permintaan baru), lalu ditutup dengan tombol Tutup.
      await bukaSurvei(page)
      await page.waitForSelector('#survei-panel iframe', { timeout: 4000 })
      await page.waitForFunction(() => !document.querySelector('.sv-load'), {
        timeout: 5000
      })
      check(
        page.log.survei.length === 2,
        'survei/desktop: membuka lagi membuat bingkai baru',
        `n=${page.log.survei.length}`
      )
      await page.click('#survei-panel .icon-btn')
      await sleep(250)
      check(
        !(await vis(page, '#survei-panel')) &&
          (await active(page)).includes('fab-survei'),
        'survei/desktop: tombol Tutup menutup panel dan mengembalikan fokus'
      )

      // Tautan Kebijakan Privasi di panel menuju bagian Pihak ketiga.
      await bukaSurvei(page)
      await page.click('#survei-panel .sv-foot a')
      await page.waitForFunction(
        () =>
          location.pathname === '/kebijakan-privasi' && location.hash === '#s4',
        { timeout: 5000 }
      )
      pass('survei/desktop: tautan Kebijakan Privasi di panel menuju #s4')

      await sehat(page, 'survei/desktop')
      await page.close()
    })

    if (ASISTEN) {
      await section('survei: tidak bersamaan dengan Asisten', async () => {
        const page = await openPage(DESKTOP)
        await pasangPencegat(page)
        await go(page, '/')
        await bukaSurvei(page)
        await page.waitForSelector('#survei-panel iframe', { timeout: 4000 })
        await page.click('.fab-chat')
        await sleep(300)
        check(
          !(await vis(page, '#survei-panel')) &&
            (await vis(page, '#chat-panel')) &&
            (await page.$('iframe')) === null,
          'survei+asisten: membuka Asisten menutup Survei dan melepas bingkainya'
        )
        await page.click('.fab-survei')
        await sleep(300)
        check(
          (await vis(page, '#survei-panel')) &&
            !(await vis(page, '#chat-panel')),
          'survei+asisten: membuka Survei menutup Asisten'
        )
        await sehat(page, 'survei+asisten')
        await page.close()
      })
    }

    await section('survei: ponsel dan tablet', async () => {
      for (const [nama, vp] of [
        ['ponsel', PHONE],
        ['tablet', TABLET]
      ]) {
        const page = await openPage(vp)
        await pasangPencegat(page)
        await go(page, '/')
        if (N_BUTIR >= 2) {
          check(
            (await vis(page, '.fab-trigger')) &&
              !(await vis(page, '.fab-menu')),
            `survei/${nama}: satu pemicu, menu tertutup`
          )
          await page.click('.fab-trigger')
          await sleep(250)
          const baris = await page.$$eval('.fab-menu .fab-opt', o =>
            o.map(x => ({
              nama: /fab-(survei|chat|wa)/.exec(x.className)[1],
              h: x.getBoundingClientRect().height
            }))
          )
          check(
            baris.map(b => b.nama).join() === URUTAN.join() &&
              baris.every(b => b.h >= 56),
            `survei/${nama}: menu berbaris Survei, Asisten, WhatsApp (yang aktif), tinggi >= 56 px`,
            JSON.stringify(baris)
          )
          await axe(page, `survei/${nama}: menu terbuka`)
          await page.click('.fab-menu .fab-survei')
        } else {
          check(
            (await page.$('.fab-trigger')) === null &&
              (await vis(page, '.fab-solo.fab-survei')),
            `survei/${nama}: satu tombol bulat langsung, tanpa pemicu`
          )
          await page.click('.fab-solo.fab-survei')
        }
        await page.waitForSelector('#survei-panel:not([hidden])', {
          timeout: 4000
        })
        await page.waitForSelector('#survei-panel iframe', { timeout: 4000 })
        await sleep(300)
        check(
          !(await vis(page, '.fab-menu')) && !(await vis(page, '.fab-trigger')),
          `survei/${nama}: menu menutup dan pemicu/tombol digantikan panel`
        )
        const p = await rect(page, '#survei-panel')
        if (vp === PHONE) {
          check(
            p.x === 0 && p.w === 360 && p.y === 0 && p.b === 800,
            'survei/ponsel: panel memenuhi layar',
            JSON.stringify(p)
          )
        } else {
          check(
            p.w === 400 && 768 - p.r === 16 && 1024 - p.b === 16,
            'survei/tablet: panel 400 px di sudut kanan bawah',
            JSON.stringify(p)
          )
        }
        check(
          (await active(page)).includes('sv-title'),
          `survei/${nama}: fokus di judul panel`
        )
        await axe(page, `survei/${nama}: panel terbuka`)
        await page.keyboard.press('Escape')
        await sleep(250)
        check(
          !(await vis(page, '#survei-panel')) &&
            (await page.$('iframe')) === null,
          `survei/${nama}: Esc menutup panel dan melepas bingkai`
        )
        check(
          (await active(page)).includes(
            N_BUTIR >= 2 ? 'fab-trigger' : 'fab-survei'
          ),
          `survei/${nama}: fokus kembali ke ${N_BUTIR >= 2 ? 'pemicu' : 'tombol Survei'}`,
          String(await active(page))
        )
        await sehat(page, `survei/${nama}`)
        await page.close()
      }
    })

    await section('survei: ruang footer dan posisi panel', async () => {
      const page = await openPage(DESKTOP)
      await pasangPencegat(page)
      await go(page, '/')
      // Dari 1320 px isi footer cukup jauh dari tepi (>= 83 px dengan bilah gulir 17 px) dari zona
      // tombol (68 px + cincin fokus 6 px): tanpa ruang cadangan (32 px). Di bawah 1320 px ruang
      // cadangan tetap per jumlah tombol (DESKTOP 1280 px termasuk).
      const harap = { 1: 96, 2: 144, 3: 208 }[N_BUTIR]
      const ruang = await page.$eval('.footer', f =>
        parseInt(getComputedStyle(f).paddingBottom, 10)
      )
      check(
        ruang === harap,
        `survei/desktop: ruang bawah footer ${harap} px untuk ${N_BUTIR} tombol`,
        `${ruang}px`
      )
      await bukaSurvei(page)
      await sleep(300)
      const atas = Math.min(
        ...(await page.$$eval('.fabs .fab-survei', e =>
          e.map(x => x.getBoundingClientRect().y)
        ))
      )
      const p = await rect(page, '#survei-panel')
      check(
        p.b <= atas - 8 && p.y >= 0,
        'survei/desktop: panel di atas tumpukan tombol dan muat di layar',
        `${JSON.stringify(p)} atas=${atas}`
      )
      await page.close()
      for (const [lebar, cadangan] of [
        [1024, harap],
        [1280, harap],
        [1319, harap],
        [1320, 32],
        [1366, 32],
        [1440, 32],
        [1920, 32]
      ]) {
        const lebarPage = await openPage({
          width: lebar,
          height: 800,
          deviceScaleFactor: 1
        })
        await pasangPencegat(lebarPage)
        await go(lebarPage, '/')
        const pad = await lebarPage.$eval('.footer', f =>
          parseInt(getComputedStyle(f).paddingBottom, 10)
        )
        check(
          pad === cadangan,
          `survei/${lebar}: ruang bawah footer ${cadangan} px untuk ${N_BUTIR} tombol`,
          `${pad}px`
        )
        const kena = await tumpangFooter(lebarPage)
        check(
          kena.length === 0,
          `survei/${lebar}: tak ada teks footer tertutup tombol saat digulir mentok`,
          kena.join(' | ')
        )
        await lebarPage.close()
      }
      const kecil = await openPage({ width: 1024, height: 600 })
      await pasangPencegat(kecil)
      await go(kecil, '/')
      await bukaSurvei(kecil)
      await sleep(300)
      const pk = await rect(kecil, '#survei-panel')
      check(
        pk.y >= 0,
        'survei/1024x600: panel tidak keluar dari layar di jendela pendek',
        JSON.stringify(pk)
      )
      await kecil.close()
    })

    await section('survei: bingkai macet lalu coba lagi', async () => {
      const page = await openPage(DESKTOP)
      await pasangPencegat(page, { survei: 'macet' })
      await go(page, '/')
      await bukaSurvei(page)
      await page.waitForSelector('#survei-panel iframe', { timeout: 4000 })
      check(
        await vis(page, '#survei-panel .sv-load'),
        'survei/macet: keadaan memuat tampil selama bingkai belum selesai'
      )
      check(
        await page.$eval('#survei-panel iframe', f =>
          f.classList.contains('is-wait')
        ),
        'survei/macet: bingkai tersembunyi sampai selesai dimuat'
      )
      await page.waitForSelector('#survei-panel .sv-err', { timeout: 20000 })
      check(
        /Survei tidak dapat dimuat/.test(
          (await text(page, '#survei-panel .sv-err')) ?? ''
        ) && (await page.$('iframe')) === null,
        'survei/macet: setelah 15 detik tampil "Survei tidak dapat dimuat" dan bingkai dilepas'
      )
      page.opsi.survei = 'ok'
      await page.click('#survei-panel .sv-err button')
      await page.waitForSelector('#survei-panel iframe', { timeout: 4000 })
      await page.waitForFunction(() => !document.querySelector('.sv-load'), {
        timeout: 5000
      })
      check(
        (await page.$('#survei-panel .sv-err')) === null &&
          bingkaiSurvei(page) !== undefined,
        'survei/macet: "Coba lagi" membuat bingkai baru yang termuat'
      )
      await page.close()
    })

    await section('survei: tidak ada di aplikasi Android', async () => {
      const page = await openPage(PHONE)
      await page.evaluateOnNewDocument(() => {
        window.Capacitor = {
          isNativePlatform: () => true,
          getPlatform: () => 'android'
        }
      })
      await pasangPencegat(page)
      await go(page, '/')
      check(
        (await page.$('.fab-survei')) === null &&
          (await page.$('#survei-panel')) === null &&
          (await page.$('iframe')) === null,
        'survei/android: tombol, panel, dan bingkai tidak dirender'
      )
      check(
        page.log.survei.length === 0,
        'survei/android: tidak ada permintaan ke SPBE',
        JSON.stringify(page.log.survei)
      )
      await page.close()
    })
  }

  // ---------- Pratinjau PDF ----------
  await section('pratinjau: desktop (otomatis, inline)', async () => {
    const page = await openPage(DESKTOP)
    await pasangPencegat(page)
    await go(page, `/dokumen/${DOC_ID}`)
    await page.waitForSelector('.pv-inline canvas', { timeout: 15000 })
    await sleep(800)
    check(
      page.log.lampiran === 1,
      'pratinjau/desktop: berkas diunduh sekali saat seksi terlihat',
      `n=${page.log.lampiran}`
    )
    check(
      (await page.$('.pv-card')) === null || !(await vis(page, '.pv-card')),
      'pratinjau/desktop: tanpa kartu'
    )
    const piksel = await page.$eval('.pv-inline canvas', c => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let gelap = 0
      for (let i = 0; i < d.length; i += 4) if (d[i] < 100) gelap++
      return { w: c.width, h: c.height, gelap }
    })
    check(
      piksel.w > 100 && piksel.gelap > 200,
      'pratinjau/desktop: halaman PDF tergambar di kanvas (ada teks gelap)',
      JSON.stringify(piksel)
    )
    check(
      /Halaman\s*1\s*dari\s*1/.test(
        String(await text(page, '.pv-pg .pv-long'))
      ),
      'pratinjau/desktop: penunjuk "Halaman 1 dari 1"',
      String(await text(page, '.pv-pg .pv-long'))
    )
    const label = await page.$eval(
      '.pv-inline .pv-page',
      p => `${p.getAttribute('role')}:${p.getAttribute('aria-label')}`
    )
    check(
      label === 'img:Halaman 1 dari 1',
      'pratinjau/desktop: halaman berperan img berlabel "Halaman 1 dari 1"',
      label
    )
    check(
      (await page.$eval('.pv-stage', s => s.getAttribute('tabindex'))) === '0',
      'pratinjau/desktop: area halaman dapat difokus papan ketik (gulir)'
    )
    const z0 = await text(page, '.pv-zoom .num')
    await page.click('[aria-label="Perbesar"]')
    await sleep(500)
    const z1 = await text(page, '.pv-zoom .num')
    check(
      parseInt(z1) > parseInt(z0),
      'pratinjau/desktop: Perbesar menaikkan persen',
      `${z0} -> ${z1}`
    )
    await page.click('[aria-label="Lebar halaman"]')
    await sleep(500)
    check(
      (await text(page, '.pv-zoom .num')) === z0,
      'pratinjau/desktop: Lebar halaman kembali ke lebar kolom',
      String(await text(page, '.pv-zoom .num'))
    )
    // Ganti berkas.
    await page.evaluate(() =>
      [...document.querySelectorAll('.pv-files button')]
        .find(b => b.textContent.trim() === 'Abstrak')
        .click()
    )
    await sleep(1500)
    check(
      page.log.lampiran === 2,
      'pratinjau/desktop: berkas lain diunduh saat dipilih',
      `n=${page.log.lampiran}`
    )
    check(
      (await page.$eval('.pv-files button[aria-pressed=true]', b =>
        b.textContent.trim()
      )) === 'Abstrak',
      'pratinjau/desktop: chip berkas ditandai aria-pressed'
    )
    // Layar penuh.
    await page.click('[aria-label="Layar penuh"]')
    await sleep(900)
    const modal = await page.evaluate(() => {
      const m = document.querySelector('.pv-modal')
      return (
        m && {
          modal: m.getAttribute('aria-modal'),
          inert: document.getElementById('q-app').hasAttribute('inert'),
          lock: document.documentElement.classList.contains('pv-lock'),
          kanvas: m.querySelectorAll('canvas').length,
          fokus: document.activeElement?.id
        }
      )
    })
    check(
      modal &&
        modal.modal === 'true' &&
        modal.inert &&
        modal.lock &&
        modal.kanvas >= 1,
      'pratinjau/desktop: layar penuh berupa dialog modal, latar inert, halaman tergambar',
      JSON.stringify(modal)
    )
    check(
      modal?.fokus === 'pv-mt',
      'pratinjau/desktop: fokus awal ke judul dialog',
      String(modal?.fokus)
    )
    check(
      !(await vis(page, '.fabs')) && !(await vis(page, '.a11y')),
      'pratinjau/desktop: widget kiri dan kanan tersembunyi saat layar penuh'
    )
    await axe(page, 'pratinjau/desktop layar penuh')
    await page.keyboard.press('Escape')
    await sleep(500)
    check(
      (await page.$('.pv-modal')) === null &&
        !(await page.evaluate(() =>
          document.getElementById('q-app').hasAttribute('inert')
        )),
      'pratinjau/desktop: Esc menutup dialog dan melepas inert'
    )
    check(
      (await active(page)).includes('icon-btn'),
      'pratinjau/desktop: fokus kembali ke tombol Layar penuh',
      String(await active(page))
    )
    check(
      !page.url().includes('pratinjau'),
      'pratinjau/desktop: Esc melepas entri riwayat penampil',
      page.url()
    )
    // Tombol Kembali menutup penampil (entri riwayat), bukan meninggalkan halaman.
    const urlDetail = page.url()
    await page.click('[aria-label="Layar penuh"]')
    await page.waitForSelector('.pv-modal', { timeout: 5000 })
    await sleep(500)
    check(
      page.url().includes('pratinjau='),
      'pratinjau/desktop: layar penuh memakai satu entri riwayat',
      page.url()
    )
    await page.goBack()
    await sleep(600)
    check(
      (await page.$('.pv-modal')) === null &&
        page.url() === urlDetail &&
        !(await page.evaluate(() =>
          document.getElementById('q-app').hasAttribute('inert')
        )) &&
        !(await page.evaluate(() =>
          document.documentElement.classList.contains('pv-lock')
        )),
      'pratinjau/desktop: Kembali menutup penampil dan tetap di halaman detail',
      page.url()
    )
    // Alamat yang dibuka langsung dengan ?pratinjau dibersihkan; penampil tidak terbuka sendiri.
    await page.goto(`${urlDetail}?pratinjau=1`, {
      waitUntil: 'domcontentloaded'
    })
    await sleep(1200)
    check(
      (await page.$('.pv-modal')) === null && !page.url().includes('pratinjau'),
      'pratinjau/desktop: ?pratinjau pada alamat awal dibersihkan, penampil tidak terbuka',
      page.url()
    )
    await axe(page, 'pratinjau/desktop')
    await sehat(page, 'pratinjau/desktop')
    check(
      page.log.console.filter(m => !/Failed to load resource|favicon/i.test(m))
        .length === 0,
      'pratinjau/desktop: tanpa galat konsol',
      page.log.console.join(' | ')
    )
    await page.close()
  })

  await section('pratinjau: ponsel (kartu, diunduh saat diketuk)', async () => {
    const page = await openPage(PHONE)
    await pasangPencegat(page)
    await go(page, `/dokumen/${DOC_ID}`)
    await sleep(800)
    check(await vis(page, '.pv-card'), 'pratinjau/ponsel: kartu tampil')
    check(
      !(await vis(page, '.pv-inline')),
      'pratinjau/ponsel: tanpa pratinjau inline'
    )
    check(
      page.log.lampiran === 0,
      'pratinjau/ponsel: berkas belum diunduh sebelum diketuk',
      `n=${page.log.lampiran}`
    )
    const btn = await rect(page, '.pv-card .btn')
    check(
      btn.h >= 48,
      'pratinjau/ponsel: tombol Buka pratinjau >= 48 px',
      JSON.stringify(btn)
    )
    await axe(page, 'pratinjau/ponsel kartu')
    await page.click('.pv-card .btn')
    await page.waitForSelector('.pv-modal canvas', { timeout: 15000 })
    await sleep(800)
    check(
      page.log.lampiran === 1,
      'pratinjau/ponsel: berkas diunduh setelah diketuk',
      `n=${page.log.lampiran}`
    )
    check(
      (await vis(page, '.pv-modal')) && (await active(page)).includes('pv-mt'),
      'pratinjau/ponsel: penampil layar penuh, fokus ke judul',
      String(await active(page))
    )
    const tombol = await page.$$eval('.pv-modal .icon-btn, .pv-modal .btn', b =>
      b
        .filter(x => x.getBoundingClientRect().width > 0)
        .map(x =>
          Math.min(
            x.getBoundingClientRect().width,
            x.getBoundingClientRect().height
          )
        )
    )
    check(
      tombol.every(h => h >= 48),
      'pratinjau/ponsel: semua kontrol penampil >= 48 px',
      tombol.join()
    )
    await axe(page, 'pratinjau/ponsel penampil')
    await page.keyboard.press('Escape')
    await sleep(500)
    check(
      (await page.$('.pv-modal')) === null,
      'pratinjau/ponsel: Esc menutup penampil'
    )
    check(
      (await active(page)).includes('btn'),
      'pratinjau/ponsel: fokus kembali ke tombol Buka pratinjau',
      String(await active(page))
    )
    check(
      /halaman/.test(String(await text(page, '.pv-cardtxt'))),
      'pratinjau/ponsel: kartu menampilkan jumlah halaman setelah dimuat',
      String(await text(page, '.pv-cardtxt'))
    )
    await page.click('.pv-card .btn')
    await sleep(600)
    check(
      page.log.lampiran === 1,
      'pratinjau/ponsel: membuka lagi memakai berkas yang sudah dimuat',
      `n=${page.log.lampiran}`
    )
    // Kembali (tombol Back Android) menutup penampil; halaman detail dan gulirnya tetap.
    await sleep(500)
    const geser = await page.evaluate(() => {
      window.scrollTo(0, 180)
      return window.scrollY
    })
    const urlPonsel = page.url().replace(/[?&]pratinjau=1/, '')
    check(
      page.url().includes('pratinjau='),
      'pratinjau/ponsel: penampil terbuka memakai satu entri riwayat',
      page.url()
    )
    await page.goBack()
    await sleep(600)
    check(
      (await page.$('.pv-modal')) === null &&
        page.url() === urlPonsel &&
        !(await page.evaluate(() =>
          document.getElementById('q-app').hasAttribute('inert')
        )),
      'pratinjau/ponsel: Kembali menutup penampil dan tetap di halaman detail',
      page.url()
    )
    check(
      geser > 0 && (await page.evaluate(() => window.scrollY)) === geser,
      'pratinjau/ponsel: gulir halaman detail tidak berubah setelah penampil ditutup',
      `${geser} -> ${await page.evaluate(() => window.scrollY)}`
    )
    await page.click('.pv-card .btn')
    await page.waitForSelector('.pv-modal', { timeout: 5000 })
    await sleep(500)
    await page.click('.pv-modal [aria-label="Tutup pratinjau"]')
    await sleep(600)
    check(
      (await page.$('.pv-modal')) === null && page.url() === urlPonsel,
      'pratinjau/ponsel: tombol Tutup melepas entri riwayat',
      page.url()
    )
    await sehat(page, 'pratinjau/ponsel')
    await page.close()
  })

  await section(
    'pratinjau: keadaan terlalu besar, situs lain, dan galat',
    async () => {
      // Terlalu besar menurut metadata: tidak ada permintaan berkas sama sekali.
      const besar = await openPage(DESKTOP)
      await pasangPencegat(besar, {
        detail: json => {
          json.data.lampiran[0].ukuran = 30_000_000
          return json
        }
      })
      await go(besar, `/dokumen/${DOC_ID}`)
      await sleep(1200)
      check(
        /terlalu besar untuk pratinjau/.test(
          String(await text(besar, '.pv-msg'))
        ),
        'pratinjau/besar: pesan "terlalu besar" bila ukuran > 25 MB',
        String(await text(besar, '.pv-msg'))
      )
      check(
        besar.log.lampiran === 0,
        'pratinjau/besar: berkas tidak diunduh',
        `n=${besar.log.lampiran}`
      )
      check(
        await page_has(besar, '.pv-msg a.btn[href*="/lampiran/"]'),
        'pratinjau/besar: tersedia tombol Unduh PDF'
      )
      await axe(besar, 'pratinjau/besar')
      await besar.close()

      const luar = await openPage(DESKTOP)
      await pasangPencegat(luar, { lampiran: 'alih' })
      await go(luar, `/dokumen/${DOC_ID}`)
      await sleep(1500)
      check(
        /disimpan di situs lain/.test(String(await text(luar, '.pv-msg'))),
        'pratinjau/luar: pengalihan ke host lain menjadi "berkas di situs lain"',
        String(await text(luar, '.pv-msg'))
      )
      const tl = await luar.$eval('.pv-msg a.btn', a => ({
        t: a.target,
        rel: a.rel
      }))
      check(
        tl.t === '_blank' && /noopener/.test(tl.rel),
        'pratinjau/luar: tautan situs asal dibuka di tab baru dengan rel aman',
        JSON.stringify(tl)
      )
      await luar.close()

      const galat = await openPage(DESKTOP)
      await pasangPencegat(galat, { lampiran: 'galat' })
      await go(galat, `/dokumen/${DOC_ID}`)
      await sleep(1500)
      check(
        /Pratinjau tidak dapat dimuat/.test(
          String(await text(galat, '.pv-msg.bad'))
        ) &&
          (await galat.$eval('.pv-msg.bad', e => e.getAttribute('role'))) ===
            'alert',
        'pratinjau/galat: pesan gagal dimuat (role=alert)'
      )
      await axe(galat, 'pratinjau/galat')
      galat.opsi.lampiran = 'ok'
      await galat.click('.pv-msg.bad .btn-tonal')
      await galat.waitForSelector('.pv-inline canvas', { timeout: 15000 })
      check(
        true,
        'pratinjau/galat: Coba lagi memuat pratinjau setelah jaringan pulih'
      )
      await galat.close()
    }
  )

  // ---------- SKM (Survei Kepuasan Masyarakat) ----------
  // Data dari API palsu (dev/mock-api): 2026 satu laporan; 2025 dua laporan (Semester II dengan
  // infografis, Semester I tanpa); 2024 satu laporan tanpa angka, periode, dan infografis.
  await section('skm/desktop: menu atas, tahun, periode, isi', async () => {
    const page = await openPage(DESKTOP)
    await pasangPencegat(page)
    await go(page, '/')
    const menu = await page.$$eval('.mainnav a', as =>
      as.map(a => a.textContent.replace(/\s+/g, ' ').trim())
    )
    check(
      menu.length === 7 && menu[5] === 'Statistik' && menu[6].startsWith('SKM'),
      'skm/menu: menu atas berisi 7 item, SKM paling kanan setelah Statistik',
      menu.join(' | ')
    )
    await page.click('.mainnav a[href="/skm"]')
    await page.waitForSelector('.skm', { timeout: 10000 })
    check(
      new URL(page.url()).pathname === '/skm',
      'skm/menu: item SKM membuka /skm',
      page.url()
    )
    check(
      (await page.$eval('.mainnav a[href="/skm"]', a =>
        a.getAttribute('aria-current')
      )) === 'page',
      'skm/menu: item SKM bertanda aria-current="page"'
    )
    check(
      (await page.$$eval('h1', e => e.length)) === 1,
      'skm: tepat satu <h1>'
    )

    // Pemilih tahun: tautan (bukan tab ARIA), terbaru paling kiri, yang aktif bertanda.
    const tahun = await page.$$eval('nav[aria-labelledby="l-tahun"] a', as =>
      as.map(a => ({
        t: a.textContent.trim(),
        cur: a.getAttribute('aria-current')
      }))
    )
    check(
      tahun.map(x => x.t).join(',') === '2026,2025,2024' &&
        tahun[0].cur === 'page' &&
        tahun.slice(1).every(x => !x.cur),
      'skm: pemilih tahun 2026, 2025, 2024; tahun terbaru aktif (aria-current)',
      JSON.stringify(tahun)
    )
    check(
      (await page.$('[role="tablist"], [role="tab"]')) === null,
      'skm: pemilih tahun bukan tab ARIA (tautan biasa)'
    )
    check(
      (await text(page, '#h-skm')) ===
        'Indeks Kepuasan Masyarakat Semester I Tahun 2026',
      'skm: tanpa tahun di alamat menampilkan laporan tahun terbaru',
      String(await text(page, '#h-skm'))
    )
    check(
      (await page.$('nav[aria-labelledby="l-periode"]')) === null,
      'skm: satu laporan dalam setahun tanpa pemilih periode'
    )
    check(
      (await text(page, '.ikm .kpi .v.num')) === '84,52' &&
        String(await text(page, '.ikm .kpi:nth-child(2) .v')).startsWith('B'),
      'skm: ubin Nilai IKM (84,52 koma desimal Indonesia) dan Mutu B',
      String(await text(page, '.ikm'))
    )
    check(
      (await page.$eval('.skm-meta time', t => t.getAttribute('datetime'))) ===
        '2026-07-14',
      'skm: tanggal terbit dalam elemen <time>'
    )
    const unduh = await page.$eval('.skm-key a.btn-primary', a => ({
      href: a.getAttribute('href'),
      t: a.target,
      rel: a.rel
    }))
    check(
      unduh.href.endsWith('/dokumen/9101/lampiran/9101') &&
        unduh.t === '_blank' &&
        /noopener/.test(unduh.rel),
      'skm: Unduh PDF memakai rute lampiran dokumen, tab baru, rel aman',
      JSON.stringify(unduh)
    )
    await page
      .waitForFunction(
        () => {
          const i = document.querySelector('.skm figure img')
          return i && i.complete && i.naturalWidth > 0
        },
        { timeout: 10000 }
      )
      .catch(() => {})
    const info = await page.$eval('.skm figure img', i => ({
      ok: i.complete && i.naturalWidth > 0,
      alt: i.alt,
      src: i.getAttribute('src')
    }))
    check(
      info.ok &&
        info.alt.startsWith('Infografis Indeks Kepuasan') &&
        info.src.endsWith('/skm/2026/gambar/9201'),
      'skm: infografis tampil (alt bermakna) dari rute /skm/:tahun/gambar/:id',
      JSON.stringify(info)
    )
    await page.waitForSelector('.pv-inline canvas', { timeout: 15000 })
    check(true, 'skm: pratinjau PDF laporan tampil (kanvas halaman pertama)')
    await sehat(page, 'skm/2026')
    await axe(page, 'skm/2026/desktop')

    // Dua laporan dalam setahun: pemilih periode, ?laporan=<id>.
    await page.click('nav[aria-labelledby="l-tahun"] a[href="/skm/2025"]')
    await page.waitForSelector('nav[aria-labelledby="l-periode"]', {
      timeout: 10000
    })
    check(
      new URL(page.url()).pathname === '/skm/2025',
      'skm: memilih tahun 2025 membuka /skm/2025',
      page.url()
    )
    const per = await page.$$eval('nav[aria-labelledby="l-periode"] a', as =>
      as.map(a => ({
        t: a.textContent.trim(),
        cur: a.getAttribute('aria-current')
      }))
    )
    check(
      per.map(x => x.t).join(',') === 'Semester II,Semester I' &&
        per[0].cur === 'page' &&
        !per[1].cur,
      'skm/2025: pemilih periode Semester II lalu Semester I; terbaru aktif',
      JSON.stringify(per)
    )
    await page.click('nav[aria-labelledby="l-periode"] li:nth-child(2) a')
    await page.waitForFunction(() => location.search.includes('laporan=9103'), {
      timeout: 8000
    })
    await page.waitForFunction(
      () =>
        document
          .getElementById('h-skm')
          ?.textContent.includes('Semester I Tahun 2025'),
      { timeout: 8000 }
    )
    check(
      (await text(page, '.ikm .kpi .v.num')) === '79,93' &&
        (await page.$('#h-info')) === null,
      'skm/2025: Semester I (?laporan=9103) menampilkan IKM 79,93 tanpa bagian Infografis',
      String(await text(page, '.ikm'))
    )
    check(
      (
        await page.$eval('.skm-key a.btn-primary', a => a.getAttribute('href'))
      ).endsWith('/dokumen/9103/lampiran/9103'),
      'skm/2025: tombol Unduh PDF mengikuti laporan terpilih'
    )
    await axe(page, 'skm/2025-s1/desktop')

    // Muat langsung dengan ?laporan, laporan tak dikenal, dan tahun tanpa angka.
    await go(page, '/skm/2025?laporan=9103')
    check(
      /Semester I Tahun 2025/.test(String(await text(page, '#h-skm'))),
      'skm: tautan langsung ?laporan=9103 membuka Semester I'
    )
    await go(page, '/skm/2025?laporan=tidak-ada')
    check(
      /Semester II Tahun 2025/.test(String(await text(page, '#h-skm'))),
      'skm: ?laporan tidak dikenal jatuh ke laporan terbaru tahun itu'
    )
    await go(page, '/skm/2024')
    check(
      (await page.$('.ikm')) === null &&
        (await page.$('#h-info')) === null &&
        (await page.$('nav[aria-labelledby="l-periode"]')) === null &&
        (await page.$('#h-ringkas')) !== null,
      'skm/2024: tanpa angka IKM, periode, dan infografis; ringkasan dan PDF tetap'
    )
    await axe(page, 'skm/2024/desktop')

    // Tahun tanpa laporan dan tahun tak valid.
    await go(page, '/skm/2031')
    check(
      /Belum ada SKM untuk tahun ini/.test(
        String(await text(page, 'main, #main'))
      ) &&
        /Lihat SKM terbaru \(2026\)/.test(
          String(await text(page, 'a.btn-tonal[href="/skm"]'))
        ),
      'skm/2031: "Belum ada SKM untuk tahun ini" dengan tautan ke tahun terbaru'
    )
    await axe(page, 'skm/2031/desktop')

    // Menu atas 7 item pada 1024 px (lebar desktop terkecil): tanpa luapan, logo tidak terjepit,
    // dan menu berakhir sebelum kotak cari.
    await page.setViewport({ width: 1024, height: 800, deviceScaleFactor: 1 })
    await sleep(300)
    const m1024 = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect()
      return {
        luap: document.documentElement.scrollWidth - innerWidth,
        logo: Math.round(r('.topbar .brand img').width),
        navKanan: Math.round(r('.mainnav').right),
        cariKiri: Math.round(r('.hdr-search').left)
      }
    })
    check(
      m1024.luap <= 0 && m1024.logo >= 170 && m1024.navKanan <= m1024.cariKiri,
      'skm/menu: pada 1024 px tanpa luapan, logo tidak terjepit, menu berakhir sebelum kotak cari',
      JSON.stringify(m1024)
    )
    await page.setViewport(DESKTOP)
    await go(page, '/skm/20x1')
    check(
      new URL(page.url()).pathname === '/skm/20x1' &&
        /tidak ditemukan|404/i.test(String(await text(page, 'main, #main'))),
      'skm: tahun bukan empat angka jatuh ke halaman 404 (alamat dibatasi rute)',
      String(await text(page, 'h1'))
    )
    await page.close()
  })

  await section('skm: infografis gagal dimuat dan Coba lagi', async () => {
    const page = await openPage(DESKTOP)
    await pasangPencegat(page, { gambarSkm: 'gagal' })
    await go(page, '/skm/2025')
    await page.waitForSelector('.page-figure-gagal', { timeout: 10000 })
    check(
      /Infografis belum dapat ditampilkan/.test(
        String(await text(page, '.page-figure-gagal'))
      ) &&
        (await page.$eval('.page-figure-gagal', e =>
          e.getAttribute('role')
        )) === 'status',
      'skm/gambar: pesan "Infografis belum dapat ditampilkan" (role=status)'
    )
    check(
      /^\s*Ringkasan hasil/.test(String(await text(page, '#h-ringkas'))) &&
        (await page.$('.skm-key a.btn-primary')) !== null,
      'skm/gambar: ringkasan dan Unduh PDF tetap tersedia saat gambar gagal'
    )
    await axe(page, 'skm/gambar-gagal')
    page.opsi.gambarSkm = null
    await page.click('.page-figure-gagal button')
    await page
      .waitForFunction(
        () => {
          const i = document.querySelector('.skm figure img')
          return i && i.complete && i.naturalWidth > 0
        },
        { timeout: 10000 }
      )
      .catch(() => {})
    check(
      (await page.$('.page-figure-gagal')) === null &&
        (await page.$eval('.skm figure img', i => i.naturalWidth)) > 0,
      'skm/gambar: Coba lagi memuat infografis setelah jaringan pulih'
    )
    await page.close()
  })

  await section(
    'skm/ponsel dan tablet: hub Profil, tab, tata letak',
    async () => {
      for (const [nama, vp] of [
        ['ponsel', PHONE],
        ['tablet', TABLET]
      ]) {
        const page = await openPage(vp)
        await pasangPencegat(page)
        await go(page, '/info')
        check(
          /Layanan/.test(String(await text(page, '#h-layanan'))) &&
            (await page.$('a.srow[href="/skm"]')) !== null,
          `skm/${nama}: hub Profil memuat grup "Layanan" dengan baris SKM`
        )
        check(
          (await page.$('.mainnav')) === null ||
            !(await vis(page, '.mainnav a[href="/skm"]')),
          `skm/${nama}: menu atas desktop tidak tampil (SKM lewat hub Profil)`
        )
        await page.click('a.srow[href="/skm"]')
        await page.waitForSelector('.skm', { timeout: 10000 })
        check(
          new URL(page.url()).pathname === '/skm',
          `skm/${nama}: baris SKM membuka /skm`,
          page.url()
        )
        const tab = await page.$$eval('.appnav a', as =>
          as.map(a => ({
            t: a.textContent.trim(),
            cur: a.getAttribute('aria-current')
          }))
        )
        check(
          tab.length === 5 &&
            tab
              .filter(x => x.cur === 'page')
              .map(x => x.t)
              .join() === 'Profil',
          `skm/${nama}: tab bawah tetap lima; tab Profil bertanda di halaman SKM`,
          JSON.stringify(tab)
        )
        await page
          .waitForFunction(
            () => document.querySelector('.skm figure img')?.naturalWidth > 0,
            { timeout: 10000 }
          )
          .catch(() => {})
        await sehat(page, `skm/${nama}`)
        await axe(page, `skm/${nama}`)
        // Target ketuk pemilih tahun/periode >= 44 px (WCAG 2.5.8 butuh 24; kita lebih besar).
        const kecil = await page.$$eval('.pick a, .pick button', els =>
          els
            .map(e => e.getBoundingClientRect())
            .filter(r => r.height < 44)
            .map(r => Math.round(r.height))
        )
        check(
          kecil.length === 0,
          `skm/${nama}: pemilih tahun/periode berukuran ketuk >= 44 px`,
          kecil.join(',')
        )
        await page.close()
      }
    }
  )

  // ---------- Berita gabungan (Media Center + berita JDIH) ----------
  await section('berita/desktop: gabungan, urutan, label, tautan', async () => {
    const page = await openPage(DESKTOP)
    await pasangPencegat(page, { mc: 'ok' })
    await go(page, '/berita')
    await page.waitForSelector('.posts .post', { timeout: 15000 })
    const kartu = await page.$$eval('.posts .post', els =>
      els.map(a => {
        const link = a.querySelector('h3 a')
        return {
          judul: link.textContent.replace(/\s+/g, ' ').trim(),
          sumber: a.querySelector('.src-l .badge').textContent.trim(),
          href: link.getAttribute('href'),
          t: link.getAttribute('target'),
          rel: link.getAttribute('rel'),
          tgl: a.querySelector('time')?.getAttribute('datetime') ?? ''
        }
      })
    )
    const sumberSet = new Set(kartu.map(k => k.sumber))
    check(
      sumberSet.has('Media Center') && sumberSet.has('JDIH'),
      'berita: kartu dari dua sumber, tiap kartu berlabel teks sumber',
      [...sumberSet].join(', ')
    )
    const tanggal = kartu.map(k => k.tgl.slice(0, 10))
    check(
      tanggal.every((t, i) => i === 0 || tanggal[i - 1] >= t),
      'berita: gabungan urut tanggal terbaru lebih dulu lintas sumber',
      tanggal.join(' > ')
    )
    const jdih = kartu.filter(k => k.sumber === 'JDIH')
    const mc = kartu.filter(k => k.sumber === 'Media Center')
    check(
      jdih.length > 0 &&
        jdih.every(k => /^\/berita\/\d+$/.test(k.href) && !k.t),
      'berita: kartu JDIH membuka halaman detail di aplikasi (tanpa tab baru)',
      JSON.stringify(jdih[0])
    )
    check(
      mc.length > 0 &&
        mc.every(
          k =>
            k.href.startsWith(`${MC_ASAL}/`) &&
            k.t === '_blank' &&
            /noopener/.test(k.rel)
        ),
      'berita: kartu Media Center membuka situs Media Center di tab baru, rel aman',
      JSON.stringify(mc[0])
    )
    check(
      /dua sumber, terbaru lebih dulu/.test(
        String(await text(page, '.src-count'))
      ) && (await page.$('.src-note')) === null,
      'berita: ringkasan jumlah menyebut dua sumber dan tanpa catatan gagal',
      String(await text(page, '.src-count'))
    )
    await sehat(page, 'berita/semua')
    await axe(page, 'berita/semua/desktop')

    // Pemilih sumber: tombol dengan aria-pressed, tersimpan di ?sumber=.
    const tekan = () =>
      page.$$eval('.pick button', bs =>
        bs.map(b => `${b.textContent.trim()}=${b.getAttribute('aria-pressed')}`)
      )
    check(
      (await tekan()).join('|') === 'Semua=true|Media Center=false|JDIH=false',
      'berita: pemilih sumber Semua aktif secara bawaan (aria-pressed)',
      (await tekan()).join('|')
    )
    await page.evaluate(() =>
      [...document.querySelectorAll('.pick button')]
        .find(b => b.textContent.trim() === 'JDIH')
        .click()
    )
    await page.waitForFunction(() => location.search === '?sumber=jdih', {
      timeout: 5000
    })
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('.posts .post .badge')].every(
          b => b.textContent.trim() === 'JDIH'
        ),
      { timeout: 8000 }
    )
    check(
      (await tekan()).join('|') ===
        'Semua=false|Media Center=false|JDIH=true' &&
        /berita dari JDIH/.test(String(await text(page, '.src-count'))) &&
        (await page.$('.topics')) === null,
      'berita/JDIH: hanya berita JDIH, topik Media Center disembunyikan, jumlah diumumkan',
      String(await text(page, '.src-count'))
    )
    await page.evaluate(() =>
      [...document.querySelectorAll('.pick button')]
        .find(b => b.textContent.trim() === 'Media Center')
        .click()
    )
    await page.waitForFunction(() => location.search === '?sumber=mc', {
      timeout: 5000
    })
    await page.waitForFunction(
      () => {
        const b = [...document.querySelectorAll('.posts .post .badge')]
        return (
          b.length > 0 && b.every(x => x.textContent.trim() === 'Media Center')
        )
      },
      { timeout: 8000 }
    )
    check(
      (await page.$('.topics')) !== null,
      'berita/Media Center: baris Topik tampil hanya untuk sumber ini'
    )
    await axe(page, 'berita/mc/desktop')
    await go(page, '/berita?sumber=ngawur')
    check(
      (await tekan()).join('|') === 'Semua=true|Media Center=false|JDIH=false',
      'berita: ?sumber tidak dikenal jatuh ke Semua'
    )

    // Beranda: satu berita terbaru lintas sumber (JDIH 2026-11-18 mengalahkan MC 2026-11-17).
    await go(page, '/')
    await page.waitForSelector('.newsstrip .clamp', { timeout: 10000 })
    check(
      /Sosialisasi JDIH/.test(String(await text(page, '.newsstrip .clamp'))) &&
        (await page.$eval('.newsstrip', a => a.getAttribute('href'))) ===
          '/berita',
      'beranda: pita berita menampilkan yang terbaru lintas sumber dan menuju /berita',
      String(await text(page, '.newsstrip'))
    )
    await page.close()
  })

  await section('berita: detail berita JDIH, pembersih HTML, 404', async () => {
    const page = await openPage(DESKTOP)
    await pasangPencegat(page, { mc: 'ok' })
    await go(page, '/berita/11')
    check(
      (await page.$$eval('h1', e => e.length)) === 1 &&
        String(await text(page, 'h1')).startsWith(
          'Sosialisasi JDIH bagi Perangkat Daerah'
        ),
      'berita/detail: tepat satu <h1> berisi judul berita'
    )
    check(
      /JDIH/.test(String(await text(page, '.src-l .badge'))) &&
        (await page.$eval('.news-meta time', t =>
          t.getAttribute('datetime')
        )) === '2026-11-18',
      'berita/detail: label sumber JDIH dan tanggal dalam <time>'
    )
    const struktur = await page.evaluate(() => {
      const b = document.querySelector('.news-body')
      return {
        h2: [...b.querySelectorAll('h2')].map(e => e.textContent.trim()),
        li: b.querySelectorAll('li').length
      }
    })
    check(
      struktur.h2.includes('Materi sosialisasi') && struktur.li === 3,
      'berita/detail: isi HTML terbaca (subjudul dan daftar)',
      JSON.stringify(struktur)
    )
    await page
      .waitForFunction(
        () => {
          const i = document.querySelector('.news-art figure img')
          return i && i.complete && i.naturalWidth > 0
        },
        { timeout: 10000 }
      )
      .catch(() => {})
    check(
      await page.$eval('.news-art figure img', i => i.naturalWidth > 0),
      'berita/detail: gambar berita tampil dari rute /berita/:id/gambar'
    )
    const tautan = await page.$$eval('.news-body a', as =>
      as.map(a => ({ href: a.getAttribute('href'), t: a.target, rel: a.rel }))
    )
    check(
      tautan.every(
        a =>
          !/^javascript:/i.test(a.href ?? '') &&
          (!a.t || /noopener/.test(a.rel))
      ),
      'berita/detail: tautan di isi tanpa javascript: dan rel aman bila tab baru',
      JSON.stringify(tautan)
    )
    await sehat(page, 'berita/detail')
    await axe(page, 'berita/detail/desktop')
    await go(page, '/berita/12')
    check(
      (await page.$('.news-art figure')) === null,
      'berita/detail: berita tanpa gambar tidak menampilkan figur kosong'
    )
    await axe(page, 'berita/detail-tanpa-gambar/desktop')

    // Isi berbahaya dari backend: server membersihkan, klien membersihkan lagi.
    // Pengamat mutasi mencatat setiap simpul HIDUP yang pernah membawa atribut event.
    await page.evaluateOnNewDocument(() => {
      window.__hidup = []
      new MutationObserver(ms => {
        for (const m of ms)
          for (const n of m.addedNodes)
            if (
              n.nodeType === 1 &&
              (n.matches('[onerror], [onload], [onclick]') ||
                n.querySelector('[onerror], [onload], [onclick]'))
            )
              window.__hidup.push(n.outerHTML.slice(0, 120))
      }).observe(document, { childList: true, subtree: true })
    })
    await go(page, '/berita/13')
    const xss = await page.evaluate(() => {
      const b = document.querySelector('.news-body')
      return {
        flag: window.__xss ?? null,
        bahaya: b.querySelectorAll('script, iframe, img[onerror], [onerror]')
          .length,
        js: [...b.querySelectorAll('a')].filter(a =>
          /^javascript:/i.test(a.getAttribute('href') ?? '')
        ).length
      }
    })
    check(
      xss.flag === null && xss.bahaya === 0 && xss.js === 0,
      'berita/xss: skrip, iframe, onerror, dan tautan javascript: dibuang; tidak berjalan',
      JSON.stringify(xss)
    )
    const hidup = await page.evaluate(() => window.__hidup)
    check(
      hidup.length === 0,
      'berita/xss: tidak pernah ada simpul DOM hidup dengan atribut event',
      hidup.join(' | ')
    )
    // DOMPurify mengurai isi lewat DOMParser; Chrome melaporkan atribut on* di dokumen inert itu
    // sebagai script-src-attr walau tidak ada yang berjalan (DOMParser polos pun begitu). Pelanggaran
    // CSP jenis lain tetap dianggap galat.
    const csp13 = await page.evaluate(() => window.__csp)
    check(
      csp13.every(v => v.startsWith('script-src-attr ')),
      'berita/xss: tanpa pelanggaran CSP selain laporan parser inert (script-src-attr)',
      csp13.join(' | ')
    )

    await go(page, '/berita/999999')
    check(
      /Berita tidak ditemukan/.test(String(await text(page, 'h1'))) &&
        (await page.$('a.btn-tonal[href="/berita"]')) !== null,
      'berita/404: berita tak ada menampilkan "Berita tidak ditemukan" dengan tautan kembali'
    )
    await axe(page, 'berita/404/desktop')
    await go(page, '/berita/abc')
    check(
      !/Berita tidak ditemukan/.test(String(await text(page, 'h1'))) &&
        new URL(page.url()).pathname === '/berita/abc',
      'berita: id bukan angka tidak cocok rute detail (halaman 404 umum)'
    )
    await page.close()
  })

  await section('berita: sumber gagal sebagian dan seluruhnya', async () => {
    // Media Center gagal: berita JDIH tetap tampil dengan catatan.
    const a = await openPage(PHONE)
    await pasangPencegat(a, { mc: 'gagal' })
    await go(a, '/berita')
    await a.waitForSelector('.posts .post', { timeout: 15000 })
    check(
      /Berita dari Media Center belum dapat dimuat\. Yang tampil hanya berita JDIH\./.test(
        String(await text(a, '.src-note'))
      ) &&
        (await a.$eval('.src-note', e => e.getAttribute('role'))) === 'status',
      'berita/MC-gagal: catatan menyebut Media Center gagal; berita JDIH tetap tampil (role=status)',
      String(await text(a, '.src-note'))
    )
    check(
      (await a.$$eval('.posts .post .badge', b =>
        b.every(x => x.textContent.trim() === 'JDIH')
      )) && /satu sumber/.test(String(await text(a, '.src-count'))),
      'berita/MC-gagal: hanya kartu JDIH, jumlah menyebut satu sumber'
    )
    await axe(a, 'berita/MC-gagal/ponsel')
    a.opsi.mc = 'ok'
    await a.click('.src-note .btn')
    await a.waitForFunction(() => !document.querySelector('.src-note'), {
      timeout: 10000
    })
    check(
      (await a.$$eval('.posts .post .badge', b =>
        b.some(x => x.textContent.trim() === 'Media Center')
      )) === true,
      'berita/MC-gagal: Coba lagi memulihkan berita Media Center dan menghapus catatan'
    )
    await a.close()

    // JDIH gagal: Media Center tetap tampil dengan catatan.
    const b = await openPage(PHONE)
    await pasangPencegat(b, { mc: 'ok', jdih: 'gagal' })
    await go(b, '/berita')
    await b.waitForSelector('.posts .post', { timeout: 15000 })
    check(
      /Berita dari JDIH belum dapat dimuat\. Yang tampil hanya berita Media Center\./.test(
        String(await text(b, '.src-note'))
      ),
      'berita/JDIH-gagal: catatan menyebut JDIH gagal; berita Media Center tetap tampil',
      String(await text(b, '.src-note'))
    )
    // Beranda: kegagalan satu sumber tidak mengubah pita (tanpa catatan, tanpa galat).
    await go(b, '/')
    await b.waitForSelector('.newsstrip .clamp', { timeout: 10000 })
    check(
      /MC dua/.test(String(await text(b, '.newsstrip .clamp'))),
      'beranda/JDIH-gagal: pita berita memakai berita Media Center terbaru'
    )
    await b.close()

    // Keduanya gagal: galat satu halaman dengan Coba lagi dan tautan ke Media Center.
    const c = await openPage(PHONE)
    await pasangPencegat(c, { mc: 'gagal', jdih: 'gagal' })
    await go(c, '/berita')
    await c.waitForSelector('[role="alert"]', { timeout: 15000 })
    check(
      (await c.$('.posts .post')) === null &&
        (await c.$('a.btn-outline[href^="https://mediacenter."]')) !== null,
      'berita/keduanya-gagal: tampil galat dengan "Buka Media Center", tanpa kartu'
    )
    await axe(c, 'berita/keduanya-gagal/ponsel')
    await c.close()
  })

  await section('berita/ponsel dan tablet: tata letak dan axe', async () => {
    for (const [nama, vp] of [
      ['ponsel', PHONE],
      ['tablet', TABLET]
    ]) {
      const page = await openPage(vp)
      await pasangPencegat(page, { mc: 'ok' })
      await go(page, '/berita')
      await page.waitForSelector('.posts .post', { timeout: 15000 })
      await sehat(page, `berita/${nama}`)
      await axe(page, `berita/${nama}`)
      const kecil = await page.$$eval('.pick button', els =>
        els
          .map(e => e.getBoundingClientRect())
          .filter(r => r.height < 44)
          .map(r => Math.round(r.height))
      )
      check(
        kecil.length === 0,
        `berita/${nama}: tombol pemilih sumber berukuran ketuk >= 44 px`,
        kecil.join(',')
      )
      await go(page, '/berita/11')
      await sehat(page, `berita/detail/${nama}`)
      await axe(page, `berita/detail/${nama}`)
      await page.close()
    }
  })
} finally {
  await browser.close()
}

async function page_has(page, sel) {
  return (await page.$(sel)) !== null
}

let gagal = 0
for (const r of results) {
  if (!r.ok) gagal++
  console.log(
    `${r.ok ? 'LULUS' : 'GAGAL'}  ${r.name}${r.ok || !r.detail ? '' : `\n         -> ${r.detail}`}`
  )
}
console.log(
  `\n${results.length - gagal}/${results.length} lulus, ${gagal} gagal`
)
process.exit(gagal > 0 ? 1 : 0)
