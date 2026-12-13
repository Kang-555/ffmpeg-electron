import { existsSync } from 'fs'
import { join, dirname } from 'path'
import { app } from 'electron'

/**
 * 定位 ffmpeg.exe / ffprobe.exe。只服务两种形态：
 *   - 开发期（npm run dev）
 *   - 免安装文件夹（electron-builder --dir → win-unpacked\）
 *
 * 搜索顺序：
 *   0. 环境变量 FFMPEG_PATH —— 调试时临时覆盖任意位置
 *   1. 开发期：<项目根>/resources/ffmpeg.exe
 *      electron-vite dev 时 app.getAppPath() 就是 ffmpeg-electron/，
 *      二进制随仓库提供（resources/ffmpeg.exe），直接命中
 *   2. 打包后：主 exe 同级 ffmpeg.exe
 *      win-unpacked\ffmpeg-electron.exe 旁边放 ffmpeg.exe，
 *      由 electron-builder 的 extraFiles 落位，用户也可手动放
 *
 * @returns {{ ffmpeg: string, ffprobe: string, found: boolean, tried: string[] }}
 */
export function resolveFfmpegPaths() {
  const tried = []
  const candidates = buildCandidates()

  for (const candidate of candidates) {
    tried.push(candidate)
    if (existsSync(candidate)) {
      return {
        ffmpeg: candidate,
        // ffprobe 与 ffmpeg 同目录，同名不同后缀，跟随主二进制位置
        ffprobe: join(dirname(candidate), 'ffprobe.exe'),
        found: true,
        tried
      }
    }
  }

  // 全部失败时返回最可能的落点，交由调用方决定如何报错
  const fallback = candidates[0]
  return {
    ffmpeg: fallback,
    ffprobe: join(dirname(fallback), 'ffprobe.exe'),
    found: false,
    tried
  }
}

function buildCandidates() {
  const list = []

  // 0. 环境变量覆盖，方便调试
  if (process.env.FFMPEG_PATH) {
    list.push(process.env.FFMPEG_PATH)
  }

  if (app.isPackaged) {
    // 免安装文件夹：<win-unpacked>/ffmpeg.exe，与主 exe 同级
    // process.execPath → <win-unpacked>/ffmpeg-electron.exe
    list.push(join(dirname(process.execPath), 'ffmpeg.exe'))
  } else {
    // 开发期：<项目根>/resources/ffmpeg.exe
    // process.execPath 此时是 node_modules/electron/dist/electron.exe，不可用
    list.push(join(app.getAppPath(), 'resources', 'ffmpeg.exe'))
  }

  return list
}
