import { spawn } from 'child_process'
import { promises as fs } from 'fs'
import { basename, dirname, extname, join } from 'path'
import { app, shell, ipcMain, dialog, BrowserWindow } from 'electron'
import { resolveFfmpegPaths } from './ffmpeg-path.js'

/**
 * 解析输出目录。
 * 开发期 → <项目根>/output（对应 Rust 版 target/debug/output 的意图）
 * 打包后 → exe 同级 output（对应 Rust 版 exe_dir/output）
 */
function getOutputDir() {
  if (app.isPackaged) {
    return join(dirname(process.execPath), 'output')
  }
  return join(app.getAppPath(), 'output')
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

/** 列出输出目录里的文件名集合，供差集比对。 */
async function snapshotOutputDir() {
  const dir = getOutputDir()
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true })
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
  // 返回默认输出目录
  ipcMain.handle('default-output-dir', () => {
    return getOutputDir()
  })

  // 执行前快照输出目录文件名
  ipcMain.handle('snapshot-output-dir', async () => {
    return snapshotOutputDir()
  })

  // 列出输出目录中基线之后新增的文件
  ipcMain.handle('list-output-files', async (_event, baseline) => {
    const dir = getOutputDir()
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
        {
          name: '视频文件',
          extensions: ['mp4', 'avi', 'mkv', 'mov', 'flv', 'wmv', 'm4v', 'ts', 'webm']
        },
        { name: '全部文件', extensions: ['*'] }
      ]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths[0]
  })

  // 执行 ffmpeg 命令
  ipcMain.handle('run-ffmpeg', async (event, payload) => {
    const { command, inputPath } = payload || {}

    if (!inputPath) {
      throw new Error('请先选择输入视频')
    }
    try {
      await fs.access(inputPath)
    } catch {
      throw new Error(`输入文件不存在：${inputPath}`)
    }

    const outputDir = getOutputDir()
    await fs.mkdir(outputDir, { recursive: true })

    const stem = basename(inputPath, extname(inputPath)) || 'output'
    const outputBase = join(outputDir, stem)

    const resolved = String(command || '')
      .replaceAll('{input}', inputPath)
      .replaceAll('{output}', outputBase)

    const tokens = splitArgs(resolved)
    if (tokens.length === 0) {
      throw new Error('命令为空')
    }

    // 首个 token 若是 ffmpeg/ffprobe，替换为解析出的绝对路径
    const { ffmpeg, ffprobe, found } = resolveFfmpegPaths()
    let program = tokens[0]
    const nameLower = program.toLowerCase()
    if (nameLower === 'ffmpeg' || nameLower === 'ffmpeg.exe') {
      program = ffmpeg
    } else if (nameLower === 'ffprobe' || nameLower === 'ffprobe.exe') {
      program = ffprobe
    }
    if (!found && program === ffmpeg) {
      throw new Error(`找不到 ffmpeg 可执行文件，已尝试：\n${resolveFfmpegPaths().tried.join('\n')}`)
    }

    const send = (text) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('ffmpeg-log', text)
      }
    }

    send(`$ ${resolved}\n`)

    const child = spawn(program, tokens.slice(1), {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })

    // 真正流式推送：每收到一块数据就发一次，而不是全部结束后才发
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => send(chunk))
    child.stderr.on('data', (chunk) => send(chunk))

    return await new Promise((resolve, reject) => {
      child.on('error', (err) => {
        reject(new Error(`启动失败：${err.message}`))
      })
      child.on('close', (code) => {
        send(`\n[结束] 退出码 ${code}\n`)
        resolve(code === null ? -1 : code)
      })
    })
  })
}
