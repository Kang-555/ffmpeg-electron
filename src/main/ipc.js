import { spawn } from 'child_process'
import { promises as fs } from 'fs'
import { join } from 'path'
import { shell, ipcMain, dialog, BrowserWindow, clipboard } from 'electron'
import { resolveFfmpegPaths } from './ffmpeg-path.js'
import {
  createRunDir,
  getBaseDir,
  resolveOutputDir,
  sanitizeFilename,
  stemFromInput,
  toCommandPath,
  toConcatEntry
} from './paths.js'
import { readSettings, writeSettings } from './store.js'

/** 弹文件框时统一的视频扩展名列表（单选用 filters，多选也用同一份）。 */
const VIDEO_EXTS = ['mp4', 'avi', 'mkv', 'mov', 'flv', 'wmv', 'm4v', 'ts', 'webm']

/** 校验一批输入文件是否都存在；缺失时抛出带文件名的错误。 */
async function assertAllExist(paths) {
  for (const p of paths) {
    try {
      await fs.access(p)
    } catch {
      throw new Error(`输入文件不存在：${p}`)
    }
  }
}

/**
 * 扫一个目录里的视频文件（不递归），按文件名数字感知排序返回绝对路径。
 * 只取直接子文件，不进子目录：预览列表按用户看到的顺序展示，
 * 递归会让「同一层文件夹」的关系变模糊。
 */
async function scanVideoFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const ext = entry.name.slice(entry.name.lastIndexOf('.')).toLowerCase()
    if (!VIDEO_EXTS.includes(ext.replace(/^\./, ''))) continue
    files.push({ name: entry.name, path: join(dir, entry.name) })
  }

  // 数字感知排序：避免 2/10 排成 10/2
  files.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN', { numeric: true }))
  return files
}

/**
 * 为 concat 生成清单目录与 list.txt，返回 { runDir, listPath }。
 * 清单内容一律写绝对路径：concat 按清单自身目录解析相对项，
 * 而清单在输出目录的时间戳子目录里，与分片不同目录。
 */
async function writeConcatList(outputDir, inputPaths) {
  const runDir = await createRunDir(outputDir)
  const listPath = join(runDir, 'list.txt')
  const content = inputPaths.map((p) => toConcatEntry(p)).join('\n') + '\n'
  // 必须在 spawn 之前写完，否则 ffmpeg 会读到空清单
  await fs.writeFile(listPath, content, 'utf8')
  return { runDir, listPath }
}

/** 清单内容前 N 行，用于日志里直接展示，省得用户去翻文件。 */
function previewListContent(inputPaths, max = 20) {
  const lines = inputPaths.slice(0, max).map((p) => toConcatEntry(p))
  if (inputPaths.length > max) lines.push(`... 共 ${inputPaths.length} 条`)
  return lines.join('\n')
}

/**
 * 把命令行字符串切成参数数组（对应 Rust 版的 shell_words::split）。
 * 支持双引号、单引号，引号内的空格不切分。
 */
function splitArgs(input) {
  const args = []
  let current = ''
  let quote = null
  let hasToken = false

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]

    if (quote) {
      if (ch === quote) {
        quote = null
      } else if (ch === '\\' && quote === '"' && i + 1 < input.length) {
        // POSIX 双引号内，反斜杠只对 $ ` " \ 和换行有转义作用；
        // 其余情况保留反斜杠本身，否则 Windows 路径 D:\a\b 会被吃掉
        const next = input[i + 1]
        if (next === '"' || next === '\\' || next === '$' || next === '`') {
          current += input[++i]
        } else {
          current += ch
        }
      } else {
        current += ch
      }
      continue
    }

    if (ch === '"' || ch === "'") {
      quote = ch
      hasToken = true
      continue
    }

    if (ch === '\\' && i + 1 < input.length) {
      const next = input[i + 1]
      // Windows 路径里的反斜杠后面不跟空白/引号时保留原样
      if (next === '"' || next === "'" || next === '\\' || /\s/.test(next)) {
        current += input[++i]
        hasToken = true
        continue
      }
      current += ch
      hasToken = true
      continue
    }

    if (/\s/.test(ch)) {
      if (hasToken || current.length > 0) {
        args.push(current)
        current = ''
        hasToken = false
      }
      continue
    }

    current += ch
    hasToken = true
  }

  if (hasToken || current.length > 0) {
    args.push(current)
  }

  return args
}

/** 列出指定目录里的文件名集合，供差集比对。目录解析失败或读不了时返回空数组。 */
async function snapshotOutputDir(rawDir) {
  try {
    const entries = await fs.readdir(resolveOutputDir(rawDir), { withFileTypes: true })
    return entries.filter((e) => e.isFile()).map((e) => e.name)
  } catch {
    return []
  }
}

/**
 * 注册全部 IPC handler。
 * 必须在 app ready 之后调用。
 */
export function registerIpcHandlers() {
  // 返回默认输出目录（绝对路径）。参数可带上次保存的相对路径，用于回显
  ipcMain.handle('default-output-dir', (_event, rawDir) => {
    return resolveOutputDir(rawDir)
  })

  // 把「输出路径 / 文件名 / 输入视频」解析成输出基础路径（不含扩展名）。
  // 渲染层点功能时用它直接填掉 {output}，让命令框显示完整命令；
  // 解析规则与 run-ffmpeg 完全一致，保证预览即执行结果。
  ipcMain.handle('resolve-output-base', (_event, rawDir, filename, inputPath) => {
    const outputDir = resolveOutputDir(rawDir)
    const safeName = sanitizeFilename(filename)
    const stem = safeName || stemFromInput(inputPath) || 'output'
    return join(outputDir, stem).replace(/\\/g, '/')
  })

  // 执行前快照输出目录文件名
  ipcMain.handle('snapshot-output-dir', async (_event, rawDir) => {
    return snapshotOutputDir(rawDir)
  })

  // 列出输出目录中基线之后新增的文件
  ipcMain.handle('list-output-files', async (_event, rawDir, baseline) => {
    const dir = resolveOutputDir(rawDir)
    const base = new Set(Array.isArray(baseline) ? baseline : [])
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return []
    }

    const result = []
    for (const entry of entries) {
      if (!entry.isFile()) continue
      if (base.has(entry.name)) continue
      const full = join(dir, entry.name)
      let size = 0
      try {
        size = (await fs.stat(full)).size
      } catch {
        size = 0
      }
      result.push({ name: entry.name, size, path: full })
    }

    result.sort((a, b) => a.name.localeCompare(b.name))
    return result
  })

  // 基准目录：相对路径以它为基准，也作为 ffmpeg 的工作目录
  ipcMain.handle('get-base-dir', () => {
    return getBaseDir()
  })

  // 复制文本到系统剪贴板。走主进程 clipboard 模块：
  // file:// 页面里 navigator.clipboard 受安全上下文限制不可用
  ipcMain.handle('copy-text', (_event, text) => {
    clipboard.writeText(String(text ?? ''))
  })

  // 读写上次的输出路径 / 文件名
  ipcMain.handle('get-settings', async () => {
    return readSettings()
  })

  ipcMain.handle('save-settings', async (_event, payload) => {
    return writeSettings(payload)
  })

  // 弹出目录选择框，返回绝对路径或 null
  ipcMain.handle('pick-output-dir', async (event, currentDir) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = await dialog.showOpenDialog(win, {
      title: '选择输出目录',
      // 把当前目录作为对话框的起始位置，用户不用从盘符重新点起
      defaultPath: currentDir ? resolveOutputDir(currentDir) : undefined,
      properties: ['openDirectory', 'createDirectory']
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths[0]
  })

  // 在资源管理器中显示并选中该文件
  ipcMain.handle('open-folder', async (_event, targetPath) => {
    if (!targetPath || typeof targetPath !== 'string') {
      throw new Error('路径为空')
    }
    shell.showItemInFolder(targetPath)
  })

  // 弹出文件选择框，返回选中路径或 null
  ipcMain.handle('pick-input', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = await dialog.showOpenDialog(win, {
      title: '选择视频文件',
      properties: ['openFile'],
      filters: [
        { name: '视频文件', extensions: VIDEO_EXTS },
        { name: '全部文件', extensions: ['*'] }
      ]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths[0]
  })

  // 多选分片：返回路径数组（保持用户在对话框里的勾选顺序），取消返回 null
  ipcMain.handle('pick-inputs', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = await dialog.showOpenDialog(win, {
      title: '选择要合并的分片（可多选）',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: '视频分片', extensions: VIDEO_EXTS },
        { name: '全部文件', extensions: ['*'] }
      ]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths
  })

  // 选文件夹并扫描其中的视频，用于「选择视频」下方的预览列表。
  // 返回 { dir, files: [{name, path}] }；取消返回 null
  ipcMain.handle('pick-input-dir', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const picked = await dialog.showOpenDialog(win, {
      title: '选择视频所在文件夹',
      properties: ['openDirectory']
    })

    if (picked.canceled || picked.filePaths.length === 0) {
      return null
    }

    const dir = picked.filePaths[0]
    try {
      const files = await scanVideoFiles(dir)
      if (!files.length) {
        return { dir, files: [], error: '该文件夹里没有可识别的视频文件' }
      }
      return { dir, files }
    } catch (err) {
      return { dir, files: [], error: `读取文件夹失败：${err.message || err}` }
    }
  })

  // 执行 ffmpeg 命令
  ipcMain.handle('run-ffmpeg', async (event, payload) => {
    const {
      command,
      inputPath,
      inputPaths,
      outputDir: rawOutputDir,
      filename
    } = payload || {}

    // 多文件模式：命令里用了 {list}（concat 清单）或 {inputN}（多输入模板）
    // 才启用 inputPaths，否则保持单文件路径的旧行为不变
    const rawCommand = String(command || '')
    const useList = rawCommand.includes('{list}')
    // 模板里出现的编号输入占位 {input1}、{input2}… 所需的最小编号
    const numberedMatches = Array.from(rawCommand.matchAll(/\{input(\d+)\}/g)).map((m) =>
      Number(m[1])
    )
    const maxNumbered = numberedMatches.length ? Math.max(...numberedMatches) : 0
    const useNumberedInputs = maxNumbered > 0
    const useMultiInputs = useList || useNumberedInputs

    let files
    if (useMultiInputs) {
      files = Array.isArray(inputPaths)
        ? inputPaths.filter((p) => typeof p === 'string' && p.trim())
        : []
    } else {
      files = inputPath ? [inputPath] : []
    }

    if (files.length === 0) {
      throw new Error(useMultiInputs ? '请先选择要处理的多个视频' : '请先选择输入视频')
    }
    // 合并（list）至少要两个分片；多输入模板至少要满足最大的 {inputN}
    if (useList && files.length < 2) {
      throw new Error('合并至少需要两个分片')
    }
    if (useNumberedInputs && files.length < maxNumbered) {
      throw new Error(`该功能需要至少 ${maxNumbered} 个输入视频，当前只有 ${files.length} 个`)
    }
    await assertAllExist(files)

    // 输出路径：可相对（以 baseDir 解析）可绝对；留空 → baseDir/output
    const outputDir = resolveOutputDir(rawOutputDir)

    // 无条件建目录。
    // 注意：不能用「命令里是否含 {output}」判断 —— 渲染层点功能按钮时
    // 已经把 {output} 替换成真实路径了，传到这里的命令里早就没有占位符，
    // 那样判断会导致写文件的命令因目录不存在而失败（Could not open file）。
    // 纯查询命令（如 ffprobe）多建一个空 output 目录是无害的。
    await fs.mkdir(outputDir, { recursive: true })

    // 文件名：清洗后为空则回退到第一段（单文件即输入本身）的文件名
    const safeName = sanitizeFilename(filename)
    const stem = safeName || stemFromInput(files[0]) || 'output'
    // 注入命令行的 {output} 始终是绝对路径，ffmpeg 一定写对位置；
    // 扩展名不在这里拼，由功能模板的 "{output}.mp4" 负责
    const outputBase = join(outputDir, stem)

    // 多文件模式：先生成 list.txt，再把「命令行里好读的路径」注入 {list}
    let runDir = ''
    let listArg = ''
    let resolved = ''
    let tokens = []
    let program = ''

    try {
      if (useList) {
        const written = await writeConcatList(outputDir, files)
        runDir = written.runDir
        listArg = toCommandPath(written.listPath)
      }

      resolved = rawCommand
        .replaceAll('{input}', files[0])
        .replaceAll('{list}', listArg)
        .replaceAll('{output}', outputBase)

      // 编号输入 {inputN} → 第 N 段文件路径。惰性匹配保证 {input1} 等
      // 不会被上面的 {input} 替换波及，也保证用不到的高编号不需要存在
      for (let n = maxNumbered; n >= 1; n--) {
        resolved = resolved.replaceAll(`{input${n}}`, files[n - 1] || '')
      }

      tokens = splitArgs(resolved)
      if (tokens.length === 0) {
        throw new Error('命令为空')
      }

      // 首个 token 若是 ffmpeg/ffprobe，替换为解析出的绝对路径
      const paths = resolveFfmpegPaths()
      program = tokens[0]
      const nameLower = program.toLowerCase()
      if (nameLower === 'ffmpeg' || nameLower === 'ffmpeg.exe') {
        program = paths.ffmpeg
      } else if (nameLower === 'ffprobe' || nameLower === 'ffprobe.exe') {
        program = paths.ffprobe
      }
      if (!paths.found && program === paths.ffmpeg) {
        throw new Error(`找不到 ffmpeg 可执行文件，已尝试：\n${paths.tried.join('\n')}`)
      }
    } catch (err) {
      // 清单已建但命令没跑起来：别把空的时间戳目录留在输出路径里
      if (runDir) {
        try {
          await fs.rm(runDir, { recursive: true, force: true })
        } catch {
          // 清不掉也不掩盖原始错误
        }
      }
      throw err
    }

    const send = (text) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('ffmpeg-log', text)
      }
    }

    if (useList) {
      send(`[清单] ${runDir}（${files.length} 个分片）\n`)
      send(previewListContent(files) + '\n\n')
    }
    send(`$ ${resolved}\n`)

    // cwd 固定为 baseDir：用户在命令里手写相对路径（日志、字幕字体等）
    // 也能按程序目录解析，不会随启动方式漂移
    const child = spawn(program, tokens.slice(1), {
      cwd: getBaseDir(),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })

    // 真正流式推送：每收到一块数据就发一次，而不是全部结束后才发
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => send(chunk))
    child.stderr.on('data', (chunk) => send(chunk))

    return await new Promise((resolve, reject) => {
      child.on('error', async (err) => {
        // 进程根本没起来（如程序被删了）：清单没有复现价值，顺手清掉
        if (runDir) {
          try {
            await fs.rm(runDir, { recursive: true, force: true })
          } catch {
            // 清不掉不掩盖原始错误
          }
        }
        reject(new Error(`启动失败：${err.message}`))
      })
      child.on('close', async (code) => {
        // Windows 上进程被信号终止时，Node 拿到的是无符号大数（如 4294967294
        // 对应 -2 = 被 Ctrl+C 中断）。超过 2^31 的值按有符号解释，日志更好读。
        let exitCode = code === null ? -1 : code
        if (exitCode > 2147483647) exitCode -= 4294967296

        if (useList && runDir) {
          if (exitCode === 0) {
            // 成功：连清单带时间戳目录一起删掉
            try {
              await fs.rm(runDir, { recursive: true, force: true })
            } catch {
              // 删不掉不算失败，最多留个空目录
            }
          } else {
            // 失败：保留整份清单，日志里给出路径，方便手动复现
            send(`\n[清单保留] ${runDir}\n`)
            send('[提示] 可进入该目录手动执行上面的命令排查问题\n')
          }
        }

        send(`\n[结束] 退出码 ${exitCode}\n`)
        resolve(exitCode)
      })
    })
  })
}