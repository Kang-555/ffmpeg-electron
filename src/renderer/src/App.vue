<script setup>
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import { FEATURES } from './features.js'

const inputPath = ref('')
const outputDir = ref('')
const command = ref('ffmpeg -i "{input}" -c copy "{output}"')
const logText = ref('')
const results = ref([])
const running = ref(false)
const logBox = ref(null)

let unsubscribe = null

function appendLog(text) {
  if (!text) return
  logText.value += text
  nextTick(() => {
    if (logBox.value) logBox.value.scrollTop = logBox.value.scrollHeight
  })
}

function formatSize(bytes) {
  if (!bytes || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
}

function applyFeature(feature) {
  command.value = feature.command
}

async function pickInput() {
  try {
    const picked = await window.api.pickInput()
    if (picked) {
      inputPath.value = picked
    }
  } catch (e) {
    appendLog(`\n[选择失败] ${e.message || e}\n`)
  }
}

async function run() {
  if (!inputPath.value) {
    appendLog('\n[提示] 请先选择输入视频\n')
    return
  }

  running.value = true
  logText.value = ''
  results.value = []

  try {
    const baseline = await window.api.snapshotOutputDir()
    const code = await window.api.runFfmpeg({
      command: command.value,
      inputPath: inputPath.value,
      outputDir: outputDir.value
    })
    appendLog(`\n[结束] 退出码 ${code}\n`)
    results.value = await window.api.listOutputFiles(baseline)
  } catch (e) {
    appendLog(`\n[错误] ${e.message || e}\n`)
  } finally {
    running.value = false
  }
}

function openResult(file) {
  window.api.openFolder(file.path).catch((e) => {
    appendLog(`\n[打开失败] ${e.message || e}\n`)
  })
}

onMounted(async () => {
  try {
    outputDir.value = await window.api.defaultOutputDir()
  } catch (e) {
    appendLog(`\n[初始化失败] ${e.message || e}\n`)
  }

  unsubscribe = window.api.onFfmpegLog((text) => appendLog(text))
})

onUnmounted(() => {
  if (unsubscribe) unsubscribe()
})
</script>

<template>
  <div class="layout">
    <!-- 左栏 -->
    <section class="panel left">
      <div class="group">
        <h3>选择视频</h3>
        <label>输入</label>
        <div class="row">
          <input type="text" :value="inputPath" readonly placeholder="未选择输入视频" />
          <button @click="pickInput">选择...</button>
        </div>
        <label>输出目录</label>
        <div class="row">
          <input type="text" :value="outputDir" readonly placeholder="默认：output" />
        </div>
      </div>
      <div class="group grow">
        <h3>功能选择</h3>
        <div class="feature-list">
          <button v-for="f in FEATURES" :key="f.name" @click="applyFeature(f)">
            {{ f.name }}
          </button>
        </div>
      </div>
    </section>

    <!-- 中栏 -->
    <section class="panel center">
      <div class="group cmd-group">
        <h3>命令</h3>
        <textarea v-model="command"></textarea>
      </div>
      <button class="run-btn" :disabled="running" @click="run">
        {{ running ? '处理中...' : '开始处理' }}
      </button>
      <div class="group log-group">
        <h3>执行输出</h3>
        <div ref="logBox" class="log">{{ logText }}</div>
      </div>
    </section>

    <!-- 右栏 -->
    <section class="panel right">
      <div class="group grow">
        <h3>输出视频结果</h3>
        <div class="results">
          <div
            v-for="f in results"
            :key="f.path"
            class="result-item"
            @dblclick="openResult(f)"
          >
            <div>
              {{ f.name }} <span class="size">({{ formatSize(f.size) }})</span>
            </div>
            <div class="size">{{ f.path }}</div>
          </div>
        </div>
        <p class="hint">双击结果项打开所在文件夹</p>
      </div>
    </section>
  </div>
</template>
