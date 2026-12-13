<script setup>
/**
 * 输出设置：输出路径（相对/绝对）+ 文件名（不含扩展名）。
 * 纯展示组件，取值通过 v-model 双向绑定，选择目录/取视频名由父级处理。
 */
defineProps({
  /** 输出路径（目录），可相对可绝对 */
  outputDir: {
    type: String,
    default: ''
  },
  /** 文件名，不含扩展名 */
  filename: {
    type: String,
    default: ''
  },
  /** 基准目录，用于提示相对路径实际落到哪里 */
  baseDir: {
    type: String,
    default: ''
  },
  /** 文件名框的占位提示（多文件模式下措辞不同） */
  filenamePlaceholder: {
    type: String,
    default: '留空则与输入视频同名'
  },
  /** 运行中禁用 */
  disabled: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['dir-change', 'filename-change', 'pick-dir', 'use-input-name', 'persist'])
</script>

<template>
  <div class="output-settings">
    <label>输出路径</label>
    <div class="row">
      <input
        :value="outputDir"
        type="text"
        placeholder="output（相对程序目录），也可填 D:\导出"
        :disabled="disabled"
        @input="emit('dir-change', $event.target.value)"
        @blur="emit('persist')"
      />
      <button :disabled="disabled" @click="emit('pick-dir')">选择...</button>
    </div>
    <p class="hint">相对路径以程序目录为基准{{ baseDir ? `：${baseDir}` : '' }}</p>

    <label>文件名</label>
    <div class="row">
      <input
        :value="filename"
        type="text"
        :placeholder="filenamePlaceholder"
        :disabled="disabled"
        @input="emit('filename-change', $event.target.value)"
        @blur="emit('persist')"
      />
      <button :disabled="disabled" @click="emit('use-input-name')">用视频名</button>
    </div>
    <p class="hint">不含扩展名，后缀由命令模板决定</p>
  </div>
</template>
