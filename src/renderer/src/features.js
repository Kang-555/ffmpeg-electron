// 功能注册表：新增功能只需在数组里加一项，UI 自动生成按钮。
//
// 占位符约定：
//   {input}   单个输入视频的绝对路径
//   {inputN}  第 N 个输入视频的绝对路径（{input1}、{input2}…用于多输入模板）
//   {output}  输出目录 + 文件名的绝对路径（不含扩展名），后缀写在模板里
//   {list}    concat 清单 list.txt 的路径，由主进程生成
//
// multi: true 表示该功能需要多个输入 —— 命令里用 {list}（整份清单）
// 或 {inputN}（第 N 个输入），而不是单个 {input}。
// 注意：输入区不因功能而切换，左栏永远是同一个输入列表；
// multi 只影响命令模板怎么取输入。
export const FEATURES = [
  {
    name: '截取视频截图',
    command: 'ffmpeg -ss 1 -i "{input}" -frames:v 1 -update 1 "{output}.png"'
  },
  {
    name: '转码为 MP4',
    command: 'ffmpeg -i "{input}" -c:v libx264 -crf 23 -c:a aac "{output}.mp4"'
  },
  {
    name: 'TS 无损封装转 MP4',
    command: 'ffmpeg -i "{input}" -c copy -bsf:a aac_adtstoasc "{output}.mp4"'
  },
  {
    name: '快速剪切（关键帧对齐）',
    command: 'ffmpeg -ss 00:00:10 -i "{input}" -t 00:01:00 -c copy "{output}.mp4"'
  },
  {
    name: '精准剪切（重编码逐帧）',
    command:
      'ffmpeg -i "{input}" -ss 00:00:10 -t 00:01:00 -c:v libx264 -crf 18 -preset fast -c:a aac "{output}.mp4"'
  },
  {
    name: '提取音频 → MP3',
    command: 'ffmpeg -i "{input}" -vn -c:a libmp3lame -q:a 2 "{output}.mp3"'
  },
  {
    name: '查看视频信息',
    // 只读探测，不产生输出文件：模板里没有 {output}，
    // 所以跑完后输出目录不会多出东西，右侧结果区保持原样。
    // ffprobe 的结果走 stdout，主进程已经把它推给日志了。
    command: 'ffprobe -v error -show_format -show_streams "{input}"'
  },
  {
    name: '合并分片 → MP4',
    multi: true,
    command:
      'ffmpeg -f concat -safe 0 -i "{list}" -c copy -bsf:a aac_adtstoasc "{output}.mp4"'
  },
  {
    name: '合并分片 → TS',
    multi: true,
    command: 'ffmpeg -f concat -safe 0 -i "{list}" -c copy "{output}.ts"'
  },
  {
    name: '拼接视频（不同编码/分辨率）',
    multi: true,
    command:
      'ffmpeg -i "{input1}" -i "{input2}" -filter_complex "[0:v]scale=1280:720:force_original_aspect_ratio=decrease:flags=lanczos,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v0];[1:v]scale=1280:720:force_original_aspect_ratio=decrease:flags=lanczos,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v1];[0:a]aformat=sample_rates=44100:channel_layouts=stereo[a0];[1:a]aformat=sample_rates=44100:channel_layouts=stereo[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]" -map "[v]" -map "[a]" "{output}.mp4"'
  }
]