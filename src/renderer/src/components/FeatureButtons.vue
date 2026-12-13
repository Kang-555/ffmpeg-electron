<script setup>
/**
 * 功能按钮列表：按 features.js 注册表自动生成，点击即选中该功能。
 * 纯展示组件，选中后的命令生成逻辑在父级。
 */
defineProps({
  /** 功能注册表（features.js 的 FEATURES） */
  features: {
    type: Array,
    required: true
  },
  /** 当前选中的功能名，用于高亮 */
  activeName: {
    type: String,
    default: ''
  },
  /** 运行中禁用 */
  disabled: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['select'])
</script>

<template>
  <div class="feature-list">
    <button
      v-for="f in features"
      :key="f.name"
      :class="{ active: f.name === activeName, multi: f.multi }"
      :disabled="disabled"
      @click="emit('select', f)"
    >
      {{ f.name }}
      <span v-if="f.multi" class="tag">多文件</span>
    </button>
  </div>
</template>
