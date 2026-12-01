<template>
  <div class="wrap about">
    <ProfilNav :daftar="daftar" :aktif="aktif" />

    <article class="prose">
      <p class="crumbs crumbs-top">
        <NavLink to="/">Beranda</NavLink>
        <AppIcon name="chevron-right" size="xs" />
        <NavLink to="/profil">Profil</NavLink>
        <template v-if="halaman">
          <AppIcon name="chevron-right" size="xs" />
          <span>{{ halaman.judul }}</span>
        </template>
      </p>

      <SkeletonCards
        v-if="(listLoading && !daftarData) || (loading && !halaman)"
        :count="2"
        label="Memuat halaman"
      />
      <ErrorState
        v-else-if="galat && !halaman"
        :error="galat"
        @retry="muatUlang"
      />
      <template v-else-if="halaman">
        <h1>{{ halaman.judul }}</h1>
        <SafeHtml v-if="halaman.isiHtml" :html="halaman.isiHtml" />
        <figure v-if="halaman.berkas?.tipe === 'gambar'" class="page-figure">
          <template v-if="!gambarGagal">
            <img
              :src="halamanBerkasUrl(halaman.slug)"
              :alt="`Bagan: ${halaman.judul}`"
              loading="lazy"
              decoding="async"
              referrerpolicy="no-referrer"
              @error="gambarGagal = true"
            />
            <!-- Bagan struktur berisi tulisan kecil: tautan ke gambar utuh (di tab baru) agar bisa diperbesar. -->
            <figcaption class="page-figure-cap">
              <a
                :href="halamanBerkasUrl(halaman.slug)"
                target="_blank"
                rel="noopener noreferrer"
              >
                <AppIcon name="maximize" size="sm" />Buka gambar ukuran
                penuh<span class="sr"> (di tab baru)</span>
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
        <p v-else-if="halaman.berkas?.tipe === 'pdf'">
          <a
            class="btn btn-primary"
            :href="halamanBerkasUrl(halaman.slug)"
            target="_blank"
            rel="noopener noreferrer"
          >
            <AppIcon name="download" />Unduh {{ halaman.judul }} (PDF)
          </a>
        </p>
      </template>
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
import ProfilNav from '@/components/ProfilNav.vue'
import SafeHtml from '@/components/SafeHtml.vue'
import SkeletonCards from '@/components/SkeletonCards.vue'
import { getHalaman, halamanBerkasUrl } from '@/services/api.js'
import { useBarTitle } from '@/composables/useBarTitle.js'
import { useProfilDaftar } from '@/composables/useProfilDaftar.js'
import { useResource } from '@/composables/useResource.js'

const route = useRoute()

const {
  data: daftarData,
  daftar,
  error: listError,
  loading: listLoading,
  reload: reloadList
} = useProfilDaftar()

// Tanpa slug di URL: tampilkan halaman pertama dari daftar.
const aktif = computed(() => route.params.slug || daftar.value[0]?.slug || '')

const {
  data: halaman,
  error,
  loading,
  reload
} = useResource(signal => getHalaman(aktif.value, { signal }), {
  sources: [aktif],
  enabled: () => route.name === 'profil' && aktif.value !== '',
  cacheKey: () => `halaman:${aktif.value}`,
  ttlMs: 10 * 60 * 1000
})

// Gambar halaman (mis. bagan Struktur Organisasi) bisa gagal dimuat: tampilkan keadaan, bukan ikon rusak.
const gambarGagal = ref(false)
watch(aktif, () => {
  gambarGagal.value = false
})

const galat = computed(() => listError.value ?? error.value)
const muatUlang = () => (listError.value ? reloadList() : reload())

useMeta(() => ({ title: halaman.value?.judul ?? 'Profil' }))
useBarTitle(() => halaman.value?.judul)
</script>
