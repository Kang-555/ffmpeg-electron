<script setup>
/**
 * 统一输入列表。
 *
 * 单文件功能与合并功能共用这一份列表 —— 点功能不再切换输入控件：
 *   - 单文件功能（截取截图 / 转码）：取高亮项，没有高亮则取第 1 项
 *   - 合并功能：忽略高亮，按列表 1→N 顺序全部使用
 *
 * 纯展示组件 —— 只接 props、抛事件，不分依赖 window.api，也不自己改数组。
 */
const props = defineProps({
  /** 输入项数组：[{ name, path }]，顺序即处理/合并顺序 */
  items: {
    type: Array,
    required: true
  },
  /** 当前高亮项的路径，单文件功能处理它 */
  activePath: {
    type: String,
    default: ''
  },
  /** 运行中禁用全部操作 */
  disabled: {
    type: Boolean,
    default: false
  },
  /** 当前命令是否需要多文件（只影响提示文案，不影响控件） */
  multiHint: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['pick-files', 'pick-dir', 'move', 'remove', 'clear', 'select'])

function guard(fn) {
  return (...args) => {
    if (props.disabled) return
    fn(...args)
  }
}

const onPickFiles = guard(() => emit('pick-files'))
const onPickDir = guard(() => emit('pick-dir'))
const onClear = guard(() => emit('clear'))
const onSelect = guard((item) => emit('select', item))
const onMove = guard((index, delta) => emit('move', index, delta))
const onRemove = guard((index) => emit('remove', index))

/** 兜底取文件名：items 项可能只给了 path。 */
function nameOf(item) {
  if (item && item.name) return item.name
  const text = String((item && item.path) || '')
  return text.slice(Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/')) + 1)
}

/** 当前单文件功能会处理哪一项：高亮项，否则第 1 项。 */
function activeItem() {
  if (!props.items.length) return null
  return props.items.find((it) => it.path === props.activePath) || props.items[0]
}

function activeLabel() {
  const item = activeItem()
  return item ? nameOf(item) : ''
}
</script>

<template>
  <div class="input-list">
    <div class="row">
      <button :disabled="disabled" title="多选文件，追加到列表末尾" @click="onPickFiles">
        + 添加文件
      </button>
      <button :disabled="disabled" title="扫描整个文件夹并追加" @click="onPickDir">
        文件夹...
      </button>
      <button v-if="items.length" class="danger" :disabled="disabled" @click="onClear">
        清空
      </button>
    </div>

    <div v-if="items.length" class="file-list">
      <div
        v-for="(item, i) in items"
        :key="item.path"
        class="file-item selectable"
        :class="{ active: item.path === activePath }"
        @click="onSelect(item)"
      >
        <span class="idx">{{ i + 1 }}</span>
        <span class="path" :title="item.path">{{ nameOf(item) }}</span>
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
      <template v-if="!items.length">还没有输入，用「+ 添加文件」或「文件夹...」载入</template>
      <template v-else-if="multiHint">
        共 {{ items.length }} 项，合并按 1→{{ items.length }} 顺序，单击高亮不影响合并顺序
      </template>
      <template v-else>共 {{ items.length }} 项，当前处理：{{ activeLabel() }}（单击切换）</template>
    </p>
  </div>
</template>
