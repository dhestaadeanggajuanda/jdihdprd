import { describe, it, expect } from 'vitest'
import {
  parseSurveiUrl,
  SURVEI_LAYANAN_MAX_LENGTH,
  SURVEI_URL
} from '@/config/env.js'
import { SURVEI_ORIGIN } from '@/config/hosts.js'

// Token palsu (bukan token sungguhan): bentuknya saja yang diuji.
const TOKEN = 'dG9rZW4tcGFsc3UtdW50dWstdWppLWJlbnR1aw'
const BASE = `${SURVEI_ORIGIN}/embed/survey/${TOKEN}/embed/view/`

describe('parseSurveiUrl (JDIH_SURVEI_URL)', () => {
  it('origin tetap Survei Digital SPBE', () => {
    expect(SURVEI_ORIGIN).toBe('https://surveidigital.spbe.go.id')
  })

  it('menerima alamat embed resmi dan mengenkode spasi pada kueri', () => {
    expect(
      parseSurveiUrl(`${BASE}?jenis_layanan=JDIH DPRD KOTA SINGKAWANG`)
    ).toBe(`${BASE}?jenis_layanan=JDIH%20DPRD%20KOTA%20SINGKAWANG`)
  })

  it('kueri yang sudah dienkode dan tanpa kueri sama-sama diterima', () => {
    expect(parseSurveiUrl(`${BASE}?jenis_layanan=JDIH%20DPRD`)).toBe(
      `${BASE}?jenis_layanan=JDIH%20DPRD`
    )
    expect(parseSurveiUrl(BASE)).toBe(BASE)
  })

  it('merapikan spasi di ujung dan baris baru dari berkas .env', () => {
    expect(parseSurveiUrl(`  ${BASE}\n`)).toBe(BASE)
    expect(parseSurveiUrl(`${BASE}?jenis_layanan=A   B \r\n`)).toBe(
      `${BASE}?jenis_layanan=A%20B`
    )
  })

  it('membuang parameter kueri selain jenis_layanan', () => {
    expect(
      parseSurveiUrl(
        `${BASE}?jenis_layanan=JDIH&x=1&redirect=https://evil.example`
      )
    ).toBe(`${BASE}?jenis_layanan=JDIH`)
    expect(parseSurveiUrl(`${BASE}?x=1`)).toBe(BASE)
  })

  it('kosong atau tidak terdefinisi: kosong (Survei tidak dirender)', () => {
    for (const v of [undefined, null, '', '   ', '\n']) {
      expect(parseSurveiUrl(v), String(v)).toBe('')
    }
  })

  it('menolak origin lain, skema bukan https, userinfo, port, dan fragmen', () => {
    for (const v of [
      BASE.replace('https:', 'http:'),
      BASE.replace('surveidigital.spbe.go.id', 'evil.example'),
      BASE.replace(
        'surveidigital.spbe.go.id',
        'surveidigital.spbe.go.id.evil.example'
      ),
      BASE.replace(
        'https://',
        'https://surveidigital.spbe.go.id@evil.example/#'
      ),
      BASE.replace('https://', 'https://user:sandi@'),
      BASE.replace('go.id', 'go.id:8443'),
      `${BASE}#bagian`,
      `//surveidigital.spbe.go.id/embed/survey/${TOKEN}/embed/view/`,
      `/embed/survey/${TOKEN}/embed/view/`,
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'surveidigital.spbe.go.id'
    ]) {
      expect(parseSurveiUrl(v), v).toBe('')
    }
  })

  it('menolak jalur selain /embed/survey/<token>/embed/view/', () => {
    for (const v of [
      `${SURVEI_ORIGIN}/`,
      `${SURVEI_ORIGIN}/embed/survey/${TOKEN}/embed/view`, // tanpa garis miring akhir
      `${SURVEI_ORIGIN}/embed/survey/${TOKEN}/embed/submit/`,
      `${SURVEI_ORIGIN}/embed/survey/pendek/embed/view/`, // token terlalu pendek
      `${SURVEI_ORIGIN}/embed/survey/${TOKEN}/../embed/view/`,
      `${SURVEI_ORIGIN}/admin/embed/survey/${TOKEN}/embed/view/`,
      `${SURVEI_ORIGIN}/embed/survey/${TOKEN}/embed/view/extra/`,
      `${SURVEI_ORIGIN}/embed/survey/<script>${TOKEN}/embed/view/`
    ]) {
      expect(parseSurveiUrl(v), v).toBe('')
    }
  })

  it('membuang karakter kendali dan menolak nama layanan yang terlalu panjang', () => {
    expect(parseSurveiUrl(`${BASE}?jenis_layanan=A%00B%07C`)).toBe(
      `${BASE}?jenis_layanan=A%20B%20C`
    )
    const panjang = 'X'.repeat(SURVEI_LAYANAN_MAX_LENGTH + 1)
    expect(parseSurveiUrl(`${BASE}?jenis_layanan=${panjang}`)).toBe('')
    const pas = 'X'.repeat(SURVEI_LAYANAN_MAX_LENGTH)
    expect(parseSurveiUrl(`${BASE}?jenis_layanan=${pas}`)).toBe(
      `${BASE}?jenis_layanan=${pas}`
    )
  })

  it('menolak masukan yang terlalu panjang', () => {
    expect(parseSurveiUrl(`${BASE}?jenis_layanan=${'a'.repeat(3000)}`)).toBe('')
  })

  it('nilai bukan string dicast, dan yang tidak berbentuk alamat ditolak', () => {
    expect(parseSurveiUrl(12345)).toBe('')
    expect(parseSurveiUrl({})).toBe('')
  })

  it('tanpa variabel .env, SURVEI_URL kosong (keadaan bawaan: fitur mati)', () => {
    expect(SURVEI_URL).toBe('')
  })
})
