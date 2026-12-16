# 变更记录

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Added

- 换页过渡：新旧两层页面叠加交叉淡入 + 微缩放，覆盖贺卡 ↔ 月历 ↔ 照片管理与单日翻页。
- 页内照片轮换：同一页的照片约每 9–11 秒换一批，交叉淡入，张数不变。
- 相框风格组合：形状（圆形/圆角/拍立得/拱形/椭圆/邮票/胶片） × 描边 × 胶带 × 色调 × 入场方式 × 角标 × 投影。
- 工程化：GitHub Actions CI（Node 22/24）、dependabot、`npm run check`、`npm run test:watch`。

### Changed

- 相框位置与风格改用两条独立随机流，窗口 resize 不再改变形状与入场方式。
- 页面层改为 `.page` 图层承载布局，`body` 不再参与 grid；`--page-out/--page-in` 由 `config.ts` 写入。
- CSS 自定义属性统一命名（`--enter-delay` / `--frame-*` / `--draw-*` / `--cell-*`），状态类统一为 `.is-*`。
- 断点统一为 640px。
- `engines` 提升到 Node 22+（Node 20 已 EOL）。

### Fixed

- 5 处 `--paperHi` 拼写错误导致一直使用 fallback 值。
- 上传页未清理上一页的节日色。
- 换图时沿用旧图的错误态。
- 换页 420ms 内 `id` 重复。
- 日历页节日色不生效、空日期格无可聚焦轮廓。
- 重播按钮在入场前可被键盘聚焦。
- 字体加载失败时不重新测量布局。

## [2.0.0]

### Added

- 四季主题：春 / 夏 / 秋 / 冬四套手绘 SVG 主景，按月份自动切换。
- 每日算法组合：日期种子决定主景变体、祝词、照片布局、动画参数与背景配方。
- 月历页 `#/days`、单日页 `#/day/YYYY-MM-DD`、照片管理页 `#/upload`。
- 照片管线：EXIF / 文件名 / mtime 三级兜底归入当天，构建期生成清单。

### Changed

- 从一次性圣诞动画改为可长期运行的四季年历，单页同时呈现标题、主景、照片与祝词。
