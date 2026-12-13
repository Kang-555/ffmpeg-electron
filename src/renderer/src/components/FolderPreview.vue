<script setup>
/**
 * 文件夹视频预览列表。
 *
 * 选了文件夹才会出现：列出该文件夹下的视频文件，顺序即播放/合并顺序，
 * 支持 ↑↓ 调序、✕ 移除单个、点击某项设为当前输入。
 *
 * 纯展示组件 —— 只接 props、抛事件。
 */
const props = defineProps({
  /** 文件夹绝对路径，空串表示还没选文件夹 */
  dir: {
    type: String,
    default: ''
  },
  /** 视频项数组：[{ name, path }] */
  items: {
    type: Array,
    required: true
  },
  /** 当前选中的视频路径，用于高亮 */
  activePath: {
    type: String,
    default: ''
  },
  /** 运行中禁用 */
  disabled: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['pick-dir', 'move', 'remove', 'select', 'clear'])

function onMove(index, delta) {
  if (props.disabled) return
  emit('move', index, delta)
}

function onRemove(index) {
  if (props.disabled) return
  emit('remove', index)
}

function onSelect(item) {
  if (props.disabled) return
  emit('select', item)
}

function dirName(fullPath) {
  const text = String(fullPath || '')
  return text.slice(Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/')) + 1) || text
}
</script>

<template>
  <div class="preview-list">
    <label>文件夹预览</label>

    <div class="row">
      <button :disabled="disabled" @click="emit('pick-dir')">选择文件夹...</button>
      <button v-if="items.length" class="danger" :disabled="disabled" @click="emit('clear')">
        清空
      </button>
    </div>

    <p v-if="dir" class="hint" :title="dir">来自：{{ dirName(dir) }}（{{ items.length }} 个视频）</p>

    <div v-if="items.length" class="file-list">
      <div
        v-for="(item, i) in items"
        :key="`${i}-${item.path}`"
        class="file-item preview-item"
        :class="{ active: item.path === activePath }"
        @click="onSelect(item)"
      >
        <span class="idx">{{ i + 1 }}</span>
        <span class="path" :title="item.path">{{ item.name }}</span>
        <button class="mini" :disabled="disabled || i === 0" title="上移" @click.stop="onMove(i, -1)">
          ↑
        </button>
        <button
          class="mini"
          :disabled="disabled || i === items.length - 1"
          title="下移"
          @click.stop="onMove(i, 1)"
        >
          ↓
        </button>
        <button class="mini danger" :disabled="disabled" title="移除" @click.stop="onRemove(i)">
          ✕
        </button>
      </div>
    </div>

    <p class="hint">
      <template v-if="items.length">单击某项设为当前输入，顺序即处理顺序</template>
      <template v-else>还没有视频，点「选择文件夹...」载入</template>
    </p>
  </div>
</template>
