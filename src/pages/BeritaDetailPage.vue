<template>
  <div class="wrap">
    <SkeletonCards v-if="loading && !berita" :count="2" label="Memuat berita" />
    <StateView
      v-else-if="error && error.kind === 'tidak-ada'"
      icon="newspaper"
      title="Berita tidak ditemukan"
      message="Berita ini belum terbit atau sudah tidak tersedia."
      heading="h1"
    >
      <NavLink class="btn btn-tonal" to="/berita">
        <AppIcon name="arrow-left" />Kembali ke daftar berita
      </NavLink>
    </StateView>
    <ErrorState v-else-if="error && !berita" :error="error" @retry="reload" />

    <article v-else-if="berita" class="news-art">
      <p class="crumbs">
        <NavLink to="/">Beranda</NavLink>
        <AppIcon name="chevron-right" size="xs" />
        <NavLink to="/berita">Berita</NavLink>
        <AppIcon name="chevron-right" size="xs" />
        <span>Detail berita</span>
      </p>
      <p class="src-l">
        <span class="badge is-jdih"
          ><AppIcon name="landmark" size="xs" />JDIH</span
        >
      </p>
      <h1>{{ berita.judul }}</h1>
      <p v-if="berita.tanggal" class="news-meta">
        <AppIcon name="calendar" size="sm" />
        <time :datetime="berita.tanggal">{{ formatDate(berita.tanggal) }}</time>
      </p>

      <figure v-if="berita.gambar" class="page-figure">
        <template v-if="!gambarGagal">
          <img
            :src="gambarUrl"
            :alt="`Foto berita: ${berita.judul}`"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            @error="gambarGagal = true"
          />
          <figcaption class="page-figure-cap">
            <a :href="gambarUrl" target="_blank" rel="noopener noreferrer">
              <AppIcon name="maximize" size="sm" />Buka gambar ukuran penuh<span
                class="sr"
              >
                (di tab baru)</span
              >
            </a>
          </figcaption>
        </template>
        <div v-else class="page-figure-gagal" role="status">
          <AppIcon name="alert" />
          <p>Gambar belum dapat ditampilkan. Coba lagi nanti.</p>
          <button
            type="button"
            class="btn btn-tonal btn-sm"
            @click="gambarGagal = false"
          >
            <AppIcon name="refresh" size="sm" />Coba lagi
          </button>
        </div>
      </figure>

      <!-- HTML dari editor backend: dibersihkan server, lalu lagi di klien (SafeHtml). -->
      <SafeHtml class="prose news-body" :html="berita.isiHtml" />

      <p class="news-back">
        <NavLink class="btn btn-tonal" to="/berita">
          <AppIcon name="arrow-left" />Kembali ke daftar berita
        </NavLink>
      </p>
    </article>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useMeta } from 'quasar'
import AppIcon from '@/components/AppIcon.vue'
import ErrorState from '@/components/ErrorState.vue'
import NavLink from '@/components/NavLink.vue'
import SafeHtml from '@/components/SafeHtml.vue'
import SkeletonCards from '@/components/SkeletonCards.vue'
import StateView from '@/components/StateView.vue'
import { beritaGambarUrl, getBeritaJdihDetail } from '@/services/api.js'
import { useResource } from '@/composables/useResource.js'
import { formatDate } from '@/utils/format.js'

const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))

const {
  data: hasil,
  error,
  loading,
  reload
} = useResource(signal => getBeritaJdihDetail(id.value, { signal }), {
  sources: [id],
  enabled: () => route.name === 'berita-detail',
  cacheKey: () => `berita-jdih:${id.value}`,
  ttlMs: 5 * 60 * 1000
})

// Berita sebelumnya tetap ada selama berita lain dimuat: jangan ditampilkan.
const berita = computed(() =>
  hasil.value?.id === id.value ? hasil.value : null
)

const gambarUrl = computed(() =>
  berita.value?.gambar ? beritaGambarUrl(berita.value.id) : ''
)
const gambarGagal = ref(false)
watch(id, () => {
  gambarGagal.value = false
})

useMeta(() => ({ title: berita.value?.judul ?? 'Detail berita' }))
</script>
