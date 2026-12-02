<script setup>
import { onMounted, ref } from 'vue'

// 原地移植自 LaVendergong/SpaceWarH5Game 的单文件 H5 游戏，
// 用 iframe 隔离加载，避免游戏自身的全局样式与键盘监听污染工具箱。
const gameSrc = `${import.meta.env.BASE_URL}games/spacewar.html`
const frameEl = ref(null)

onMounted(() => {
  // 自动聚焦，让方向键 / 空格直接控制飞船
  frameEl.value?.contentWindow?.focus?.()
})
</script>

<template>
  <div class="spacewar">
    <iframe
      ref="frameEl"
      class="frame"
      :src="gameSrc"
      title="太空战机"
      allow="autoplay"
    />
  </div>
</template>

<style scoped>
.spacewar {
  height: 100%;
  width: 100%;
  min-height: 0;
  display: flex;
  background: #0a0a2a;
  border-radius: 10px;
  overflow: hidden;
}
.frame {
  flex: 1;
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
}
</style>
