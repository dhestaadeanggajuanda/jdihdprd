<template>
  <article :class="['card', 'post', { 'no-img': !post.image }]">
    <img
      v-if="post.image"
      :src="post.image.url"
      alt=""
      :width="post.image.width || 104"
      :height="post.image.height || 78"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
    />
    <div class="txt">
      <!-- Sumber ditulis dengan teks dan ikon, bukan hanya warna. -->
      <p class="src-l">
        <span :class="['badge', { 'is-jdih': jdih }]">
          <AppIcon :name="jdih ? 'landmark' : 'globe'" size="xs" />{{
            jdih ? 'JDIH' : 'Media Center'
          }}
        </span>
      </p>
      <h3>
        <!-- JDIH dibuka di dalam aplikasi; Media Center di situsnya (tab baru). -->
        <NavLink v-if="jdih" class="stretched" :to="post.to">
          {{ post.title }}
        </NavLink>
        <a
          v-else
          class="stretched"
          :href="post.link"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ post.title }}
        </a>
      </h3>
      <p v-if="post.excerpt" class="excerpt">{{ post.excerpt }}</p>
      <p class="when">
        <template v-if="post.date">
          <AppIcon name="calendar" size="xs" />
          <time :datetime="post.date">{{ formatDate(post.date) }}</time>
        </template>
        <template v-if="!jdih">
          <span class="sr">, dibuka di situs Media Center</span>
          <AppIcon name="external-link" size="xs" />
        </template>
      </p>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import NavLink from './NavLink.vue'
import { formatDate } from '@/utils/format.js'

// Kartu berita dari dua sumber (services/berita.js). Media Center: gambar dan tautan
// sudah divalidasi ke host Media Center (services/news.js). JDIH: gambar dari API sendiri
// dan tautan rute /berita/:id.
const props = defineProps({
  post: { type: Object, required: true }
})

const jdih = computed(() => props.post.sumber === 'jdih')
</script>
