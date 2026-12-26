# 飞牛 fnOS 打包与路径约定

参考实现来自 `E:\demo\plugin\fnEncryptedPlayer`（Bun 原生服务 + 可选 Bun AOT 变体）。本项目只取其打包与运行骨架：静态贺卡不需要媒体库、权限 API、Docker 或独立端口，因此去掉了 `wizard/`、`TRIM_API_TOKEN`、`config/resource` 的 `api-scope` 与所有写接口，照片随安装包只读提供。

## 包结构与运行布局

```text
four-seasons-card_<version>_fnos[_aot].fpk
├─ manifest                 # appname=four-seasons-card，platform=x86，micro_app=true
├─ ICON.PNG / ICON_256.PNG  # 由 scripts/generate-icons.mjs 生成
├─ config/privilege         # run-as=package，包用户 fnseasons
├─ config/resource          # {}，不调用 fnOS 文件 API
├─ cmd/                     # main + install/config/upgrade/uninstall 钩子（0755）
└─ app.tgz
   ├─ ui/config             # iframe 入口：gatewayPrefix=/app/four-seasons-card，gatewaySocket=app.sock
   ├─ ui/images/icon_{64,256}.png
   └─ runtime/
      ├─ web/               # dist/web：index.html、assets/、photos/、原 public/ 资源
      └─ server/            # 默认包：index.js + healthcheck.js（tsc 输出）
                            # AOT 包：index（0755，x86_64 ELF，内置 Bun）
```

- 默认包在 `manifest` 声明 `install_dep_apps=bunjs`，`cmd/main` 把 `/var/apps/bunjs/target/bin` 加进 `PATH`，用 `bun runtime/server/index.js` 启动并用 `bun runtime/server/healthcheck.js` 探测。
- AOT 包在打包时从 staged `manifest` 去掉 `install_dep_apps=bunjs`，`cmd/main` 直接执行 `runtime/server/index`，健康检查复用同一二进制的 `--healthcheck <socket>`；`verify-fpk` 保证两种布局互斥。
- 构建产物：`dist/web/`（Vite，`base: './'`）与 `dist/server/`（`tsc -p tsconfig.server.json`，输出 ESM，相对导入带 `.js` 扩展名以兼容 Node 与 Bun）。

## 路径与飞牛注入的环境变量

| 来源 | 变量/路径 | 用途 |
| --- | --- | --- |
| fnOS 注入 | `TRIM_APPDEST` | 只读安装目录；`runtime/server`、`runtime/web`、`app.sock` 都在其下 |
| fnOS 注入 | `TRIM_PKGVAR` | 可写数据目录；`server.pid`、`app.log`（2MB 轮转保留一份旧日志） |
| fnOS 注入 | `TRIM_APPNAME`、`TRIM_TEMP_LOGFILE` | 应用名；生命周期脚本失败信息输出位置 |
| `cmd/main` 导出 | `WEB_ROOT`、`GATEWAY_SOCKET`、`GATEWAY_PREFIX` | 服务端配置；`server/config.ts` 校验前缀格式与 Socket 绝对路径 |
| `app/ui/config` | `gatewayPrefix=/app/four-seasons-card`、`gatewaySocket=app.sock`、`allUsers=true` | 桌面 iframe 入口与可见范围 |
| 本地/冒烟 | 未设 `WEB_ROOT` 时默认 `dist/server/../web` | 直接运行 `dist/server/index.js` 即可测试 |

- **尾斜杠**：`base: './'` 要求页面 URL 以 `/` 结尾。服务端对 `${GATEWAY_PREFIX}`（不带斜杠）返回 `308` 到 `${GATEWAY_PREFIX}/` 并保留查询串（`/?date=2026-04-01`）。若真机网关不透传重定向，备选是构建时设 `VITE_BASE_PATH=/app/four-seasons-card/`（只影响该次构建产物）。
- **网关外请求**：只有 `/healthz`（本地直连）和 `${GATEWAY_PREFIX}/…` 可访问；`/healthz` 不走网关前缀，供健康检查与真机诊断使用。
- **安全边界**：只允许 `GET`/`HEAD`，其余方法返回 `405`；路径按段解码并拒绝空段、`.`/`..`、隐藏文件、反斜杠、冒号、控制字符与非法编码；解析后再校验真实路径仍在 `WEB_ROOT` 内（拒绝符号链接逃逸）。WHATWG `URL` 会先归一 `%2e%2e`，逃出网关前缀的请求会被前缀检查拒绝。
- **缓存**：`index.html` 与未哈希文件 `no-cache`；`/assets/*` 一年不可变；`/photos/*` 一小时。
- **只读**：飞牛端没有上传/改日期/删除接口；照片在构建机修改 `public/photos/` 后重新 `npm run build` 并打包。
- AOT 可执行文件没有可用的 `import.meta` 真实路径，因此不依赖自身位置推导 Web 根，只认 `WEB_ROOT` 与固定相对布局。

## 本地构建与冒烟

```bash
npm run check
npm run build
npm run smoke:dist          # 默认模式：Node 启动 dist/server/index.js
npm run verify:fpk -- artifacts/four-seasons-card_2.0.0_fnos/four-seasons-card_2.0.0_fnos.fpk
```

`smoke:dist` 使用临时 Socket（Windows 上 Node 用命名管道 `\\.\pipe\...`，其他环境用 Unix Socket 文件）启动服务，依次验证 `/healthz`、前缀 308、首页与缓存头、哈希资源、照片、404/405 与路径穿越拒绝。

## 打包

### 默认包（Windows 可直接打）

```bash
pack-fnos.bat                # 或 node scripts/pack-fnos.mjs
node scripts/pack-fnos.mjs --no-bump --no-build   # 同版本、复用已有 dist/
```

- 默认补丁版本 +1，并同步 `manifest` 与 `package.json`；打包前更新 `manifest` 的 `change_log`。
- 需要 Node 22+；不要求 Bun（`dist/server` 由 tsc 产出）。stage 后下载并校验固定 SHA-256 的官方 fnpack 1.3.4（缓存到 `.fnpack-bin/`，也可用 `FNPACK_PATH` 指定）。
- 产物：`artifacts/four-seasons-card_<version>_fnos/four-seasons-card_<version>_fnos.fpk`，同目录有 `DEPLOY.txt` 与 `SHA256SUMS.txt`；FPK 是无签名本地调试包。
- Windows 上 fnpack 不保留 Unix 权限位，`scripts/normalize-fpk.mjs` 会重写 tar 权限（`cmd/*` 0755，其余 0644，AOT `runtime/server/index` 0755），随后 `verify-fpk.mjs` 校验结构。

### AOT 包（仅 x86_64 Linux）

```bash
node scripts/pack-aot.mjs                 # 构建 Web + 服务端 + Bun AOT 二进制再打包
node scripts/pack-aot.mjs --no-bump --no-build
node scripts/build-aot.mjs                # 只编译当前宿主平台的 dist/aot/server/index
node scripts/smoke-dist.mjs --aot         # 跑宿主的 AOT 可执行文件
```

- 需要 Bun ≥ 1.5。`scripts/build-aot.mjs` 调用 `bun build dist/server/index.js --compile --aot --trim --outfile=dist/aot/server/index`，不传 `--target`，只能在本机平台编译；在 Windows / macOS / arm64 上 `pack-aot.mjs` 直接报错。
- 可在 WSL2、Linux 容器（如 `oven/bun:1.5.0` 需同时具备 Node 与 npm；或自备 Bun 的 x86_64 Linux 主机）或 fnOS 设备上执行。与默认包共用同一版本时，只让其中一个脚本 +1，另一个加 `--no-bump`。
- `--trim` 依赖静态分析（`eval`、动态 `import()` 等会绕过）；改服务端或升级 Bun 后必须对实际可执行文件运行 `smoke-dist.mjs --aot`，并在真机验证。
- AOT 产物：`artifacts/four-seasons-card_<version>_fnos_aot/four-seasons-card_<version>_fnos_aot.fpk`。

## 真机验收清单（尚未在真实 fnOS 设备完成）

1. 应用中心手动安装默认包（依赖 `bunjs`）与 AOT 包（不要求 `bunjs`），确认桌面出现「四季贺卡」入口。
2. 从桌面打开应用：确认 `/app/four-seasons-card` 的 308 被网关/iframe 正常跟随，首页、哈希 JS/CSS、全部 `photos/*` 加载成功；`/?date=2026-04-01` 与 `#/upload` 只读提示正常。
3. 检查 `${TRIM_PKGVAR}/app.log` 有 `listening` 与 `shutdown` 日志；`cmd/main status/stop/start` 的返回码与 Socket 清理正常。
4. 窄屏与系统「减少动态效果」下浏览主要页面；确认外网字体被拦时页面仍可用（字体回退）。
5. 升级（改 `change_log` 后同版本重打 `--no-bump` 或 +1 打包）与卸载不残留进程、不删除用户数据。

以下事项只能由真机确认：fnOS 注入 `TRIM_APPDEST`/`TRIM_PKGVAR`/`TRIM_TEMP_LOGFILE` 的时机、网关是否透传 308 与 Range/缓存头、`bunjs` 依赖自动安装路径、包用户直连网关 Socket 的 Socket 权限组。
