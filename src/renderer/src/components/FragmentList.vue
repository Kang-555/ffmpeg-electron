<script setup>
/**
 * 分片列表：显示序号、支持 ↑↓ 调整顺序、删除单项、清空全部。
 *
 * 纯展示组件 —— 只接收 props、抛事件，不直接调用 window.api，
 * 也不自己改数组。顺序即合并顺序，所以调序能力是核心功能。
 */
const props = defineProps({
  /** 分片绝对路径数组，顺序即合并顺序 */
  items: {
    type: Array,
    required: true
  },
  /** 是否禁用全部操作（运行中禁用，避免边合并边改动） */
  disabled: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['move', 'remove', 'clear', 'pick'])

function onMove(index, delta) {
  if (props.disabled) return
  emit('move', index, delta)
}

function onRemove(index) {
  if (props.disabled) return
  emit('remove', index)
}

function onClear() {
  if (props.disabled) return
  emit('clear')
}

function onPick() {
  if (props.disabled) return
  emit('pick')
}

/** 从绝对路径里取文件名，列表里只显示文件名，完整路径放 title 悬浮提示。 */
function fileNameOf(fullPath) {
  const text = String(fullPath || '')
  return text.slice(Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/')) + 1)
}
</script>

<template>
  <div class="frag-list">
    <label>输入分片（顺序即合并顺序）</label>

    <div class="row">
      <button :disabled="disabled" @click="onPick">选择分片...</button>
      <button v-if="items.length" class="danger" :disabled="disabled" @click="onClear">
        清空
      </button>
    </div>

    <div v-if="items.length" class="file-list">
      <div v-for="(p, i) in items" :key="`${i}-${p}`" class="file-item">
        <span class="idx">{{ i + 1 }}</span>
        <span class="path" :title="p">{{ fileNameOf(p) }}</span>
        <button class="mini" :disabled="disabled || i === 0" title="上移" @click="onMove(i, -1)">
          ↑
        </button>
        <button
          class="mini"
          :disabled="disabled || i === items.length - 1"
          title="下移"
          @click="onMove(i, 1)"
        >
          ↓
        </button>
        <button class="mini danger" :disabled="disabled" title="移除" @click="onRemove(i)">
          ✕
        </button>
      </div>
    </div>

    <p class="hint">
      <template v-if="items.length">按 1→2→3 顺序合并，必要时用 ↑↓ 调整</template>
      <template v-else>还没有分片，点「选择分片...」多选</template>
    </p>
  </div>
</template>
