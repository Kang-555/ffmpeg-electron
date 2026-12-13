// 功能注册表：新增功能只需在数组里加一项，UI 自动生成按钮。
export const FEATURES = [
  {
    name: '截取视频截图',
    command: 'ffmpeg -ss 1 -i "{input}" -frames:v 1 -update 1 "{output}.png"'
  },
  {
    name: '转码为 MP4',
    command: 'ffmpeg -i "{input}" -c:v libx264 -crf 23 -c:a aac "{output}.mp4"'
  }
]
