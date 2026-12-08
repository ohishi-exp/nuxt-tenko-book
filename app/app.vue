<script setup lang="ts">
useHead({
  htmlAttrs: { lang: 'ja' },
  title: '点呼簿',
})
</script>

<template>
  <UApp>
    <NuxtPwaManifest />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
