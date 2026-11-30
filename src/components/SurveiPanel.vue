<template>
  <div
    id="survei-panel"
    class="sv"
    role="dialog"
    aria-labelledby="sv-title"
    :hidden="!open"
  >
    <div class="chat-head sv-head">
      <span class="chat-ico" aria-hidden="true"
        ><AppIcon name="clipboard-check"
      /></span>
      <h2 id="sv-title" ref="title" tabindex="-1">Survei layanan JDIH</h2>
      <button
        type="button"
        class="icon-btn"
        aria-label="Tutup survei"
        @click="$emit('close')"
      >
        <AppIcon name="x" />
      </button>
    </div>

    <div class="sv-body" :data-state="status">
      <div v-if="status === 'memuat'" class="sv-state sv-load" role="status">
        <span class="sv-spin" aria-hidden="true" />
        <p>Memuat survei…</p>
      </div>
      <div v-else-if="status === 'galat'" class="sv-state sv-err" role="alert">
        <span class="sv-err-ico" aria-hidden="true"
          ><AppIcon name="x-circle"
        /></span>
        <h3>Survei tidak dapat dimuat</h3>
        <p>Periksa koneksi Anda, lalu coba lagi.</p>
        <button type="button" class="btn btn-primary btn-sm" @click="ulang">
          <AppIcon name="refresh" />Coba lagi
        </button>
      </div>

      <!-- Bingkai baru dibuat saat panel dibuka, jadi tidak ada permintaan ke SPBE
           sebelum pengunjung memintanya. referrerpolicy="origin": SPBE hanya
           melayani bingkai bila Referer berasal dari hostname terdaftar, dan
           kebijakan Referrer situs ini no-referrer (atribut elemen menang atas
           kebijakan dokumen; yang terkirim hanya asal, bukan jalur halaman).
           sandbox: skrip dan formulir milik SPBE boleh jalan di origin mereka
           sendiri; tanpa navigasi halaman induk, popup, dan dialog. -->
      <iframe
        v-if="open && status !== 'galat'"
        :key="kunci"
        class="sv-frame"
        :class="{ 'is-wait': status === 'memuat' }"
        :src="SURVEI_URL"
        title="Survei layanan JDIH (Survei Digital SPBE)"
        referrerpolicy="origin"
        sandbox="allow-scripts allow-same-origin allow-forms"
        allow=""
        @load="onLoad"
      />
    </div>

    <div class="sv-foot">
      <p class="sv-note"
        >Survei disajikan oleh Survei Digital SPBE (surveidigital.spbe.go.id),
        pihak ketiga. Saat panel ini dibuka, peramban Anda terhubung ke server
        mereka dan alamat IP Anda terlihat oleh mereka. Jawaban dikirim langsung
        ke mereka, tidak lewat JDIH.</p
      >
      <div class="chat-meta">
        <NavLink to="/kebijakan-privasi#s4" @click="$emit('navigate')"
          >Kebijakan Privasi</NavLink
        >
      </div>
    </div>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import NavLink from './NavLink.vue'
import { SURVEI_URL } from '@/config/env.js'

const props = defineProps({
  open: { type: Boolean, default: false }
})
defineEmits(['close', 'navigate'])

// Batas menunggu bingkai selesai dimuat. Event load juga terjadi untuk halaman
// galat dari SPBE (mis. "Anda Tidak Diizinkan"): isi bingkai lintas origin tidak
// bisa dibaca, jadi yang terdeteksi di sini hanya jaringan yang gagal atau macet.
const BATAS_MUAT_MS = 15000

const title = ref(null)
const status = ref('memuat') // memuat | siap | galat
const kunci = ref(0)
let timer = null

function mulai() {
  clearTimeout(timer)
  status.value = 'memuat'
  timer = setTimeout(() => {
    if (status.value === 'memuat') status.value = 'galat'
  }, BATAS_MUAT_MS)
}

function onLoad() {
  clearTimeout(timer)
  status.value = 'siap'
}

function ulang() {
  kunci.value += 1
  mulai()
}

watch(
  () => props.open,
  open => {
    if (open) {
      kunci.value += 1
      mulai()
    } else {
      clearTimeout(timer)
      status.value = 'memuat'
    }
  }
)

onBeforeUnmount(() => clearTimeout(timer))

defineExpose({
  focusTitle: async () => {
    await nextTick()
    title.value?.focus()
  }
})
</script>
