# 素材与第三方声明

本项目中的像素猫邮差、小店场景、8 个像素头像、8 个通讯方式图标、页面布局与文案为本项目原创绘制/编写。以下第三方素材和开源依赖随项目分发：

| 名称 | 用途 | 许可 / 来源 |
| --- | --- | --- |
| Fusion Pixel 12px Proportional SC（缝合像素字体） | 中文像素字体，经 `@fontsource/fusion-pixel-12px-proportional-sc` 本地打包 | SIL Open Font License 1.1；作者 TakWolf，<https://github.com/TakWolf/fusion-pixel-font> |
| Press Start 2P | 数字 / 英文像素字体，经 `@fontsource/press-start-2p` 本地打包 | SIL Open Font License 1.1；CodeMan38，<https://fonts.google.com/specimen/Press+Start+2P> |
| Pixelarticons | 界面操作图标（返回、搜索、发送、心形、复制等），经 `pixelarticons/react` 引入 | MIT License；Gerrit Halfmann，<https://github.com/halfmage/pixelarticons>（包内 `LICENSE` 保留） |
| `@geotoolcn/core` | 构建时生成市级行政区名称与中心点坐标（`scripts/build-cities.mjs`） | MIT License；GeoToolCN，<https://github.com/13Cohen/GeoToolCN> |
| 城市坐标原始来源 | DataV.GeoAtlas（高德开放平台行政区划数据，GCJ-02 转 WGS-84）；项目只再分发 384 个城市的名称与中心点，不包含边界数据 | 见 GeoToolCN `NOTICE`；原始数据仅用于学习交流，商用/再分发前请自行确认高德开放平台条款 |
| React / React DOM / React Router | 前端界面 | MIT License |
| Vite / Vitest / TypeScript / Playwright | 构建与测试工具 | 各自 MIT / Apache-2.0 许可 |
| Supabase JS | 认证、PostgREST、Realtime、Storage 客户端 | MIT License |
| `@electric-sql/pglite` | 在 Node 测试中运行真实 PostgreSQL 语义的嵌入式数据库 | Apache-2.0 License |

字体文件随 `dist/assets` 一起打包，没有在运行时从第三方 CDN 拉取。`docs/screenshots` 和 README 中的截图来自本项目本地演示模式。
