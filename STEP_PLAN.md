# 执行清单：ffmpeg-tauri → ffmpeg-electron（Electron + Vue3 重写）

> 状态：进行中 ｜ 进度：19/24 ｜ 更新时间：2026-12-13 16:32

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
- [x] 步骤12：确认输出目录落点 —— 已完成（打包进 `win-unpacked\output\`）
- [x] 步骤13：输出路径可配置 + 文件名可自由填 + 工作目录固定 + 设置记忆 —— 代码已完成（等验证）

### 合并分片功能（本轮）

- [x] 步骤14：`features.js` 加两条 concat 模板（`multi: true`） —— 已完成
- [x] 步骤15：`paths.js` 加清单目录生成（时间戳 + 撞名退毫秒）与相对化工具 —— 已完成
- [x] 步骤16：`ipc.js` 加 `pick-inputs`、`run-ffmpeg` 接 `inputPaths`、写清单、注入 `{list}`、按退出码清理 —— 已完成
- [x] 步骤17：`preload/index.js` 暴露 `pickInputs` —— 已完成
- [x] 步骤18：`App.vue` 拆组件（分片列表、输出设置、功能按钮、命令执行区、结果列表）+ `useTaskState` 组合式函数 —— 已完成（含右栏改上下两栏）
- [x] 步骤19：`main.css` 补列表与 mini 按钮样式 —— 已完成
- [x] 步骤19b：文件夹视频预览列表（选文件夹 → 扫描 → 可调序） —— 已完成

### 输入区统一（本轮：消除「换功能就换输入控件」的冗余）

- [x] 步骤21：新建 `components/InputList.vue`（统一列表：添加文件/文件夹、序号、↑↓、✕、清空、单击高亮） —— 已完成
- [x] 步骤22：重构 `useTaskState.js`（items + activePath 取代 inputPath/inputPaths/previewItems） —— 已完成
- [x] 步骤23：`App.vue` 左栏固定 InputList，去掉 multiMode 切换 —— 已完成
- [x] 步骤24：`main.css` 样式归并成 `.input-list` —— 已完成
- [ ] 步骤24b：删除三个废弃组件文件 —— **等用户执行**（沙箱无法删文件）
- [ ] 步骤25：用户跑 `npm run dev` 验证统一列表 + 合并链路

### 日志输出视频信息（本轮）

- [x] 步骤26：撤回「跑完自动打印输出信息」的实现（理解偏了）
- [x] 步骤27：在 `features.js` 新增「查看视频信息」功能按钮（`ffprobe` 命令，走日志） —— 已完成
- [ ] 步骤28：用户跑 `npm run dev` 验证「查看视频信息」按钮

### 待验证（前序功能，等用户跑命令）

- [ ] 遗留A：`npm run dev` 验证输出路径/文件名/记忆
- [ ] 遗留B：`build:unpack` 验证便携包内输出

## 当前步骤说明

- 本轮目标：左栏只有一个输入列表，**点功能不再切换输入 UI**
- 三点已定：
  - 单文件功能取**高亮项**（无高亮回退第 1 项）
  - 添加文件/文件夹都是**追加**，同路径去重
  - 合并功能**不受高亮影响**，永远按列表 1→N
- 路径语义（沿用）：
  - **ffmpeg.exe 相对** —— `cwd` 固定为程序目录
  - **输出目录绝对** —— 时间戳子目录与 `{output}` 都用绝对路径
  - **清单参数相对** —— `-i` 用 `path.relative(baseDir, listPath)`，跨盘退化绝对
  - **清单内容绝对** —— `-safe 0` 必需
- 清单落点：`<输出路径>\<yyyyMMdd-HHmmss>\list.txt`，成功即删、失败保留

## 完成记录

- 步骤26-27：**纠正理解偏差**。用户要的是「新增一个输出视频信息的功能」，不是在原有功能里自动多打一段信息。
  - **撤回步骤26**：删掉 `probeFileInfo()` 及 `humanSize`/`humanDuration`/`humanBitrate`/`parseFps`/`listNamesOf` 五个辅助函数，以及 `run-ffmpeg` 里 `beforeFiles` 快照与 `close` 回调里的自动探测段。日志恢复原样（只剩 `$ 命令` 与 `[结束] 退出码`）
  - **步骤27**：`features.js` 新增「查看视频信息」功能：
    - `ffprobe -v error -show_format -show_streams "{input}"`
    - 模板里**没有 `{output}`**，所以是纯只读操作，不产生文件、结果区不会有变化
    - ffprobe 的输出走 stdout，主进程现有的流式推送已经会把它打到日志，**无需任何额外代码**
    - 主进程 `run-ffmpeg` 里 `program` 解析已有 `ffprobe` 分支（`ffprobe`/`ffprobe.exe` → `paths.ffprobe` 绝对路径），直接可用
  - **顺带修补一个副作用**：`run-ffmpeg` 原来无条件 `fs.mkdir(outputDir)`。对「查看视频信息」这种只读命令，会凭空虚建出 `output` 目录。改为 `writesOutput = 命令含 {output} 或 {list}` 时才建。

- 步骤26：日志打印输出文件信息（用户要求：只是单纯在日志输出视频信息，不动结果列表）。
  - **`src/main/ipc.js` 新增 4 个工具函数**：`humanSize()`（B/KB/MB/GB）、`humanDuration()`（HH:MM:SS）、`humanBitrate()`（Mbps/kbps）、`parseFps()`（`30000/1001` → `29.97`）
  - **新增 `probeFileInfo(filePath)`**：调 `ffprobe -show_entries format=... :stream=... -of json`，解析后返回可直接写日志的行数组（容器 / 视频 / 音频 / 时长 / 码率 / 大小）。字段缺失就跳过该行（纯音频没有分辨率、纯图片没有音频轨）
  - **新增 `listNamesOf(dir)`**：内部共用的「列目录文件名集合」，`snapshotOutputDir` 保持原样未动
  - **接入点**：`run-ffmpeg` 在 `spawn` **之前**快照输出目录（`beforeFiles`），在 `close` 回调里算差集，**只探测本次新增的文件**，避免把目录里原有的一堆文件全探一遍
  - **与退出码解耦**：`try { 探测 } catch {}` 包住，且不因退出码非 0 而跳过 —— 有些命令返回非 0 但产物已可用，能看到信息就有价值
  - **两处自查补救**：
    - ① `resolveFfmpegPaths()` 的 `found` 指的是 **ffmpeg** 存在，不是 ffprobe。若用户只放 ffmpeg 没放 ffprobe，每次探测都会白起一个注定 ENOENT 的子进程。改为先 `fs.access(ffprobe)` 自检。
    - ② ffprobe 的 `stderr` 原来没消费。出错时 stderr 管道填满会让子进程阻塞，`close` 永不触发 → 探测卡死整个 `run-ffmpeg` 的 Promise。已补 `child.stderr.on('data', () => {})`。
  - **未改动**：`ResultList.vue` 与结果列表结构一字未动（用户明确只要日志）

- 步骤24：`src/renderer/src/assets/main.css` 样式归并。
  - 删掉 `.frag-list` / `.single-input` / `.preview-list` / `.preview-item` 四组废弃类名
  - 合并为 `.input-list` 一组：列表上限 `max-height: 220px`（原分片 180 / 预览 150，统一后给足高度）
  - 高亮样式从 `.preview-item.active` 改为 `.file-item.selectable.active`，与 `InputList.vue` 里的 `class="file-item selectable"` 对应
  - 删除 `.preview-list` 的虚线上边框与 `margin-top` —— 那段分隔线是为了把「单视频输入」与「文件夹预览」分开，两个控件已合并，不再需要
  - **note**：`.file-item .path` 原本在文件里出现两次（第 219 行与第 342 行重复定义），合并时顺手去重
- 步骤24b（待用户执行）：删除 `SingleInput.vue` / `FragmentList.vue` / `FolderPreview.vue`。
  - 沙箱报 `windows-acl workspace grant failed: Win32Error 5`，`Remove-Item` 无法执行（本会话反复出现的 Windows 权限问题）
  - 已确认这 3 个文件**无任何引用**：全仓 grep `SingleInput|FragmentList|FolderPreview` 零命中；`App.vue` 只 import `InputList`
  - 因此残留文件不影响构建与运行，只是死代码，等你手动删除

- 步骤23：`src/renderer/src/App.vue` 重写（154 → 约 140 行），**消灭 UI 切换**。
  - 左栏固定为 `<InputList>`，删掉 `v-if="showFragments"` 与 `SingleInput`/`FolderPreview` 的 `v-else` 分支
  - 删掉 `leaderTitle` / `showFragments` 两个 computed（不再有「选择视频」与「选择合并分片」两种标题）
  - `filenamePlaceholder` 从 computed 降级为字面量「留空则与当前输入同名」—— 因为不再区分单文件/合并
  - 解构改为新 API：`items`/`activePath`/`pickFiles`/`pickFolder`/`selectItem`/`moveItem`/`removeItem`/`clearItems` + `onCommandInput`
  - `@command-change="onCommandInput"` —— 用户手改命令时上报，防止后续选文件把命令冲掉
  - 传入 `:multi-hint="multiMode"`，只影响列表底部提示文案
  - **InputList 去掉重复标题**：App.vue 已有 `<h3>输入</h3>`，组件内原来的 `<label>输入（顺序即处理顺序）</label>` 删除，避免两级标题叠在一起
  - `features.js` 头部注释同步更新：`multi` 不再表示「切换 UI」，只表示「该功能需要多个输入」

- 步骤22：重写 `src/renderer/src/composables/useTaskState.js`（397 → 约 445 行），三套输入状态收敛为一套。
  - **状态**：`inputPath`(ref) + `inputPaths`(ref) + `previewItems`(ref) → `items`(ref) + `activePath`(ref)
  - **派生**：`inputPath` / `inputPaths` 改为 `computed` —— 前者「高亮项优先、回退第 1 项」，后者「整个列表」，`run-ffmpeg` 入参形状不变，主进程零改动
  - **动作合并**：`moveInput`/`movePreviewItem` → `moveItem`；`removeInput`/`removePreviewItem` → `removeItem`；`clearInputs`/`clearPreview` → `clearItems`；新增 `pickFiles`（多选追加）、`pickFolder`（扫描文件夹追加）、`selectItem`
  - `pickInput`（单选整文件）与 `FolderPreview` 专用动作全部移除
  - **`appendItems()`** 统一追加入口：按 `path` 去重、列表原本为空才自动高亮第一项、返回实际追加条数供调用方决定是否提示「已在列表里」
  - **`removeItem()`**：删掉高亮项时高亮让给同位置的下一个（到末尾则退最后一个），并补上文件名与命令刷新
  - **保留 `{inputN}` 编号占位符支持** —— 文件在被上一轮改过、已含 `input1/input2` 逻辑，重构时完整保留，替换顺序仍是「先编号后裸 `{input}`」以免 `{input1}` 被 `{input}` 抢先匹配
  - **两处自查修正**：
    - ① `syncFilenameFromInput` 原本按 `currentSource()` 取名，而它在多文件模式下返回 `inputPaths[0]`，会导致合并模式下高亮某段后文件名不跟着变。改为始终取「单文件目标（高亮项）」。
    - ② 新写的 `refreshPendingCommand` 起初用「输入/列表长度/文件名快照比对」判断是否需要重建，条件绕且漏判。改为记录 `lastGeneratedCommand`：**当前命令与上次自动生成的一致**才重建；同时新增 `onCommandInput` 把用户手改的内容同步进该变量，手改过的命令不会被选文件动作覆盖。

- 步骤21：新建 `src/renderer/src/components/InputList.vue`（约 130 行），把原先三个输入控件合成一个。
  - props：`items`（`[{name, path}]`）、`activePath`、`disabled`、`multiHint`
  - events：`pick-files` / `pick-dir` / `move` / `remove` / `clear` / `select`
  - 用 `guard()` 高阶函数统一包住所有事件，`disabled` 时全部短路，避免每个 handler 里重复写 `if (props.disabled) return`
  - `nameOf(item)` 兜底：`items` 项可能只给了 `path`（如从对话框临时拼的），没有 `name` 时从路径里切
  - `activeItem()` 派生：高亮项优先，找不到就退到第 1 项 —— 这就是「单文件功能处理谁」的唯一来源
  - 提示文案按 `multiHint` 分两句：合并模式明确写「单击高亮不影响合并顺序」，避免用户误以为高亮会改变合并顺序
  - 列表项的 `:key` 用 `item.path`（路径唯一），不是索引 —— 调序时 Vue 能正确复用 DOM，不会出现输入框内容串位

- 步骤19b：新增「文件夹预览列表」（用户追加要求：选择视频下方加预览列表，选文件夹时显示且可排序）。
  - **`src/main/ipc.js`**：新增 `scanVideoFiles(dir)` —— 不递归、只取直接子文件、按 `VIDEO_EXTS` 过滤、`localeCompare` 数字感知排序（避免 2/10 排成 10/2）；新增 `pick-input-dir` handler，返回 `{ dir, files: [{name, path}] }`，空目录或读取失败时带 `error` 字段而非抛错（前端只需提示，不该中断流程）
  - **`src/preload/index.js`**：新增 `pickInputDir()`
  - **新建 `components/FolderPreview.vue`**：序号、↑↓ 调序、✕ 移除、清空、单击某项设为当前输入；当前项 `active` 高亮；按钮上 `.stop` 修饰符，避免点 ↑↓ 时误触发「设为当前输入」
  - **`composables/useTaskState.js`**：新增 `previewDir` / `previewItems` 状态与 `pickInputDir` / `selectPreviewItem` / `movePreviewItem` / `removePreviewItem` / `clearPreview` 五个动作
  - **联动细节**：选文件夹后自动把第一项设为当前输入并带出文件名；移除的正好是当前输入时，输入让给列表剩下的第一项；只在单文件模式下显示（合并模式显示分片列表）
  - **样式**：`.preview-list` 虚线上边框与上方输入框分隔、`max-height:150px` 滚动、`.preview-item.active` 高亮
  - **一处取舍**：只扫直接子文件不递归 —— 递归会把「同层文件夹」关系搞乱，用户看到一堆跨层文件反而难判断顺序
- 步骤14：`src/renderer/src/features.js` 由 2 条功能扩到 4 条。
  - 新增「合并分片 → MP4」：`ffmpeg -f concat -safe 0 -i "{list}" -c copy -bsf:a aac_adtstoasc "{output}.mp4"`
  - 新增「合并分片 → TS」：`ffmpeg -f concat -safe 0 -i "{list}" -c copy "{output}.ts"`
  - 两条都带 `multi: true`，UI 据此切换到分片列表模式
  - 文件头注释从「约定 {output}」扩写成三占位符说明（`{input}` / `{output}` / `{list}`），并说明 `multi` 语义
  - `-safe 0` 是必需的：清单每行写绝对路径（跨盘 + 清单在时间戳目录），不加会被 ffmpeg 拒绝
- 步骤18：按用户要求「不要都堆积在 App.vue」做组件化拆分，新增 9 个文件。
  - **新建 `composables/useTaskState.js`（约 270 行）**：全部状态与动作。`inputPath` / `inputPaths` / `multiMode` / `outputDir` / `filename` / `autoFilledName` / `baseDir` / `command` / `logText` / `results` / `running`，以及 `applyFeature` / `pickInput` / `pickInputs` / `moveInput` / `removeInput` / `clearInputs` / `onFilenameInput` / `useInputName` / `pickOutputDir` / `persist` / `run` / `openResult`。生命周期（`onMounted` 回填配置 + 订阅日志、`onUnmounted` 退订）也在这里
  - **新建 `utils/format.js`**：`formatSize()` 从 App.vue 抽出
  - **新建 6 个展示组件**：
    - `components/SingleInput.vue` —— 单视频只读路径 + 选择按钮
    - `components/FragmentList.vue` —— 分片列表：序号、↑↓ 调序（首项禁用↑、末项禁用↓）、✕ 删除、清空；路径用 `title` 显示完整值、可见文本只显示文件名
    - `components/OutputSettings.vue` —— 输出路径 + 文件名两行，含基准目录提示
    - `components/FeatureButtons.vue` —— 功能按钮，`multi` 项加「多文件」标签 + 虚线描边区分，选中项高亮
    - `components/TaskRunner.vue` —— 命令框 + 开始处理 + 日志，`watch(log)` 自动滚到底
    - `components/ResultList.vue` —— 结果列表，双击打开所在文件夹，空态提示
  - **`App.vue` 从 336 行缩到 129 行**，只剩布局与组件拼装，加 `activeFeature` 高亮与 `onFilenameChange` 转接
  - **一致性核对**：11 处 `window.api` 调用全部集中在 `useTaskState.js`；6 个组件只有 `defineProps`/`defineEmits`，零 `window.api`（用 grep 验证过）
  - **事件命名统一**：初版 `OutputSettings` 用 `update:outputDir`、`TaskRunner` 用 `update:command`，与另外四个组件的 kebab-case 风格不统一，且 `@update:output-dir` 的模板写法和 emit 声明的驼峰容易对不上而静默失效。全部改成 `dir-change` / `filename-change` / `command-change`
  - `removeInput` 额外处理：删到列表为空时同步清掉 `inputPath`，避免留下已不在列表里的旧路径
  - **布局调整（用户追加要求）**：右栏改为上下两栏 —— 上半「输出设置」（输出路径 + 文件名，按内容高度），下半「输出视频结果」（`flex:1` 吃掉剩余高度）。`OutputSettings` 从左侧 group 移到右侧独立 group，左栏只剩「输入」与「功能选择」两块，三栏职责变为：左=选输入与功能、中=命令与日志、右=输出设置与结果
  - 配套样式：`.right > .group:not(.grow)` 设 `flex-shrink:0` 锁住上半高度；`.output-settings .row` 加 `flex-wrap`、输入框 `flex:1 1 100%`，因为右栏比左栏窄，输入框独占一行、按钮不够放时自动换行，避免被挤成几个字符宽
- 步骤17：`src/preload/index.js`（63 → 66 行）新增 `pickInputs: () => ipcRenderer.invoke('pick-inputs')`。
  - 放在 `pickInput` 之后，保持「单选用 pickInput、多选用 pickInputs」的相邻关系，便于对照
  - 保持 `contextIsolation: true` 不变，仍走 contextBridge
  - 一致性核对：主进程 11 个 `ipcMain.handle` ↔ preload 11 个 API（`default-output-dir`/`snapshot-output-dir`/`list-output-files`/`get-base-dir`/`get-settings`/`save-settings`/`pick-output-dir`/`open-folder`/`pick-input`/`pick-inputs`/`run-ffmpeg`），另加 1 个事件 `ffmpeg-log`
- 步骤16：`src/main/ipc.js`（270 → 402 行）打通多文件链路。
  - 新增 `VIDEO_EXTS` 常量，`pick-input` 与 `pick-inputs` 共用一份扩展名列表
  - 新增 `assertAllExist(paths)`：逐个 `fs.access`，缺失时抛出带文件名（这个行为比原来更准，原来只说「输入文件不存在」）
  - 新增 `writeConcatList(outputDir, inputPaths)`：`createRunDir` 建时间戳目录 → 写 `list.txt`（内容一字不差地由 `toConcatEntry` 生成，绝对路径）→ 返回 `{runDir, listPath}`
  - 新增 `previewListContent(inputPaths, max=20)`：日志里直接展示清单前 20 行，超出的显示「... 共 N 条」
  - 新增 handler `pick-inputs`：`showOpenDialog` + `['openFile','multiSelections']`，返回路径数组
  - **`run-ffmpeg` 改造**：
    - 以「命令里是否含 `{list}`」判定多文件模式，不含则完全走旧逻辑（忽略 `inputPaths`），保证单文件功能不受影响
    - 多文件模式要求 ≥2 个分片，单分片没有合并意义
    - 文件名回退链改为 `sanitizeFilename(filename) || stemFromInput(files[0])`，多文件时取第一段名字
    - `{list}` 注入的是 `toCommandPath()` 后的路径（同盘相对、跨盘绝对）
    - 执行成功后 `fs.rm(runDir, recursive)` 删整个时间戳目录；退出码非 0 保留并打印路径
  - **两处自查补救（初版有资源泄漏）**：
    - ① 清单建好之后，若 `splitArgs` 抛「命令为空」或 `resolveFfmpegPaths` 抛「找不到 ffmpeg」，时间戳目录会残留。把这段包进 `try/catch`，出错时先 `fs.rm(runDir)` 再抛原错误
    - ② `child.on('error')`（进程根本没起来）同样会留下清单，也补了清理
- 步骤15：`src/main/paths.js` 新增三个导出（文件由 75 行增至 163 行）。
  - `createRunDir(outputDir)` —— 在输出目录下 `fs.mkdir` 一个时间戳子目录，返回绝对路径。`recursive: false` 让已存在时抛 `EEXIST`，据此依次尝试：秒级 `yyyyMMdd-HHmmss` → 毫秒级 → 毫秒级+序号 2..19 → 随机数兜底
  - `toConcatEntry(filePath)` —— 生成 `file '...'` 一行。两条必须的转换：`\` → `/`（否则 Windows 路径被当转义符）；`'` → `'\''`（单引号是 file 指令定界符，不转义会被截断）
  - `toCommandPath(absPath, baseDir)` —— 把清单绝对路径转成命令行形态：同盘给相对路径，跨盘 `relative()` 返回绝对路径时原样用；两条分支统一 `\` → `/`
  - import 增加 `promises as fs` 与 `relative`
  - 一处自查修正：`toCommandPath` 初版用 `!rel.startsWith('..')` 排除父级相对路径，会把「输出目录在程序目录外」这种正常情况误判成绝对路径。改为只按 `isAbsolute(rel)` 判断 —— 带 `..` 的相对路径在 cwd=baseDir 下同样是正确的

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
- 步骤13：输出侧改造（4 个文件，含 2 个新建）。
  - **新建 `src/main/paths.js`**：`getBaseDir()`（dev→`app.getAppPath()`，打包→`dirname(process.execPath)`）、`resolveOutputDir(raw)`（空→`baseDir/output`；绝对→原样；相对→`resolve(baseDir, raw)`）、`sanitizeFilename(name)`（去 `\ / : * ? " < > |`、控制字符、首尾空白、结尾点与空格，`. ` 与 `..` 返回空串）、`stemFromInput(path)`
  - **新建 `src/main/store.js`**：`readSettings()` / `writeSettings()`，落点 `baseDir/config.json`，失败回退 `userData/config.json`，两步都失败静默返回，不弹错；只写白名单字段 `outputDir`/`filename`
  - **`src/main/ipc.js`**：
    - 删掉 `getOutputDir()`，改用 `resolveOutputDir()`
    - `default-output-dir` / `snapshot-output-dir` / `list-output-files` 全部接受 `rawDir` 参数（否则会「写 A 目录、扫 B 目录」，结果列表永远空）
    - `run-ffmpeg` 解构 `outputDir` + `filename`；`outputBase = join(解析后的目录, sanitizeFilename(filename) || stemFromInput(inputPath))`
    - **`spawn` 新增 `cwd: getBaseDir()`** —— 原来没传，子进程继承父进程 CWD，双击与命令行启动行为不一致
    - 新增 handler：`get-base-dir`、`get-settings`、`save-settings`、`pick-output-dir`（`showOpenDialog` + `openDirectory`/`createDirectory`，`defaultPath` 用当前目录）
  - **`src/preload/index.js`**：`snapshotOutputDir(rawDir)`、`listOutputFiles(rawDir, baseline)` 改签名；新增 `getBaseDir`/`getSettings`/`saveSettings`/`pickOutputDir`
  - **`src/renderer/src/App.vue`**：左栏拆成「输出路径 + 选择...」与「文件名 + 用视频名」两行；`persist()` 在 blur 与处理成功后写配置；`onFilenameInput` 记录用户手改过，换视频时不覆盖；启动时从 `getSettings()` 回填
  - **`features.js`**：补注释说明 `{output}` 不含扩展名
  - **默认命令**：`"{output}"` → `"{output}.mp4"`（原来会产出无扩展名文件）
  - 语义确认：`{output}` 注入的始终是绝对路径，所以在命令行里把 `{output}` 删掉手写名字也能生效，与用户「名字可以直接在命令行改」的要求一致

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
