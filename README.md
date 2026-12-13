# ffmpeg-electron

一个基于 **Electron + Vue 3** 的 FFmpeg 图形化工具。选中一个视频，点一个功能按钮，命令就生成好了，点击运行即可——不用记命令行。

## 功能

点击功能按钮后，命令会**在点击瞬间拼好真实路径**显示在命令框里，确认即可运行。

| 功能 | 说明 |
| --- | --- |
| 截取视频截图 | 取第 1 秒画面输出 PNG |
| 转码为 MP4 | H.264 + AAC 重编码 |
| TS 无损封装转 MP4 | `-c copy` 纯拷贝，带 `aac_adtstoasc` 兼容 TS 里的 AAC |
| 快速剪切（关键帧对齐） | `-ss` 在输入前，seek 到最近关键帧，秒切 |
| 精准剪切（重编码逐帧） | `-ss` 在输出侧，逐帧解码到准确位置再重编码 |
| 提取音频 → MP3 | 丢弃视频流转 MP3 |
| 合并分片 → MP4 | FFmpeg concat 解复用器（官方推荐），纯拷贝不重编码 |
| 合并分片 → TS | concat 清单方式合并 TS 分片 |
| 拼接视频（不同编码/分辨率） | 双输入 + concat 滤镜，自动统一分辨率/帧率/SAR 后拼接重编码 |

合并分片功能支持**多选文件、↑↓ 调整顺序**，运行时自动生成 concat 清单，成功后清理临时文件；失败时保留清单便于手动复现排查。

## 快速开始

```bash
# 安装依赖
npm install

# 开发模式（热更新）
npm run dev
```

> 改过 `src/main`、`src/preload` 之后必须**重启 dev** 才生效（Electron 主进程与预加载脚本不支持热更新）。

## 打包

```bash
# 打包安装版（NSIS 安装包）
npm run build:win

# 打包免安装文件夹（win-unpacked，便携）
npm run build:unpack
```

构建时 `resources/ffmpeg.exe`、`ffprobe.exe` 通过 `extraFiles` 放到主程序同级目录，不塞进 asar。

## 进阶用法

**功能注册表**在 [`src/renderer/src/features.js`](src/renderer/src/features.js)——新增功能只需在数组里加一项，UI 自动生成按钮。

命令模板里的占位符约定：

| 占位符 | 含义 |
| --- | --- |
| `{input}` | 单个输入视频的绝对路径 |
| `{inputN}` | 第 N 个输入视频的绝对路径（`{input1}`、`{input2}`…） |
| `{output}` | 输出目录 + 文件名的绝对路径（不含扩展名，后缀写在模板里） |
| `{list}` | concat 清单 `list.txt` 的路径，由主进程运行时生成 |

`multi: true` 标记该功能为多文件模式，点击时左侧自动切换为分片列表界面。输出文件名留空时自动跟随输入视频名；仅记录输出目录（`config.json`，便携可移植），文件名不持久化。

## 项目结构

```
src/
├── main/              # 主进程：IPC、路径、配置持久化、ffmpeg 定位
│   ├── index.js
│   ├── ipc.js         # 全部 IPC handler
│   ├── paths.js       # 路径解析、concat 清单转义
│   ├── store.js       # 配置读写（<程序目录>/config.json）
│   └── ffmpeg-path.js # 定位 ffmpeg.exe / ffprobe.exe
├── preload/           # 预加载：contextBridge 暴露安全 API
└── renderer/          # 渲染层（Vue 3）
    └── src/
        ├── App.vue
        ├── features.js       # 功能注册表
        ├── composables/
        │   └── useTaskState.js  # 状态与动作（命令生成、执行、输入管理）
        ├── components/       # 纯展示组件（事件上抛，不碰 window.api）
        └── assets/main.css
```

设计约定：**UI 组件保持纯展示 + 事件上抛，`window.api` 只由 composable 调用**，逻辑集中在 `useTaskState.js`。

## 技术栈

- Electron + electron-vite
- Vue 3（Composition API）
- FFmpeg 二进制随包分发