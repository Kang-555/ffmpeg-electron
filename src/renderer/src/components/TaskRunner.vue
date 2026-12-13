<script setup>
  import { nextTick, ref, watch } from 'vue'

  /**
   * 命令输入框 + 开始处理按钮 + 实时日志。
   * 日志自动滚到底部；命令可由父级随时替换（点功能按钮时）。
   */
  const props = defineProps({
    /** 当前命令文本 */
    command: {
      type: String,
      default: ''
    },
    /** 日志文本 */
    log: {
      type: String,
      default: ''
    },
    /** 正在处理：按钮禁用并改文案 */
    running: {
      type: Boolean,
      default: false
    }
  })

  const emit = defineEmits(['command-change', 'run', 'copy-log', 'clear-log'])

  const logBox = ref(null)

  // 日志一变就滚到底，避免用户手动拖到底部才能看最新输出
  watch(
    () => props.log,
    () => {
      nextTick(() => {
        if (logBox.value) logBox.value.scrollTop = logBox.value.scrollHeight
      })
    }
  )
</script>

<template>
  <div class="task-runner">
    <div class="group cmd-group">
      <h3>命令</h3>
      <textarea :value="command" :disabled="running" @input="emit('command-change', $event.target.value)"></textarea>
    </div>

    <button class="run-btn" :disabled="running" @click="emit('run')">
      {{ running ? '处理中...' : '开始处理' }}
    </button>

    <div class="group log-group">
      <div class="log-head">
        <h3>执行输出</h3>
        <div class="log-actions">
          <button class="mini" :disabled="!log" title="复制全部日志到剪贴板" @click="emit('copy-log')">
            复制日志
          </button>
          <button class="mini danger" :disabled="!log" title="清空日志" @click="emit('clear-log')">
            清空日志
          </button>
        </div>
      </div>
      <div ref="logBox" class="log">{{ log }}</div>
    </div>
  </div>
</template>