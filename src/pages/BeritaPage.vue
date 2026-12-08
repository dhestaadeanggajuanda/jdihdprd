<template>
  <div class="wrap">
    <div class="pagehead">
      <p class="crumbs">
        <NavLink to="/">Beranda</NavLink>
        <AppIcon name="chevron-right" size="xs" />
        <span>Berita</span>
      </p>
      <h1>Berita</h1>
      <p
        >Berita dari Media Center Kota Singkawang dan dari JDIH DPRD Kota
        Singkawang, terbaru lebih dulu. Berita Media Center dibuka di situs
        Media Center; berita JDIH dibuka di sini.</p
      >
    </div>

    <div class="pick" role="group" aria-labelledby="l-sumber">
      <p id="l-sumber" class="pick-l">Sumber berita</p>
      <div class="pick-list">
        <button
          v-for="s in SUMBER"
          :key="s.value"
          type="button"
          :aria-pressed="sumber === s.value"
          @click="pilih(s.value)"
        >
          <AppIcon name="check" size="xs" />{{ s.label }}
        </button>
      </div>
    </div>

    <!-- Topik hanya menyaring berita Media Center. -->
    <p v-if="sumber !== 'jdih'" class="topics topics-gap">
      Topik Media Center:
      <span v-for="t in NEWS_FILTER" :key="t" class="chip">{{ t }}</span>
    </p>

    <p class="src-count" role="status" aria-live="polite">{{ jumlahTeks }}</p>

    <h2 class="sr">Daftar berita</h2>
    <SkeletonCards
      v-if="loading && !news"
      variant="post"
      :count="3"
      label="Memuat berita"
    />
    <ErrorState v-else-if="error && !news" :error="error" @retry="reload">
      <a
        v-if="sumber !== 'jdih'"
        class="btn btn-outline"
        :href="MEDIACENTER_URL"
        target="_blank"
        rel="noopener noreferrer"
      >
        Buka Media Center<AppIcon name="external-link" size="sm" />
        <span class="sr">(di tab baru)</span>
      </a>
    </ErrorState>
    <template v-else-if="news">
      <div v-if="catatanGagal" class="src-note" role="status">
        <AppIcon name="info" />
        <p>{{ catatanGagal }}</p>
        <button
          class="btn btn-text"
          type="button"
          :disabled="loading"
          @click="reload"
        >
          Coba lagi
        </button>
      </div>
      <p v-else-if="news.topikSebagian" class="note note-gap" role="status">
        <AppIcon name="info" />
        <span
          >Sebagian topik Media Center belum dapat dimuat. Yang tampil hanya
          berita dari topik yang berhasil.</span
        >
      </p>
      <StateView
        v-if="news.posts.length === 0"
        icon="newspaper"
        :title="kosong.judul"
        :message="kosong.pesan"
      >
        <button
          v-if="sumber !== 'semua'"
          class="btn btn-tonal"
          type="button"
          @click="pilih('semua')"
        >
          Lihat semua sumber
        </button>
      </StateView>
      <div v-else class="posts" :aria-busy="loading ? 'true' : 'false'">
        <PostCard v-for="p in news.posts" :key="p.key" :post="p" />
      </div>
      <div v-if="news.hasMore && limit < MAX_LIMIT" class="more">
        <button
          class="btn btn-outline"
          type="button"
          :disabled="loading"
          @click="limit += STEP"
        >
          {{ loading ? 'Memuat…' : 'Muat berita lainnya' }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import ErrorState from '@/components/ErrorState.vue'
import NavLink from '@/components/NavLink.vue'
import PostCard from '@/components/PostCard.vue'
import SkeletonCards from '@/components/SkeletonCards.vue'
import StateView from '@/components/StateView.vue'
import { NEWS_FILTER } from '@/config/env.js'
import { MEDIACENTER_URL } from '@/config/endpoints.js'
import { fetchBerita } from '@/services/berita.js'
import { useResource } from '@/composables/useResource.js'
import { pickSumber } from '@/utils/validators.js'

const STEP = 6
const MAX_LIMIT = 30
const SUMBER = [
  { value: 'semua', label: 'Semua' },
  { value: 'mc', label: 'Media Center' },
  { value: 'jdih', label: 'JDIH' }
]

const route = useRoute()
const router = useRouter()

// Pilihan sumber tercermin di alamat (?sumber=mc|jdih) agar bisa dibagikan dan
// mengikuti tombol Kembali; "semua" adalah bawaan dan tidak ditulis.
const sumber = ref(pickSumber(route.query.sumber))
const limit = ref(STEP)

watch(
  () => route.query.sumber,
  nilai => {
    if (route.name !== 'berita') return
    const s = pickSumber(nilai)
    if (s === sumber.value) return
    sumber.value = s
    limit.value = STEP
  }
)

function pilih(nilai) {
  if (nilai === sumber.value) return
  sumber.value = nilai
  limit.value = STEP
  router.replace({ query: nilai === 'semua' ? {} : { sumber: nilai } })
}

const {
  data: news,
  error,
  loading,
  reload
} = useResource(
  signal => fetchBerita({ sumber: sumber.value, limit: limit.value, signal }),
  {
    sources: [sumber, limit],
    enabled: () => route.name === 'berita',
    cacheKey: () => `berita:${sumber.value}:${limit.value}`,
    ttlMs: 5 * 60 * 1000
  }
)

const NAMA_SUMBER = { mc: 'Media Center', jdih: 'JDIH' }

// Jumlah berita yang tampil, diumumkan pembaca layar saat pilihan berubah.
const jumlahTeks = computed(() => {
  if (!news.value) return ''
  const n = news.value.posts.length
  if (sumber.value !== 'semua')
    return `${n} berita dari ${NAMA_SUMBER[sumber.value]}`
  return `${n} berita dari ${news.value.gagal.length > 0 ? 'satu' : 'dua'} sumber, terbaru lebih dulu`
})

// Satu sumber gagal tidak mematikan yang lain: catatan menyebut sumber yang gagal.
const catatanGagal = computed(() => {
  const gagal = news.value?.gagal ?? []
  if (gagal.length === 0) return ''
  const gagalNama = NAMA_SUMBER[gagal[0]]
  const sisaNama = gagal[0] === 'mc' ? 'JDIH' : 'Media Center'
  return `Berita dari ${gagalNama} belum dapat dimuat. Yang tampil hanya berita ${sisaNama}.`
})

const kosong = computed(() => {
  if (sumber.value === 'jdih')
    return {
      judul: 'Belum ada berita JDIH',
      pesan:
        'Belum ada berita yang diterbitkan di JDIH. Lihat berita dari sumber lain.'
    }
  if (sumber.value === 'mc')
    return {
      judul: 'Belum ada berita yang cocok',
      pesan: 'Berita dengan topik di atas belum tersedia di Media Center.'
    }
  return {
    judul: 'Belum ada berita',
    pesan: 'Berita dari Media Center dan JDIH akan tampil di sini.'
  }
})
</script>
