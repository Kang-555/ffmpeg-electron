import { promises as fs } from 'fs'
import { dirname, isAbsolute, join, relative, resolve } from 'path'
import { app } from 'electron'

/**
 * 默认输出目录的目录名（相对 baseDir）。
 * 用户把「输出路径」留空时用它。
 */
export const DEFAULT_OUTPUT_DIR = 'output'

/**
 * 基准目录 —— 所有相对路径都以它为基准解析。
 *
 *   开发期（npm run dev）→ <项目根>（ffmpeg-electron/）
 *   打包后（免安装文件夹）→ 主 exe 同级（win-unpacked/）
 *
 * 固定用「程序目录」而不是进程 CWD：CWD 会随启动方式变化
 * （双击 exe、从终端 cd 到别处再启动、从快捷方式启动都不同），
 * 而程序目录在三者下一致，相对路径的行为才可预期。
 */
export function getBaseDir() {
  // 打包后 process.execPath 就是主 exe，其目录即程序目录
  return app.isPackaged ? dirname(process.execPath) : app.getAppPath()
}

/**
 * 把用户填的「输出路径」解析成绝对路径。
 *
 *   ''            → <baseDir>/output
 *   'output'      → <baseDir>/output
 *   '导出/2024'    → <baseDir>/导出/2024
 *   'D:\导出'      → D:\导出（绝对路径原样使用）
 */
export function resolveOutputDir(raw) {
  const trimmed = String(raw == null ? '' : raw).trim()
  if (!trimmed) return join(getBaseDir(), DEFAULT_OUTPUT_DIR)
  if (isAbsolute(trimmed)) return resolve(trimmed)
  return resolve(getBaseDir(), trimmed)
}

/**
 * 清洗用户填的文件名，只保留安全字符。
 *
 * 去掉 Windows 非法字符 \ / : * ? " < > | 与换行制表符，
 * 去掉首尾空白和结尾的点（Windows 不允许文件名以点结尾），
 * 并兜住 '.' 与 '..' 这类会变成路径穿越的名字。
 *
 * 返回空串表示「用户没填有效名字」，调用方应回退到视频名。
 */
export function sanitizeFilename(name) {
  const cleaned = String(name == null ? '' : name)
    // Windows 文件名非法字符
    .replace(/[\\/:*?"<>|]/g, '')
    // 控制字符（含 \r \n \t）
    .replace(/[\u0000-\u001f]/g, '')
    // 首尾空白
    .trim()
    // 结尾的点与空格 Windows 不允许
    .replace(/[. ]+$/, '')

  // '.' 和 '..' 会被当成目录引用，不能做文件名
  if (cleaned === '.' || cleaned === '..') return ''

  return cleaned
}

/**
 * 从输入视频的绝对路径推出默认文件名（不含扩展名）。
 * 例：D:\a\我的视频.mp4 → 我的视频
 */
export function stemFromInput(inputPath) {
  const text = String(inputPath || '')
  const fileName = text.slice(Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/')) + 1)
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? fileName.slice(0, dot) : fileName
}

/**
 * 生成一次合并运行专用的清单目录名。
 * 秒级时间戳，一般人手速撞不上；真撞了就退到毫秒再试一次。
 */
function timestampName(date) {
  const p = (n, w = 2) => String(n).padStart(w, '0')
  return (
    `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}` +
    `-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
  )
}

function timestampNameMs(date) {
  const p = (n, w = 2) => String(n).padStart(w, '0')
  return `${timestampName(date)}-${p(date.getMilliseconds(), 3)}`
}

/**
 * 在输出目录下新建一个时间戳子目录，返回其绝对路径。
 *
 *   <输出路径>\20261213-153045
 *
 * 目录已存在时（同一秒内连点两次）退到毫秒命名；毫秒名也撞了就
 * 追加序号。这里只负责建目录，不碰 list.txt。
 *
 * @param {string} outputDir 已解析的绝对输出目录
 * @returns {Promise<string>} 新建目录的绝对路径
 */
export async function createRunDir(outputDir) {
  const now = new Date()
  const names = [timestampName(now), timestampNameMs(now)]
  for (let i = 2; i < 20; i++) names.push(`${timestampNameMs(now)}-${i}`)

  for (const name of names) {
    const candidate = join(outputDir, name)
    try {
      // recursive:false —— 已存在时抛 EEXIST，据此换下一个名字
      await fs.mkdir(candidate)
      return candidate
    } catch (err) {
      if (err && err.code === 'EEXIST') continue
      throw err
    }
  }

  // 20 次都撞上的情况实际不会发生，兜底给个带随机数的名字
  const fallback = join(outputDir, `${timestampNameMs(now)}-${Math.random().toString(36).slice(2, 8)}`)
  await fs.mkdir(fallback)
  return fallback
}

/**
 * 把清单里的一条分片路径转成 ffmpeg concat 文件里的写法。
 *
 * 规则（三条都必须）： 
 *   1. 反斜杠换正斜杠 —— Windows 路径里的 \ 在清单里会被当转义符吃掉
 *   2. 单引号转义成 '\'' —— 引号是 file 指令的定界符，不转义会被截断
 *   3. 写成 file '...'，每行一条
 *
 * 注意路径本身必须已经是绝对路径：concat 按清单文件自己所在目录
 * 解析相对项，而清单放在输出目录的时间戳子目录里，与分片不同目录。
 */
export function toConcatEntry(filePath) {
  const normalized = String(filePath || '')
    .replace(/\\/g, '/')
    // ffmpeg 的 file 指令用单引号定界，内部单引号要写成 '\''
    .replace(/'/g, "'\\''")
  return `file '${normalized}'`
}

/**
 * 把清单文件路径转成命令行里好读的形态。
 *
 *   - 与程序目录同盘 → 相对路径（output/20261213-153045/list.txt，
 *     若输出目录在程序目录外则是 ../../导出/... 形态，仍然正确）
 *   - 跨盘（D: → E:）→ path.relative 只会返回绝对路径，原样使用
 *
 * 反斜杠统一换成正斜杠，避免命令行里出现转义歧义。
 */
export function toCommandPath(absPath, baseDir = getBaseDir()) {
  const rel = relative(baseDir, absPath)
  // 同盘时 relative() 给相对路径（可能带 ..），跨盘时它直接返回绝对路径
  const useRel = rel && !isAbsolute(rel)
  const chosen = useRel ? rel : absPath
  return chosen.replace(/\\/g, '/')
}

