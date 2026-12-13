import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

/**
 * 暴露给渲染进程的 API。
 * 全部通过 ipcRenderer.invoke 走主进程，渲染进程不直接碰 Node。
 */
const api = {
  /** 返回默认输出目录 */
  defaultOutputDir: () => ipcRenderer.invoke('default-output-dir'),

  /** 执行前快照输出目录文件名 */
  snapshotOutputDir: () => ipcRenderer.invoke('snapshot-output-dir'),

  /** 列出基线之后新增的输出文件 */
  listOutputFiles: (baseline) => ipcRenderer.invoke('list-output-files', baseline),

  /** 在资源管理器中选中该文件 */
  openFolder: (targetPath) => ipcRenderer.invoke('open-folder', targetPath),

  /** 弹出文件选择框，返回选中路径或 null */
  pickInput: () => ipcRenderer.invoke('pick-input'),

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
