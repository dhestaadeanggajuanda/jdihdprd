<template>
  <div
    v-if="jumlah > 0"
    ref="root"
    class="fabs"
    :class="{ 'is-menu': menuOpen, 'is-open': panelOpen, 'is-away': away }"
    :data-mode="jumlah === 1 ? 'satu' : 'menu'"
    :data-n="jumlah"
    @keydown.esc="onEsc"
    @focusout="onFocusOut"
  >
    <!-- Satu butir aktif: satu tombol bulat yang langsung bekerja (Survei dan
         Asisten membuka panelnya, WhatsApp membuka tab baru). -->
    <template v-if="jumlah === 1">
      <button
        v-if="adaSurvei"
        ref="surveiBtn"
        type="button"
        class="fab-solo fab-survei"
        :aria-expanded="aktif === 'survei'"
        aria-controls="survei-panel"
        @click="buka('survei')"
      >
        <span class="fab-ico"><AppIcon name="clipboard-check" /></span>
        <span class="fab-lbl"
          >Isi survei layanan<span class="sr">
            (membuka panel survei)</span
          ></span
        >
      </button>

      <button
        v-else-if="adaAsisten"
        ref="chatBtn"
        type="button"
        class="fab-solo fab-chat"
        :aria-expanded="aktif === 'asisten'"
        aria-controls="chat-panel"
        @click="buka('asisten')"
      >
        <span class="fab-ico"
          ><AppIcon name="message-circle" /><span
            class="fab-ai"
            aria-hidden="true"
            >AI</span
          ></span
        >
        <span class="fab-lbl"
          >Tanya Asisten JDIH<span class="sr"> (AI)</span></span
        >
      </button>

      <a
        v-else
        class="fab-solo fab-wa"
        :href="waHref"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span class="fab-ico"><AppIcon name="whatsapp" fill /></span>
        <span class="fab-lbl"
          >Chat WhatsApp<span class="sr">
            (membuka WhatsApp di tab baru)</span
          ></span
        >
      </a>
    </template>

    <!-- Dua butir atau lebih: di bawah 1024 px satu pemicu yang membuka menu, dari
         1024 px tombol bertumpuk (CSS). Satu rangkaian elemen, bukan dua salinan.
         Urutan atas ke bawah: Survei, Asisten, WhatsApp. -->
    <template v-else>
      <button
        ref="trigger"
        type="button"
        class="fab-trigger"
        :aria-expanded="menuOpen"
        aria-controls="fab-menu"
        :aria-label="labelPemicu"
        @click="toggleMenu"
      >
        <span class="ic-msg"><AppIcon name="message-circle" /></span>
        <span class="ic-x"><AppIcon name="x" /></span>
        <span v-if="adaAsisten" class="fab-ai" aria-hidden="true">AI</span>
      </button>
      <div
        id="fab-menu"
        class="fab-menu"
        role="group"
        aria-label="Pilihan bantuan"
      >
        <button
          v-if="adaSurvei"
          ref="surveiBtn"
          type="button"
          class="fab-opt fab-survei"
          :aria-expanded="aktif === 'survei'"
          aria-controls="survei-panel"
          @click="buka('survei')"
        >
          <span class="fab-ico"><AppIcon name="clipboard-check" /></span>
          <span class="fab-lbl"
            >Isi survei layanan<span class="sr">
              (membuka panel survei)</span
            ></span
          >
        </button>
        <button
          v-if="adaAsisten"
          ref="chatBtn"
          type="button"
          class="fab-opt fab-chat"
          :aria-expanded="aktif === 'asisten'"
          aria-controls="chat-panel"
          @click="buka('asisten')"
        >
          <span class="fab-ico"
            ><AppIcon name="message-circle" /><span
              class="fab-ai"
              aria-hidden="true"
              >AI</span
            ></span
          >
          <span class="fab-lbl"
            >Tanya Asisten JDIH<span class="sr"> (AI)</span></span
          >
        </button>
        <a
          v-if="adaWhatsapp"
          class="fab-opt fab-wa"
          :href="waHref"
          target="_blank"
          rel="noopener noreferrer"
          @click="menuOpen = false"
        >
          <span class="fab-ico"><AppIcon name="whatsapp" fill /></span>
          <span class="fab-lbl"
            >Chat WhatsApp<span class="sr">
              (membuka WhatsApp di tab baru)</span
            ></span
          >
        </a>
      </div>
    </template>

    <SurveiPanel
      v-if="adaSurvei"
      ref="surveiPanel"
      :open="aktif === 'survei'"
      @close="tutupPanel()"
      @navigate="onNavigate"
    />
    <AsistenPanel
      v-if="adaAsisten"
      ref="asistenPanel"
      :open="aktif === 'asisten'"
      :wa-href="adaWhatsapp ? waHref : ''"
      @close="tutupPanel()"
      @navigate="onNavigate"
    />
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import AsistenPanel from './AsistenPanel.vue'
import SurveiPanel from './SurveiPanel.vue'
import { WHATSAPP } from '@/config/env.js'
import { ASISTEN_AKTIF, SURVEI_AKTIF, WHATSAPP_AKTIF } from '@/config/fitur.js'
import { pesanWhatsapp } from '@/composables/useFabContext.js'
import { whatsappUrl } from '@/utils/whatsapp.js'

// Widget kanan bawah: Survei (atas), Asisten AI, dan WhatsApp (bawah). Tiap butir
// hanya dirender bila dikonfigurasi (.env); semuanya kosong = tidak ada widget.
// Tampilan ditentukan oleh jumlah butir aktif: 1 = satu tombol bulat, 2 atau 3 =
// tombol bertumpuk (>= 1024 px) atau satu pemicu dengan menu (< 1024 px).
const adaSurvei = SURVEI_AKTIF
const adaAsisten = ASISTEN_AKTIF
const adaWhatsapp = WHATSAPP_AKTIF
const jumlah = [adaSurvei, adaAsisten, adaWhatsapp].filter(Boolean).length

// Nama aksesibel pemicu (hanya dipakai saat ada >= 2 butir): daftar butir yang
// benar-benar ada. Bila lencana "AI" tampak, namanya harus memuat "AI".
const labelPemicu = (() => {
  const butir = [
    adaSurvei && 'isi survei',
    adaAsisten && 'tanya Asisten AI',
    adaWhatsapp && 'hubungi kami'
  ].filter(Boolean)
  const teks =
    butir.length > 2
      ? `${butir.slice(0, -1).join(', ')}, atau ${butir.at(-1)}`
      : butir.join(' atau ')
  return teks.charAt(0).toUpperCase() + teks.slice(1)
})()

const waHref = computed(() => whatsappUrl(WHATSAPP, pesanWhatsapp.value))

const root = ref(null)
const trigger = ref(null)
const chatBtn = ref(null)
const surveiBtn = ref(null)
const surveiPanel = ref(null)
const asistenPanel = ref(null)
const menuOpen = ref(false)
// Panel yang sedang terbuka: 'survei' | 'asisten' | null. Tidak pernah dua sekaligus.
const aktif = ref(null)
const panelOpen = computed(() => aktif.value !== null)
const away = ref(false)

let wide = null
let phone = null

// Tujuan fokus saat menu atau panel ditutup: pemicu (di bawah 1024 px) atau
// tombol butir yang membuka panel (dari 1024 px, saat pemicu disembunyikan).
const home = which => {
  const btn = which === 'survei' ? surveiBtn.value : chatBtn.value
  return (wide?.matches ? btn : trigger.value) ?? btn
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value
}

// Membuka panel menutup panel lain (aktif hanya satu) dan menutup menu.
async function buka(which) {
  menuOpen.value = false
  aktif.value = which
  await nextTick()
  const p = which === 'survei' ? surveiPanel.value : asistenPanel.value
  p?.focusTitle()
}

function tutupPanel({ returnFocus = true } = {}) {
  const which = aktif.value
  aktif.value = null
  if (returnFocus && which) nextTick(() => home(which)?.focus())
}

function onEsc(event) {
  if (aktif.value) {
    event.stopPropagation()
    tutupPanel()
  } else if (menuOpen.value) {
    event.stopPropagation()
    menuOpen.value = false
    nextTick(() => trigger.value?.focus())
  }
}

// Fokus yang keluar dari widget menutup menu dan panel tanpa merebut fokus.
// Fokus yang masuk ke bingkai survei (lintas origin) tidak dihitung keluar:
// bingkainya ada di dalam widget, dan relatedTarget-nya kosong atau bingkai itu.
function onFocusOut(event) {
  const next = event.relatedTarget
  if (next instanceof Node && !root.value?.contains(next)) {
    menuOpen.value = false
    aktif.value = null
  }
}

// Tautan di panel: di ponsel panel menutupi layar, jadi ditutup saat berpindah halaman.
function onNavigate() {
  if (phone?.matches) tutupPanel({ returnFocus: false })
}

function onPointerDown(event) {
  if (menuOpen.value && !root.value?.contains(event.target)) {
    menuOpen.value = false
  }
}

// Ponsel: tombol menyingkir saat halaman digulir ke bawah dan muncul lagi saat
// digulir ke atas. Tidak berlaku saat menu atau panel terbuka.
let lastY = 0
function onScroll() {
  const y = window.scrollY
  if (!phone?.matches || menuOpen.value || panelOpen.value) {
    away.value = false
  } else if (y > lastY + 6 && y > 80) away.value = true
  else if (y < lastY - 6) away.value = false
  lastY = y
}

const onWide = event => {
  if (event.matches) menuOpen.value = false
}

watch([menuOpen, panelOpen], () => {
  if (menuOpen.value || panelOpen.value) away.value = false
})

onMounted(() => {
  wide = globalThis.matchMedia?.('(min-width: 1024px)') ?? null
  phone = globalThis.matchMedia?.('(max-width: 599.98px)') ?? null
  wide?.addEventListener?.('change', onWide)
  document.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('scroll', onScroll, { passive: true })
  // Ruang bawah footer menyesuaikan jumlah tombol (lihat app.scss).
  if (jumlah > 0) document.documentElement.dataset.fabs = String(jumlah)
})

onBeforeUnmount(() => {
  wide?.removeEventListener?.('change', onWide)
  document.removeEventListener('pointerdown', onPointerDown)
  window.removeEventListener('scroll', onScroll)
  delete document.documentElement.dataset.fabs
})
</script>
