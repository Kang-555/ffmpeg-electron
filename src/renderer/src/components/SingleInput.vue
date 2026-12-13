<script setup>
/**
 * 单个视频输入：只读显示已选路径 + 「选择...」按钮。
 * 纯展示组件，路径与实际选择动作都由父级负责。
 */
defineProps({
  /** 已选视频的绝对路径，空串表示未选 */
  modelValue: {
    type: String,
    default: ''
  },
  /** 运行中禁用选择按钮 */
  disabled: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['pick'])
</script>

<template>
  <div class="single-input">
    <label>输入</label>
    <div class="row">
      <input
        type="text"
        :value="modelValue"
        readonly
        :title="modelValue"
        placeholder="未选择输入视频"
      />
      <button :disabled="disabled" @click="emit('pick')">选择...</button>
    </div>
  </div>
</template>
