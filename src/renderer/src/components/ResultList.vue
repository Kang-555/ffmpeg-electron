<script setup>
import { formatSize } from '../utils/format.js'

/**
 * 输出结果列表：显示文件名、体积、完整路径，双击打开所在文件夹。
 * 纯展示组件，打开动作由父级处理。
 */
defineProps({
  /** 结果文件数组：[{ name, size, path }] */
  items: {
    type: Array,
    required: true
  }
})

const emit = defineEmits(['open'])
</script>

<template>
  <div class="result-panel">
    <div class="results">
      <div
        v-for="f in items"
        :key="f.path"
        class="result-item"
        :title="f.path"
        @dblclick="emit('open', f)"
      >
        <div>
          {{ f.name }} <span class="size">({{ formatSize(f.size) }})</span>
        </div>
        <div class="size">{{ f.path }}</div>
      </div>
      <p v-if="!items.length" class="hint">还没有输出，处理完成后结果会出现在这里</p>
    </div>
    <p class="hint">双击结果项打开所在文件夹</p>
  </div>
</template>
