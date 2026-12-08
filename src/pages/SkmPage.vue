<template>
  <div class="wrap skm-wrap">
    <div class="pagehead">
      <p class="crumbs">
        <NavLink to="/">Beranda</NavLink>
        <AppIcon name="chevron-right" size="xs" />
        <span>Survei Kepuasan Masyarakat</span>
      </p>
      <h1>Survei Kepuasan Masyarakat</h1>
      <p
        >Hasil survei kepuasan masyarakat atas layanan informasi hukum DPRD Kota
        Singkawang, per tahun.</p
      >
    </div>

    <SkeletonCards
      v-if="!daftar && !daftarError && !tahunDiminta"
      :count="2"
      label="Memuat hasil survei"
    />
    <ErrorState
      v-else-if="daftarError && !daftar && !tahunDiminta"
      :error="daftarError"
      @retry="muatUlangDaftar"
    />
    <StateView
      v-else-if="daftar && daftar.length === 0"
      icon="smile"
      title="Belum ada hasil survei"
      message="Hasil survei kepuasan masyarakat yang terbit akan tampil di sini."
    />
    <template v-else>
      <!-- Pemilih tahun: tautan (bukan tab ARIA), terbaru paling kiri. -->
      <nav
        v-if="daftar && daftar.length > 1"
        class="pick"
        aria-labelledby="l-tahun"
      >
        <p id="l-tahun" class="pick-l">Tahun laporan</p>
        <ul class="pick-list">
          <li v-for="t in daftar" :key="t.tahun">
            <NavLink :to="`/skm/${t.tahun}`" :current="t.tahun === tahun">
              <AppIcon name="check" size="xs" />{{ t.tahun }}
            </NavLink>
          </li>
        </ul>
      </nav>
      <p v-else-if="daftar && daftar.length === 1" class="skm-onlyyear">
        Tahun laporan: <b>{{ daftar[0].tahun }}</b>
      </p>

      <SkeletonCards
        v-if="tahunValid && loading && !laporanData"
        :count="2"
        label="Memuat hasil survei"
      />
      <StateView
        v-else-if="!tahunValid || (error && error.kind === 'tidak-ada')"
        icon="calendar"
        title="Belum ada SKM untuk tahun ini"
        :message="
          tahunValid
            ? `Hasil survei tahun ${tahun} belum diterbitkan. Pilih tahun lain di atas.`
            : 'Tahun pada alamat ini tidak valid. Pilih tahun lain di atas.'
        "
      >
        <NavLink v-if="terbaru" class="btn btn-tonal" to="/skm">
          Lihat SKM terbaru ({{ terbaru }})
        </NavLink>
      </StateView>
      <ErrorState
        v-else-if="error && !laporanData"
        :error="error"
        @retry="reload"
      />

      <template v-else-if="laporanData">
        <nav
          v-if="laporanData.laporan.length > 1"
          class="pick"
          aria-labelledby="l-periode"
        >
          <p id="l-periode" class="pick-l">Periode laporan</p>
          <ul class="pick-list">
            <li v-for="(l, i) in laporanData.laporan" :key="l.id">
              <NavLink
                :to="{
                  path: `/skm/${laporanData.tahun}`,
                  query: { laporan: l.id }
                }"
                :current="l.id === aktif.id"
              >
                <AppIcon name="check" size="xs" />{{
                  l.periode ?? `Laporan ${laporanData.laporan.length - i}`
                }}
              </NavLink>
            </li>
          </ul>
        </nav>

        <article
          v-if="aktif"
          :key="aktif.id"
          class="skm is-wide"
          aria-labelledby="h-skm"
        >
          <header class="skm-head">
            <h2 id="h-skm">{{ aktif.judul }}</h2>
            <p v-if="aktif.tanggalTerbit" class="skm-meta">
              <span>
                <AppIcon name="calendar" size="sm" />Terbit
                <time :datetime="aktif.tanggalTerbit">{{
                  formatDate(aktif.tanggalTerbit)
                }}</time>
              </span>
            </p>
          </header>

          <div class="skm-key">
            <div v-if="aktif.ikm !== null || aktif.mutu" class="ikm">
              <div v-if="aktif.ikm !== null" class="card kpi">
                <span class="l">Nilai IKM</span>
                <span class="v num">{{ formatDecimal(aktif.ikm) }}</span>
                <span class="s">dari 100</span>
              </div>
              <div v-if="aktif.mutu" class="card kpi">
                <span class="l">Mutu pelayanan</span>
                <span class="v">{{ aktif.mutu.huruf }}</span>
                <span v-if="aktif.mutu.keterangan" class="s">{{
                  aktif.mutu.keterangan
                }}</span>
              </div>
            </div>
            <a
              v-if="aktif.pdf"
              class="btn btn-primary btn-block"
              :href="unduhPdf"
              target="_blank"
              rel="noopener noreferrer"
            >
              <AppIcon name="download" />Unduh PDF<span class="sr">
                (di tab baru)</span
              >
            </a>
          </div>

          <div class="skm-main">
            <section
              v-if="aktif.ringkasan.length > 0"
              aria-labelledby="h-ringkas"
            >
              <h3 id="h-ringkas">Ringkasan hasil</h3>
              <p v-for="(p, i) in aktif.ringkasan" :key="i">{{ p }}</p>
            </section>

            <section v-if="aktif.gambar" aria-labelledby="h-info">
              <h3 id="h-info">Infografis</h3>
              <figure class="page-figure">
                <template v-if="!gambarGagal">
                  <img
                    :src="gambarUrl"
                    :alt="`Infografis ${aktif.judul}`"
                    loading="lazy"
                    decoding="async"
                    referrerpolicy="no-referrer"
                    @error="gambarGagal = true"
                  />
                  <!-- Infografis berisi tulisan kecil: tautan ke gambar utuh (tab baru) agar bisa diperbesar. -->
                  <figcaption class="page-figure-cap">
                    <a
                      :href="gambarUrl"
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
                  <p>Infografis belum dapat ditampilkan. Coba lagi nanti.</p>
                  <button
                    type="button"
                    class="btn btn-tonal btn-sm"
                    @click="gambarGagal = false"
                  >
                    <AppIcon name="refresh" size="sm" />Coba lagi
                  </button>
                </div>
              </figure>
            </section>

            <PdfPreview
              v-if="aktif.pdf"
              :lampiran="berkasPdf"
              :judul="aktif.judul"
              :alamat="alamatPdf"
              :tingkat="3"
            />
          </div>
        </article>
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useMeta } from 'quasar'
import AppIcon from '@/components/AppIcon.vue'
import ErrorState from '@/components/ErrorState.vue'
import NavLink from '@/components/NavLink.vue'
import PdfPreview from '@/components/PdfPreview.vue'
import SkeletonCards from '@/components/SkeletonCards.vue'
import StateView from '@/components/StateView.vue'
import {
  getSkm,
  getSkmTahun,
  lampiranUrl,
  skmGambarUrl
} from '@/services/api.js'
import { useResource } from '@/composables/useResource.js'
import { formatDate, formatDecimal } from '@/utils/format.js'
import { isValidTahun } from '@/utils/validators.js'

const route = useRoute()
const aktifRute = () => route.name === 'skm'

// Daftar tahun yang punya laporan (terbaru dulu).
const {
  data: daftar,
  error: daftarError,
  reload: muatUlangDaftar
} = useResource(signal => getSkmTahun({ signal }), {
  enabled: aktifRute,
  cacheKey: 'skm:tahun',
  ttlMs: 5 * 60 * 1000
})

const terbaru = computed(() => daftar.value?.[0]?.tahun ?? null)
// Tahun pada alamat (/skm/2025); tanpa tahun: yang terbaru.
const tahunDiminta = computed(() => route.params.tahun || '')
const tahun = computed(() =>
  tahunDiminta.value ? Number(tahunDiminta.value) : terbaru.value
)
const tahunValid = computed(
  () => tahun.value === null || isValidTahun(String(tahun.value))
)

const { data, error, loading, reload } = useResource(
  signal => getSkm(tahun.value, { signal }),
  {
    sources: [tahun],
    enabled: () =>
      aktifRute() && tahun.value !== null && isValidTahun(String(tahun.value)),
    cacheKey: () => `skm:${tahun.value}`,
    ttlMs: 5 * 60 * 1000
  }
)

// Data tahun sebelumnya tetap ada selama tahun lain dimuat: jangan ditampilkan.
const laporanData = computed(() =>
  data.value && data.value.tahun === tahun.value ? data.value : null
)

// Laporan yang tampil: ?laporan=<id dokumen> bila cocok, selain itu yang terbaru.
const aktif = computed(() => {
  const laporan = laporanData.value?.laporan ?? []
  const diminta = route.query.laporan
  const id = Array.isArray(diminta) ? diminta[0] : diminta
  return laporan.find(l => l.id === id) ?? laporan[0] ?? null
})

const unduhPdf = computed(() =>
  aktif.value?.pdf
    ? lampiranUrl(aktif.value.id, aktif.value.pdf.lampiranId)
    : '#'
)
const berkasPdf = computed(() =>
  aktif.value?.pdf
    ? [
        {
          id: aktif.value.pdf.lampiranId,
          nama: aktif.value.pdf.nama || 'Laporan SKM',
          ukuran: null,
          peran: 'utama'
        }
      ]
    : []
)
const alamatPdf = l => lampiranUrl(aktif.value.id, l.id)

const gambarUrl = computed(() =>
  aktif.value?.gambar
    ? skmGambarUrl(laporanData.value.tahun, aktif.value.gambar.lampiranId)
    : ''
)
const gambarGagal = ref(false)
watch(aktif, () => {
  gambarGagal.value = false
})

useMeta(() => ({
  title: tahun.value
    ? `Survei Kepuasan Masyarakat ${tahun.value}`
    : 'Survei Kepuasan Masyarakat'
}))
</script>
