import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

/**
 * 暴露给渲染进程的 API。
 * 全部通过 ipcRenderer.invoke 走主进程，渲染进程不直接碰 Node。
 */
const api = {
  /** 返回默认输出目录（绝对路径）；可传相对路径用于回显 */
  defaultOutputDir: (rawDir) => ipcRenderer.invoke('default-output-dir', rawDir),

  /** 点功能时把 {output} 拼成输出基础绝对路径（不含扩展名），解析规则与运行时一致 */
  resolveOutputBase: (rawDir, filename, inputPath) =>
    ipcRenderer.invoke('resolve-output-base', rawDir, filename, inputPath),

  /** 执行前快照输出目录文件名。需与 listOutputFiles 传同一个目录 */
  snapshotOutputDir: (rawDir) => ipcRenderer.invoke('snapshot-output-dir', rawDir),

  /** 列出基线之后新增的输出文件。需与 snapshotOutputDir 传同一个目录 */
  listOutputFiles: (rawDir, baseline) => ipcRenderer.invoke('list-output-files', rawDir, baseline),

  /** 基准目录（相对路径以它为基准，也是 ffmpeg 的工作目录） */
  getBaseDir: () => ipcRenderer.invoke('get-base-dir'),

  /** 读取上次保存的输出路径 / 文件名 */
  getSettings: () => ipcRenderer.invoke('get-settings'),

  /** 保存输出路径 / 文件名，返回是否落盘成功 */
  saveSettings: (payload) => ipcRenderer.invoke('save-settings', payload),

  /** 弹出目录选择框，返回绝对路径或 null */
  pickOutputDir: (currentDir) => ipcRenderer.invoke('pick-output-dir', currentDir),

  /** 在资源管理器中选中该文件 */
  openFolder: (targetPath) => ipcRenderer.invoke('open-folder', targetPath),

  /** 复制文本到系统剪贴板（走主进程 clipboard，file:// 下安全可靠） */
  copyText: (text) => ipcRenderer.invoke('copy-text', text),

  /** 弹出文件选择框，返回选中路径或 null */
  pickInput: () => ipcRenderer.invoke('pick-input'),

  /** 弹出多文件选择框（concat 合并用），返回路径数组或 null */
  pickInputs: () => ipcRenderer.invoke('pick-inputs'),

  /** 选文件夹并扫描其中视频，返回 { dir, files, error? } 或 null */
  pickInputDir: () => ipcRenderer.invoke('pick-input-dir'),

  /** 执行 ffmpeg 命令，返回退出码 */
  runFfmpeg: (payload) => ipcRenderer.invoke('run-ffmpeg', payload),

  /**
   * 订阅 ffmpeg 实时日志。
   * @returns 取消订阅函数
   */
  onFfmpegLog: (callback) => {
    const listener = (_event, text) => callback(text)
    ipcRenderer.on('ffmpeg-log', listener)
    return () => ipcRenderer.removeListener('ffmpeg-log', listener)
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  window.electron = electronAPI
  window.api = api
}