import { computed, onMounted, onUnmounted, ref } from 'vue'

// 命令模板里输入占位符尚未满足时的提示文本（只出现在命令框，不实际运行）
const INPUT_PENDING = '[请选择输入视频]'

/** 从绝对路径里取文件名（含扩展名）。 */
function baseNameOf(fullPath) {
  const text = String(fullPath || '')
  return text.slice(Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/')) + 1)
}

/** 从绝对路径里取文件名（不含扩展名）。 */
function stemOfFullPath(fullPath) {
  const name = baseNameOf(fullPath)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

/**
 * 应用状态与动作。
 *
 * App.vue 只负责布局与组件拼装，具体逻辑集中在这里；
 * 各面板组件保持「纯展示 + 事件上抛」，不直接碰 window.api。
 *
 * 输入只有一个来源：items（列表）+ activePath（高亮项）。
 * 点功能不再切换输入控件：
 *   - 单文件功能取高亮项（无高亮回退第 1 项）
 *   - 合并功能忽略高亮，按列表 1→N
 */
export function useTaskState() {
  // ---- 输入 ----
  // 统一输入列表：[{ name, path }]，顺序即处理/合并顺序
  const items = ref([])
  // 高亮项的 path。用路径而非索引，调序后高亮能跟着文件走
  const activePath = ref('')
  // 当前功能是否用多文件（只决定命令走 {list} 还是 {input}，不影响控件）
  const multiMode = ref(false)

  // ---- 输出 ----
  // 输出路径（目录）：可写相对路径（相对程序目录）或绝对路径，留空即默认 output
  const outputDir = ref('output')
  // 文件名（不含扩展名）：留空则自动用输入视频名；后缀由命令模板拼
  const filename = ref('')
  // 上次自动填进文件名框的值，用于判断用户是否手改过
  const autoFilledName = ref('')
  // 基准目录（程序目录），用于把相对路径提示成绝对位置
  const baseDir = ref('')

  // ---- 命令与执行 ----
  // 命令框初始为空：不预置占位命令，点功能按钮直接生成具体命令
  const command = ref('')
  const logText = ref('')
  const results = ref([])
  const running = ref(false)

  let unsubscribe = null
  // 最近一次点击的功能：输入变化后若有「待补输入」标记会自动重生成
  let lastFeature = null
  // 上一次自动生成的命令文本。用于区分「用户手改过的命令」与「程序生成的命令」
  let lastGeneratedCommand = ''

  // ---- 派生状态 ----

  /**
   * 单文件功能的目标：高亮项，没有高亮则取第 1 项。
   * 这是「单文件处理谁」的唯一来源，别处不再重复这套判断。
   */
  const inputPath = computed(() => {
    if (!items.value.length) return ''
    const hit = items.value.find((it) => it.path === activePath.value)
    return (hit || items.value[0]).path
  })

  /** 合并功能的目标：整个列表，与高亮无关。 */
  const inputPaths = computed(() => items.value.map((it) => it.path))

  function appendLog(text) {
    if (!text) return
    logText.value += text
  }

  /** 清空日志区。 */
  function clearLog() {
    logText.value = ''
  }

  /** 把当前日志复制到系统剪贴板。 */
  async function copyLog() {
    try {
      await window.api.copyText(logText.value)
      appendLog('\n[提示] 日志已复制到剪贴板\n')
    } catch (e) {
      appendLog(`\n[复制失败] ${e.message || e}\n`)
    }
  }

  /** 合并顺序的第一项：多文件模式下用于 `{input}` 与文件名兜底。 */
  function firstListPath() {
    return inputPaths.value[0] || ''
  }

  /**
   * 输入变化后同步文件名框：为空、或仍是上次自动填的值 → 换成新输入名；
   * 用户已手改过 → 保留用户的输入。
   *
   * 取高亮项（单文件目标）而不是合并顺序第一项：用户在列表里点哪个，
   * 文件名就该跟到哪个，与当前功能是单文件还是合并无关。
   */
  function syncFilenameFromInput() {
    const isAuto = !filename.value || filename.value === autoFilledName.value
    if (!isAuto) return
    const stem = stemOfFullPath(inputPath.value || firstListPath())
    filename.value = stem
    autoFilledName.value = stem
  }

  // ---- 列表操作 ----

  /**
   * 追加一批路径到列表末尾，按 path 去重。
   * 列表原本为空时自动高亮第一项，否则保持原高亮。
   */
  function appendItems(paths) {
    if (!Array.isArray(paths) || !paths.length) return 0

    const existing = new Set(items.value.map((it) => it.path))
    const added = []
    for (const raw of paths) {
      const path = String(raw || '')
      if (!path || existing.has(path)) continue
      existing.add(path)
      added.push({ name: baseNameOf(path), path })
    }
    if (!added.length) return 0

    items.value = [...items.value, ...added]
    if (!activePath.value) activePath.value = items.value[0].path
    return added.length
  }

  function moveItem(index, delta) {
    const target = index + delta
    if (target < 0 || target >= items.value.length) return
    const arr = [...items.value]
    const tmp = arr[index]
    arr[index] = arr[target]
    arr[target] = tmp
    items.value = arr
  }

  /**
   * 移除一项。删掉的正好是高亮项时，高亮让给同位置的下一个
   * （已到末尾就退到最后一个），不会留下指向不存在项的高亮。
   */
  function removeItem(index) {
    const arr = [...items.value]
    const removed = arr[index]
    if (!removed) return

    arr.splice(index, 1)
    items.value = arr

    if (removed.path === activePath.value) {
      if (!arr.length) {
        activePath.value = ''
      } else {
        activePath.value = arr[Math.min(index, arr.length - 1)].path
      }
      syncFilenameFromInput()
      refreshPendingCommand()
    }
  }

  function clearItems() {
    items.value = []
    activePath.value = ''
  }

  function selectItem(item) {
    if (!item || !item.path) return
    activePath.value = item.path
    syncFilenameFromInput()
    refreshPendingCommand()
  }

  // ---- 选择入口：都往同一个列表追加 ----

  /** 「+ 添加文件」：多选视频，追加到列表。 */
  async function pickFiles() {
    try {
      const picked = await window.api.pickInputs()
      if (!picked || !picked.length) return
      const n = appendItems(picked)
      if (!n) {
        appendLog('\n[提示] 选中的文件已在列表里\n')
        return
      }
      syncFilenameFromInput()
      refreshPendingCommand()
    } catch (e) {
      appendLog(`\n[添加失败] ${e.message || e}\n`)
    }
  }

  /** 「文件夹...」：扫描整个文件夹，追加到列表。 */
  async function pickFolder() {
    try {
      const result = await window.api.pickInputDir()
      if (!result) return

      if (result.error) {
        appendLog(`\n[提示] ${result.error}\n`)
        return
      }

      const n = appendItems((result.files || []).map((f) => f.path))
      if (!n) {
        appendLog('\n[提示] 该文件夹的视频已在列表里\n')
        return
      }
      appendLog(`\n[提示] 从「${result.dir}」追加了 ${n} 个视频\n`)
      syncFilenameFromInput()
      refreshPendingCommand()
    } catch (e) {
      appendLog(`\n[选择文件夹失败] ${e.message || e}\n`)
    }
  }

  // ---- 命令生成 ----

  /**
   * 点击功能：命令框直接生成可用命令。
   * {input}、{inputN}、{output} 都在这一瞬间拼成真实路径；
   * 只有 {list}（清单由主进程运行时生成）保留占位。
   */
  async function applyFeature(feature) {
    lastFeature = feature
    multiMode.value = !!feature.multi

    const template = String(feature.command || '')

    // 模板里用到的输入占位符：{input}、{input1}、{input2}…
    const numbered = Array.from(template.matchAll(/\{input(\d+)\}/g)).map((m) => Number(m[1]))
    const maxNumbered = numbered.length ? Math.max(...numbered) : 0

    // 单文件功能用高亮项，多文件功能用整个列表
    const srcs = multiMode.value ? [...inputPaths.value] : inputPath.value ? [inputPath.value] : []

    const needsInput = template.includes('{input}') || maxNumbered > 0
    const ready = !needsInput || (maxNumbered > 0 ? srcs.length >= maxNumbered : srcs.length > 0)

    if (!ready) {
      // 还没选够输入：占位符标记待补，选完自动重生成
      appendLog(
        maxNumbered > 0
          ? `\n[提示] 该功能需要 ${maxNumbered} 个输入视频，请先选够再点功能\n`
          : '\n[提示] 请先选择输入视频，再点功能生成命令\n'
      )
      let pending = template
      pending = pending.replaceAll('{input}', INPUT_PENDING)
      for (const n of numbered) {
        pending = pending.replaceAll(`{input${n}}`, INPUT_PENDING)
      }
      if (pending.includes('{output}')) pending = pending.replaceAll('{output}', INPUT_PENDING)
      command.value = pending
      lastGeneratedCommand = pending
      return
    }

    // 编号占位符先换（{input1}…），再换裸 {input}，避免 {input1} 被 {input} 抢先匹配
    let cmd = template
    for (let n = 1; n <= maxNumbered; n++) {
      cmd = cmd.replaceAll(`{input${n}}`, srcs[n - 1] || '')
    }
    if (cmd.includes('{input}')) cmd = cmd.replaceAll('{input}', srcs[0])

    // {output} 也拼成真实绝对路径（不含扩展名，后缀在模板里）
    if (cmd.includes('{output}')) {
      try {
        const outBase = await window.api.resolveOutputBase(
          outputDir.value,
          filename.value,
          srcs[0] || ''
        )
        cmd = cmd.replaceAll('{output}', outBase)
      } catch (e) {
        appendLog(`\n[输出路径解析失败] ${e.message || e}\n`)
      }
    }

    command.value = cmd
    lastGeneratedCommand = cmd
  }

  /**
   * 输入或文件名变化后重建命令。
   *
   * 只在两种情况下重建：
   *   1. 命令框还顶着 INPUT_PENDING 占位（先点功能、后加输入）
   *   2. 当前命令与「上次自动生成的那条」完全一致
   *
   * 第 2 条是关键：一旦用户手动改过命令框内容，两者不再相等，
   * 就不会被后续的选文件动作覆盖掉。
   */
  function refreshPendingCommand() {
    if (!lastFeature) return

    if (command.value.includes(INPUT_PENDING)) {
      applyFeature(lastFeature)
      return
    }
    // 用户改过命令：不碰
    if (command.value !== lastGeneratedCommand) return

    // 命令没变但输入/文件名变了 → 需要重新拼路径
    applyFeature(lastFeature)
  }

  // 手动改文件名后，不再算自动填的，后续换输入不覆盖
  function onFilenameInput() {
    if (filename.value !== autoFilledName.value) {
      autoFilledName.value = ''
    }
  }

  /**
   * 用户手动编辑命令框。
   * 把 lastGeneratedCommand 同步成改动后的文本，这样后续的选文件动作
   * 不会再把它当成「程序生成的命令」去重写 —— 手改的命令必须保留。
   */
  function onCommandInput(value) {
    command.value = value
    lastGeneratedCommand = value
  }

  function useInputName() {
    const stem = stemOfFullPath(inputPath.value || firstListPath())
    if (!stem) {
      appendLog('\n[提示] 请先选择输入视频\n')
      return
    }
    filename.value = stem
    autoFilledName.value = stem
  }

  async function pickOutputDir() {
    try {
      const picked = await window.api.pickOutputDir(outputDir.value)
      if (!picked) return
      outputDir.value = picked
      persist()
    } catch (e) {
      appendLog(`\n[选择目录失败] ${e.message || e}\n`)
    }
  }

  function persist() {
    // 只记住输出路径，文件名不记录：启动后跟随选中视频自动填
    window.api.saveSettings?.({ outputDir: outputDir.value })
  }

  async function run() {
    if (!items.value.length) {
      appendLog('\n[提示] 请先添加输入\n')
      return
    }
    if (multiMode.value && items.value.length < 2) {
      appendLog('\n[提示] 合并至少需要两个输入\n')
      return
    }

    running.value = true
    logText.value = ''
    results.value = []

    try {
      const dir = outputDir.value
      const baseline = await window.api.snapshotOutputDir(dir)
      const code = await window.api.runFfmpeg({
        command: command.value,
        inputPath: inputPath.value,
        inputPaths: inputPaths.value,
        outputDir: dir,
        filename: filename.value
      })
      // 退出码由主进程在日志里输出（含「清单保留」等上下文），
      // 这里不再重复打印，避免同一条信息出现两次。
      if (typeof code !== 'number') {
        appendLog('\n[结束] 退出码未知\n')
      }
      results.value = await window.api.listOutputFiles(dir, baseline)
      persist()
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
      baseDir.value = await window.api.getBaseDir()
    } catch {
      // 拿不到就不显示提示，不影响功能
    }

    // 回填上次的输出路径；没保存过就保持默认值 output。
    // 文件名不恢复：留空，选了视频自动带出
    try {
      const saved = await window.api.getSettings()
      if (saved && typeof saved.outputDir === 'string' && saved.outputDir) {
        outputDir.value = saved.outputDir
      }
    } catch (e) {
      appendLog(`\n[初始化失败] ${e.message || e}\n`)
    }

    unsubscribe = window.api.onFfmpegLog((text) => appendLog(text))
  })

  onUnmounted(() => {
    if (unsubscribe) unsubscribe()
  })

  return {
    // 状态
    items,
    activePath,
    multiMode,
    // 派生的输入目标（供 run 与命令生成使用；控件不直接用）
    inputPath,
    inputPaths,
    outputDir,
    filename,
    baseDir,
    command,
    logText,
    results,
    running,
    // 列表动作
    pickFiles,
    pickFolder,
    selectItem,
    moveItem,
    removeItem,
    clearItems,
    // 其他动作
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
  }
}