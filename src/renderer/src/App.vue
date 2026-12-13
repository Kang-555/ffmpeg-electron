<script setup>
  /**
   * 应用外壳：只负责三栏布局与组件拼装。
   * 状态与动作集中在 composables/useTaskState.js，
   * 各面板组件保持纯展示 + 事件上抛，不直接碰 window.api。
   */
  import { ref } from 'vue'
  import { FEATURES } from './features.js'
  import { useTaskState } from './composables/useTaskState.js'
  import InputList from './components/InputList.vue'
  import OutputSettings from './components/OutputSettings.vue'
  import FeatureButtons from './components/FeatureButtons.vue'
  import TaskRunner from './components/TaskRunner.vue'
  import ResultList from './components/ResultList.vue'

  const {
    items,
    activePath,
    multiMode,
    outputDir,
    filename,
    baseDir,
    command,
    logText,
    results,
    running,
    pickFiles,
    pickFolder,
    selectItem,
    moveItem,
    removeItem,
    clearItems,
    applyFeature,
    onFilenameInput,
    onCommandInput,
    useInputName,
    clearLog,
    copyLog,
    pickOutputDir,
    persist,
    run,
    openResult
  } = useTaskState()

  // 当前选中功能名，仅用于按钮高亮
  const activeFeature = ref('')

  function onSelectFeature(feature) {
    activeFeature.value = feature.name
    applyFeature(feature)
  }

  // 文件名改动要走状态层，那里会记录「用户已手改」，换输入时不再覆盖
  function onFilenameChange(value) {
    filename.value = value
    onFilenameInput()
  }
</script>

<template>
  <div class="layout">
    <!-- 左栏：输入列表 + 功能选择 -->
    <section class="panel left">
      <div class="group">
        <h3>输入</h3>

        <InputList :items="items" :active-path="activePath" :disabled="running" :multi-hint="multiMode"
          @pick-files="pickFiles" @pick-dir="pickFolder" @select="selectItem" @move="moveItem" @remove="removeItem"
          @clear="clearItems" />
      </div>

      <div class="group grow">
        <h3>功能选择</h3>
        <FeatureButtons :features="FEATURES" :active-name="activeFeature" :disabled="running"
          @select="onSelectFeature" />
      </div>
    </section>

    <!-- 中栏：命令 + 执行 + 日志 -->
    <section class="panel center">
      <TaskRunner :command="command" :log="logText" :running="running" @command-change="onCommandInput" @run="run"
        @copy-log="copyLog" @clear-log="clearLog" />
    </section>

    <!-- 右栏：上半 输出设置，下半 输出结果 -->
    <section class="panel right">
      <div class="group">
        <h3>输出设置</h3>
        <OutputSettings :output-dir="outputDir" :filename="filename" :base-dir="baseDir"
          :filename-placeholder="'留空则与当前输入同名'" :disabled="running" @dir-change="outputDir = $event"
          @filename-change="onFilenameChange" @pick-dir="pickOutputDir" @use-input-name="useInputName"
          @persist="persist" />
      </div>

      <div class="group grow">
        <h3>输出视频结果</h3>
        <ResultList :items="results" @open="openResult" />
      </div>
    </section>
  </div>
</template>