# Figma-To-PSD

Montry · PSD / PSB Bridge 最新版本：**0.1.9**（2026-12-01）。仓库名称保留为 Figma-To-PSD，插件方向是 **PSD / PSB → Figma**。

## 版本导航

| 入口 | 内容 |
|---|---|
| [下载 0.1.9 完整 ZIP](安装包/Montry-PSD-PSB-Bridge-0.1.9.zip) | 可安装插件、源码、合成样例、说明与验证记录 |
| [0.1.9 展开安装目录](安装包/Montry-PSD-PSB-Bridge-0.1.9/) | manifest、dist 和许可证，需整目录下载 |
| [当前源码与使用说明](源代码/) | 当前 0.1.9 源码及对应编译产物 |
| [最新开发交接](HANDOFF-0.1.9.md) | 版本演进、安装方法、验证结果与后续验收 |
| [测试报告](源代码/TEST_REPORT.md) | 多画板、文字与形状回归及未验证范围 |
| [发布校验](安装包/RELEASE_VALIDATION-0.1.9.json) | ZIP 大小、SHA-256 与本地检查结论 |
| [仓库文件清单](RELEASE_FILES-0.1.9.json) | 本次交付文件与内容校验 |

## 0.1.9

- 同一 PSD 中的多个顶层源画板，按 Photoshop 原名分别导入 Figma，保持尺寸、相对位置、裁切与背景。
- 不再用文件名外框包住所有源画板；无源画板的文件继续按文件名导入，画板外素材仍保留。
- 继承 0.1.8 的普通段落框与上标星号修复，以及 0.1.7 的无缓存矢量形状恢复。
- 保留多文件串行队列、字体搜索与映射、隐藏图层选项、文字外观备份、取消及失败回滚。
- 完成后定位本次导入的全部根画板，报告包含源画板名称和尺寸。

每个文件仍限 1,500,000,000 字节，单图层解码最大一亿像素；2048px 分块发生在完整图层解码之后。插件需要保持打开，低于大小阈值不保证成功，Figma 已导入节点和图片缓存会累计。

## 安装与开发

完整解压最新 ZIP，在 Figma 桌面版 Plugins → Development → Import plugin from manifest… 选择根部 manifest.json，确认 UI 与主程序均为 0.1.9。保留 dist，不混用其他版本产物。

开发需要 Node.js 20+：进入源代码目录，执行 npm ci、npm run typecheck、npm run build、npm test。浏览器回归另执行 npm run test:ui 与 npm run test:queue-ui，需要 Playwright/Chromium，详见[说明](源代码/README.md)。

22 项本地检查通过，包括三个真实 PSD 的 6 个画板、4 个段落框、6 个上标星号和49个形状恢复；普通测试仅使用合成样例和模拟宿主，实际原 PSD 不随包发布。用户已确认 0.1.8 正常；**0.1.9 尚未完成真实 Figma 渲染验收**，也未进行有限长队列峰值内存验收。

## 历史归档

[0.1.6 安装 ZIP](安装包/Montry-PSD-PSB-Bridge-0.1.6.zip) · [0.1.6 交接](HANDOFF-0.1.6.md) · [0.1.6 文件清单](RELEASE_FILES-0.1.6.json)

[0.1.4 安装 ZIP](安装包/Montry-PSD-PSB-Bridge-0.1.4-install.zip) 与旧展开目录保留。根部 ARCHIVE_CHECKSUMS.sha256 是 0.1.4 的历史清单，不用于校验当前源码；当前校验以 0.1.9 发布记录为准。UNLICENSED 与第三方许可保持原样。
