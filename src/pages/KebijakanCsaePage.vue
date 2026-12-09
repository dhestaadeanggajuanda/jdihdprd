<template>
  <PolicyLayout
    judul="Kebijakan Standar Keselamatan Anak (CSAE)"
    lead="Komitmen aplikasi JDIH DPRD Singkawang untuk mendukung perlindungan anak di ruang digital."
    kebijakan="csae"
    :toc="TOC"
    :daftar="daftar"
    mandiri
  >
    <h2 id="s1">1. Komitmen kami</h2>
    <p
      >Aplikasi JDIH DPRD Singkawang berkomitmen mendukung perlindungan anak di
      ruang digital dan tidak menoleransi segala bentuk pelecehan seksual dan
      eksploitasi terhadap anak-anak (CSAE) maupun materi pelecehan seksual
      terhadap anak-anak (CSAM).</p
    >

    <h2 id="s2">2. Larangan konten dan penyalahgunaan</h2>
    <p
      >Segala bentuk konten, tindakan, atau penyalahgunaan yang berkaitan dengan
      CSAE atau CSAM dilarang keras.</p
    >

    <h2 id="s3">3. Pelaporan masalah keselamatan anak</h2>
    <p
      >Pengguna dapat melaporkan isu atau kekhawatiran terkait keselamatan anak
      melalui kanal kontak resmi yang tersedia, yaitu kontak yang ditunjuk pada
      bagian 5.</p
    >

    <h2 id="s4">4. Kepatuhan hukum dan koordinasi dengan otoritas</h2>
    <p
      >Pengelola mematuhi hukum keselamatan anak yang relevan dan
      berkoordinasi/melaporkan kepada otoritas regional maupun nasional yang
      berwenang sesuai ketentuan.</p
    >

    <h2 id="s5">5. Kontak yang ditunjuk (POC)</h2>
    <p
      >Untuk pertanyaan atau penjelasan terkait kepatuhan standar keselamatan
      anak, hubungi kontak resmi melalui email:</p
    >
    <ul>
      <li v-for="email in KONTAK" :key="email">
        <a :href="`mailto:${email}`">{{ email }}</a>
      </li>
    </ul>
  </PolicyLayout>
</template>

<script setup>
import { useMeta } from 'quasar'
import PolicyLayout from '@/components/PolicyLayout.vue'
import { useProfilDaftar } from '@/composables/useProfilDaftar.js'

const TOC = [
  { id: 's1', label: 'Komitmen kami' },
  { id: 's2', label: 'Larangan konten dan penyalahgunaan' },
  { id: 's3', label: 'Pelaporan masalah keselamatan anak' },
  { id: 's4', label: 'Kepatuhan hukum dan koordinasi dengan otoritas' },
  { id: 's5', label: 'Kontak yang ditunjuk (POC)' }
]

// Kontak resmi dari naskah yang diberikan instansi; ikut diterbitkan di halaman
// ini, jadi bukan isian rahasia dan tidak lewat env.
const KONTAK = [
  'sekretariatdprd@singkawangkota.go.id',
  'dinaskominfosingkawang@gmail.com'
]

const { daftar } = useProfilDaftar()

useMeta({ title: 'Kebijakan Standar Keselamatan Anak (CSAE)' })
</script>
