# 执行清单：ffmpeg-tauri → ffmpeg-electron（Electron + Vue3 重写）

> 状态：进行中 ｜ 进度：9/13 ｜ 更新时间：2026-12-13 14:20

## 步骤

- [x] 步骤1：建骨架 —— 已完成
- [x] 步骤2：修 package.json —— 已完成（含精简 lint/format 工具链）
- [x] 步骤3：装依赖并验证空壳能起 —— 已完成（修复 Low-IL 沙箱污染）
- [x] 步骤4：`src/main/ffmpeg-path.js` —— 已完成
- [x] 步骤5：`src/main/ipc.js` —— 代码已完成（6 个 handler）
- [x] 步骤6：`src/preload/index.js` —— 代码已完成（7 个 API）
- [x] 步骤7：`src/renderer/src/App.vue` —— 代码已完成
- [x] 步骤8：端到端界面验证 —— 已完成
- [x] 步骤9（可选）：免安装 exe —— 已完成
- [x] 步骤10：精简 `ffmpeg-path.js` 候选列表（只留 dev + exe 同级） —— 已完成（等验证）
- [x] 步骤11：`electron-builder.yml` 改用 `extraFiles` 把 ffmpeg 放到 exe 同级 —— 已完成（等验证）
- [x] 步骤12：确认输出目录落点 —— 已完成（维持 `win-unpacked\output\`，无需改代码）
- [ ] 步骤13：用户跑 `npm run dev` 验证 dev 链路 —— **进行中：等用户跑命令**
- [ ] 步骤14：用户跑 `build:unpack` 验证免安装文件夹链路

## 当前步骤说明

- 目标形态：只支持 **dev**（`npm run dev`）与 **免安装文件夹**（`electron-builder --dir` → `win-unpacked\`），不做单文件 portable
- 二进制链路：dev → `ffmpeg-electron/resources/ffmpeg.exe`；打包 → `win-unpacked/ffmpeg.exe`（与主 exe 同级）
- 输出链路（已与用户确认，维持现状）：
  - dev → `<项目根>/output/`
  - 打包 → `win-unpacked/output/`（便携包内，与主 exe 同级的 output 子目录，不污染 exe 根目录）
- 代码已改完（步骤10、11），**等用户跑命令验证**
- 待用户执行：`npm run dev` → `npm run build:unpack`
- 验证方式：日志里 `$ ffmpeg ...` 那行的 ffmpeg 绝对路径
  - dev 应为 `D:\devProjects\ffmpegUtils\ffmpeg-electron\resources\ffmpeg.exe`
  - 打包后应为 `...\dist\win-unpacked\ffmpeg.exe`

## 完成记录

- 步骤10：重写 `src/main/ffmpeg-path.js`（67 行），把 `buildCandidates()` 从 7 类候选缩到 3 条。
  - 删除：`../ffmpeg-tauri/bin`、exe 同级 `bin/`、`_up_/bin`、`_up_/resources`、`process.resourcesPath`、向上找 4 层
  - 保留：`FFMPEG_PATH`（调试覆盖）→ `app.isPackaged ? exe 同级 : <项目根>/resources/ffmpeg.exe`
  - 用 `if/else` 互斥分支替代原先「dev 路径追加 + 打包路径也追加」的写法，避免 dev 时把 `node_modules/electron/dist` 下的无效路径塞进 `tried`
  - `resolveFfmpegPaths()` 签名与返回值（`ffmpeg`/`ffprobe`/`found`/`tried`）不变，`ipc.js` 无需改动
- 步骤11：`electron-builder.yml` 加 `extraFiles`，把 `resources/ffmpeg.exe`、`resources/ffprobe.exe` 平铺到 `appOutDir`（Win 下即 `win-unpacked\`，与主 exe 同级）；`files` 加 `!resources/*.exe` 防止同一份二进制在 asar 里再存一遍。
  - 依据：`app-builder-lib/out/platformPackager.js` 的 `getExtraFileMatchers(false, ...)` 用 `appOutDir` 作 base；`fileMatcher.js` 中 `to: "."` 解析为 `appOutDir` 本身
  - `ffplay.exe` 暂不带（代码中无调用点），需要时加一行
- 步骤12：确认输出目录落点，结论是**维持现状、不改代码**。
  - 现有 `getOutputDir()`（`src/main/ipc.js:12-17`）已是：dev → `app.getAppPath()/output`，打包 → `dirname(process.execPath)/output`
  - 打包后即 `win-unpacked\output\`，落在便携包内、与主 exe 同级（`output` 子目录）
  - 用户三选一中选了「维持 `win-unpacked\output\`，只是确认它在便携包内」，因此本次不动 `ipc.js`
  - 备选方案（未采纳，仅备查）：若将来要让输出直接铺在 exe 旁边，把 `join(dirname(process.execPath), 'output')` 改成 `dirname(process.execPath)` 即可，但会让输出文件与程序文件混在一层

- 步骤1：用 `@quick-start/create-electron` 生成 vue 模板到 `D:\devProjects\Crx\ffmpeg-electron`。
- 步骤2：`postinstall` 去掉 `install-electron &&`；`electron` 改为精确 `41.7.1`；按用户要求删掉 eslint/prettier 全套（3 个配置文件、2 个 script、7 个 devDeps），连带改 electron-builder.yml 排除项与 .vscode 配置。devDeps 13→6。
- 步骤3：`npm install` 完成。
  **Low 完整性级别（Low IL）沙箱污染故障与修复：**
  - 现象：`npm run dev` 打印 dev server 地址但无窗口；`electron.exe` 退出码 `-2147483645`，事件日志 `EXCEPTION_BREAKPOINT`
  - 排除：二进制未损坏（与 warehouse-player 同 SHA256）；`ELECTRON_RUN_AS_NODE=1` 只是表象
  - 定位：同 exe 在 warehouse-player 正常、在 ffmpeg-electron 崩溃 → `icacls` 对比发现项目目录带 `Low Mandatory Level:(OI)(CI)(NW)` → 复制 exe 到普通 temp 目录即正常 → 根因确证
  - 源头：`D:\devProjects\Crx` 根本身是 Low IL，强制所有新建子目录继承
  - 修复：① 根目录 `/setintegritylevel Medium`；② 项目目录 ACE 已固化无法原位改（Access denied），改用 robocopy 复制到新目录后对调；③ 删旧目录
  - 验证：`electron.exe --version` → `v41.7.1` exit 0；`npm run dev` 出现 `[vite] connected.` 与 `MainWindowTitle=Electron`
  - 附带：Electron 41.7.1 内置 Node 24.15.0 / Chromium 146；`ffmpeg-tauri\dist-portable\ffmpeg-tauri.exe` 也带 Low IL（未处理）
- 步骤4：新建 `src/main/ffmpeg-path.js`（84 行），导出 `resolveFfmpegPaths()`，返回 `{ffmpeg, ffprobe, found, tried}`。
  - 搜索顺序：`FFMPEG_PATH` 环境变量 → 开发期 `../ffmpeg-tauri/bin/ffmpeg.exe` → exe 同级（`ffmpeg.exe`、`bin/`、`resources/`、`_up_/bin`、`_up_/resources`）→ 向上 4 层 `bin/ffmpeg.exe`
  - 相比 Rust 版新增两项：`FFMPEG_PATH` 覆盖（调试用）、开发期直接指向 ffmpeg-tauri/bin（免重复下载 200MB）
  - 验证方式：在 `index.js` 临时插入日志，build 后用 `electron . --no-sandbox` 运行，捕获 `[VERIFY_PATH]` 输出
  - 结果：`isPackaged=false`、`appPath=D:\devProjects\Crx\ffmpeg-electron`、`found=true`、`ffmpeg=D:\devProjects\Crx\ffmpeg-tauri\bin\ffmpeg.exe`
  - 边界场景验证：① 默认 → 找到 ffmpeg ✓ ② `FFMPEG_PATH` 指向不存在文件 → 回退到后续候选 ✓ ③ `FFMPEG_PATH` 指向 ffprobe → 覆盖生效 ✓
  - 清理：删除 `src/main/_verify-path.js`、恢复 `index.js` 原样、重新 build 确认 `out/` 无 VERIFY 残留
  - 已知取舍：`ffprobe` 路径由 ffmpeg 所在目录推导（`dirname + ffprobe.exe`），若 `FFMPEG_PATH` 指向非 ffmpeg 文件会推导偏差，属调试路径不影响正常使用
  - 注意：因 `index.js` 仅 import 未调用，tree-shaking 会把它从 `out/main/index.js` 摇掉，步骤5 真正调用后才会进产物
- 步骤5：新建 `src/main/ipc.js`（222 行），导出 `registerIpcHandlers()`；`index.js` 中 `app.whenReady()` 内调用注册，并移除步骤4遗留的无用 import。
  - 5 个 handler：`default-output-dir`、`snapshot-output-dir`、`list-output-files`、`open-folder`、`run-ffmpeg`
  - 输出目录策略：开发期 `<项目根>/output`，打包后 `exe 同级/output`
  - 相比 Rust 版的有意改进：**真正的流式日志**（`child.stdout/stderr.on('data')` 每块即推），而 Rust 版是 `read_to_end` 读完才发
  - `open-folder` 改用 `shell.showItemInFolder`（原生选中文件），替代 Rust 版的 `explorer /select,` 手工拼参数
  - 自写 `splitArgs()` 替代 Rust 的 `shell_words::split`，避免为一个分词引入依赖
  - **自测中发现并修复一个真实 bug**：双引号内反斜杠被无条件当转义符，导致 `"D:\a b\v.mp4"` 被解析成 `D:a bv.mp4`。按 POSIX 规则改为仅 `$ \` " \` 和换行参与转义，其余保留原字符。修复后 8 个用例全通过（含 Windows 路径、`scale=1280:720` 冒号参数、空串等）
  - 待用户验证：`npm run dev` 后 DevTools Console 调 5 个 API
- 步骤6：重写 `src/preload/index.js`（51 行），用 `contextBridge` 暴露 7 个 API：
  `defaultOutputDir` / `snapshotOutputDir` / `listOutputFiles` / `openFolder` / `pickInput` / `runFfmpeg` / `onFfmpegLog`
  - `onFfmpegLog` 返回取消订阅函数，供组件卸载时清理，避免重复注册监听器
  - 新增 `pickInput`：主进程用 `dialog.showOpenDialog` 实现（对应 Tauri 的 `plugin-dialog`），过滤 9 种视频扩展名
  - 保持 `contextIsolation: true` 不变，未降级安全配置
- 步骤7：重写 `src/renderer/src/App.vue`（155 行）+ 新建 `features.js`（11 行）+ 重写 `main.css`（192 行）
  - 三栏布局照搬 ffmpeg-tauri：左（选视频 + 功能按钮）/ 中（命令 + 开始处理 + 日志）/ 右（结果列表）
  - `invoke()` → `window.api.xxx()`；`listen()` → `onFfmpegLog` 订阅
  - 日志用黑暗终端风格（`#1e1e1e`/`#d4d4d4`），自动滚到底部
  - `running` 状态：处理中按钮禁用并显示「处理中...」，防重复点击
  - **模板遗留清理**：删 `components/Versions.vue`、`assets/electron.svg`、`assets/wavy-lines.svg`、`assets/base.css`（后者含 `body{background:#1b1b1f}` 深色背景，会覆盖自定义样式）；`index.html` 标题由 `Electron` 改 `FFmpeg 工具`
  - `main.css` 原模板有 `body{display:flex;align-items:center;justify-content:center}` 会破坏三栏布局，已整体重写
  - 三方一致性自检：preload 7 个方法 / ipc 6 个通道 + 1 事件 / App.vue 7 个调用，全部对齐
  - 构建验证：`out/main/index.js` 由 1.53KB 增至 **9.35KB**（ffmpeg-path + ipc 真正进产物，不再被 tree-shaking）；产物内 9 个关键标识全部命中
  - 待用户验证：界面操作
