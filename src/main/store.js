import { promises as fs } from 'fs'
import { dirname, join } from 'path'
import { app } from 'electron'
import { getBaseDir } from './paths.js'

/**
 * 设置持久化：记住上次的输出路径。
 *
 * 文件名不记录 —— 启动后跟随选中视频自动填，旧配置里残留的
 * filename 字段也会被后续写入覆盖掉。
 *
 * 存 <程序目录>/config.json —— 真便携，整个文件夹拷走设置跟着走。
 * 程序目录不可写（装在 Program Files、只读介质）时回退到
 * app.getPath('userData')/config.json；两步都失败就静默当作没设置，
 * 绝不因为这个弹错打断用户操作。
 */

const FILE_NAME = 'config.json'

// 只保留认识的字段，避免把渲染进程塞进来的任意键写进磁盘
const ALLOWED_KEYS = ['outputDir']

function emptySettings() {
  const out = {}
  for (const key of ALLOWED_KEYS) out[key] = ''
  return out
}

function candidatePaths() {
  const list = [join(getBaseDir(), FILE_NAME)]
  try {
    const userData = app.getPath('userData')
    if (userData) list.push(join(userData, FILE_NAME))
  } catch {
    // userData 取不到就只用程序目录
  }
  return list
}

/** 返回 { outputDir } 形态，字段缺失或文件不存在时用空串。 */
export async function readSettings() {
  for (const file of candidatePaths()) {
    try {
      const text = await fs.readFile(file, 'utf8')
      const data = JSON.parse(text)
      const out = emptySettings()
      for (const key of ALLOWED_KEYS) {
        if (typeof data[key] === 'string') out[key] = data[key]
      }
      return out
    } catch {
      // 文件不存在或内容坏了：试下一个落点
    }
  }
  return emptySettings()
}

/** 写入设置；返回是否真的落盘成功（失败不影响功能）。 */
export async function writeSettings(payload) {
  const data = emptySettings()
  for (const key of ALLOWED_KEYS) {
    if (typeof (payload || {})[key] === 'string') data[key] = payload[key]
  }

  const text = JSON.stringify(data, null, 2) + '\n'
  for (const file of candidatePaths()) {
    try {
      await fs.mkdir(dirname(file), { recursive: true })
      await fs.writeFile(file, text, 'utf8')
      return true
    } catch {
      // 该位置不可写：试下一个
    }
  }
  return false
}