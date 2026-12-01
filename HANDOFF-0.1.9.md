# 0.1.9 GitHub 开发交接

当前交付版本：**0.1.9**（2026-12-01）。插件方向为 PSD / PSB → Figma。

- [完整安装与源码 ZIP](安装包/Montry-PSD-PSB-Bridge-0.1.9.zip)
- [当前源码和使用说明](源代码/)
- [详细技术交接](源代码/HANDOFF-0.1.9.md)
- [测试报告](源代码/TEST_REPORT.md)
- [22 项本地检查](源代码/test-output/final-validation-019.json)
- [实际源画板验证](源代码/test-output/real-artboards-tests.json)

## 版本变化

0.1.7 恢复没有像素缓存的矢量形状；0.1.8 修复段落框被误识别为路径文字、上标星号未缩小的问题。用户已确认 0.1.8 正常。0.1.9 基于该版本，将 PSD 顶层源画板按 Photoshop 原名独立导入 Figma，保留多画板尺寸和相对位置；无源画板时沿用文件名，画板外素材保留在文件名容器。

## 验证与边界

22 项本地检查通过，包括类型、构建、15 个离线套件、2 个隔离浏览器套件和3项实际文件检查。三个实际 PSD 的 6 个源画板、4 个段落框、6 个上标星号和49个形状恢复均已检查。新版尚未在真实 Figma 文档内完成渲染验收；模拟 API 和本地字体测量不代表逐像素一致，也不代表长队列峰值内存验收。

原始测试 PSD 未随包发布；仓库 samples 仅包含合成样例。普通离线测试不自动读取本机设计文件，实际文件检查需显式传入目录。

## 安装与继续开发

完整解压 ZIP，重新导入 manifest.json，确认 UI 和主程序均为 0.1.9，然后重新导入 PSD；此前的画板不会自动迁移。

开发环境使用 Node.js 20+，进入源代码目录执行 npm ci、npm run typecheck、npm run build、npm test。浏览器测试需要 Playwright 和 Chromium，配置方法见源代码/README.md。真实文件的复现命令：node scripts/validate-release.mjs <已获授权的原PSD目录>。

插件与安装包直接复用本次已检查的本地 0.1.9 字节，未重新修改产品代码。ZIP 大小 411246 字节，SHA-256：

`25fd2450d59a0a444df4c8fcf0dedd367eae92ba8451db0c9a7a360e5ff1677f`

仓库保留 0.1.6 和0.1.4 安装包及历史交接；本次更新不重写已有 Git 历史。完整文件关系与校验见 [RELEASE_FILES-0.1.9.json](RELEASE_FILES-0.1.9.json)。
