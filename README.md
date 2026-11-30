# 工具箱 · 前端实用小工具

参考 macOS 桌面风格的前端小工具集合（Vue 3 + Vite），共 75 个工具：正则测试、正则速查、JSON 格式化、接口文档、Schema 校验、数据脱敏、Git 命令、SSH 配置、批量二维码、JSON 可视化、JSON 转代码（TS / Go / Java / Python / JSON Schema）、JSON 取值、Markdown 笔记、文本对比、Excel 转换、Base64、URL 解析、Unicode、时间戳、HTML 实体、简繁转换、调色盘、图片取色、图片压缩、SVG 查看、图片拼接、图标生成、EXIF 查看、渐变、阴影、对比度、HTTP 请求、HTTP 速查、开放接口、gitignore 生成、cURL 转代码、Docker 转换、HMAC 签名、动态验证码、IPv4 子网、RSA 密钥对、Nginx 配置、证书解析、数据库、ID 生成、二维码、图片编辑、计算器、函数绘图、货币汇率、音乐播放器、PDF 工具、文件管理器、文件搜索、chmod 权限、网址导航、文本编辑器、JWT 解析、格式转换、哈希计算、Cron 生成、批量重命名、文本批处理、SQL 格式化、SQL 转代码、CSV 转 SQL、密码生成、世界时钟、图片加水印、二维码识别、二维码美化、AES 加解密、设备信息、房贷 / 个税、装机指引。

计算器的转换器包含长度、重量、面积、体积、温度、速度、存储七类单位换算。

计算器内置 7 种模式（对齐 Windows 计算器）：标准、科学、程序员、日期计算，以及货币 / 体积 / 长度转换器。

另有独立的「函数绘图」工具，对标 Desmos：多函数、参数滑块（可播动画）、缩放平移、悬停取值，并支持四种表达式：

| 写法 | 类型 | 说明 |
|---|---|---|
| `y = sin(x)` | 显式函数 | 逐像素采样，自动断线 |
| `r = 3*cos(2*theta)` | 极坐标 | 点 `y`/`r` 按钮切换 |
| `x^2 + y^2 = 25` | 隐函数 | marching squares 画 `F(x,y)=0` 等值线 |
| `y > x^2 - 4` | 不等式 | 半透明填充区域，严格不等号用虚线边界 |
| `(1,2) (3,4) (-a, 0)` | 点集 | 散点绘制并标注坐标，坐标可引用参数，随滑块实时移动 |
| 点「▦ 表格」 | 数据表格 | 逐行录入 x / y，可选线性或二次**最小二乘拟合**，实时显示拟合式与 R² |

## 使用

```bash
npm install
npm run dev      # 前端开发服务器
npm run build    # 构建
```

## 多语言

界面文案与工具名称都走同一套模块，切换语言只需要选一次，之后记在 `localStorage`。

- **切换**：菜单栏「帮助 → 语言」，目前有简体中文 / English
- **首次打开**：按浏览器语言自动选，之后以用户选择为准

### 加一门语言

1. 复制 `src/locales/zh-CN.js` 为 `src/locales/<code>.js`，保留同样的 key 结构，只改文案；
2. 在 `src/locales/index.js` 的 `LOCALES` 里加进去，并补一行 `MESSAGES` 映射；
3. 工具名翻译（可选）：在 `src/locales/tools.en.js` 按工具 id 补 `[名称, 描述]`，缺条目自动回落中文，不会出现空标题。

### 工具内部文案

每个工具自带翻译文件，放在自己的目录下，互不影响：

```
src/tools/image-editor/
├── ImageEditor.vue
└── i18n/
    └── en.json      ← { "打开图片": "Open image", ... }
```

组件里用 `tt()` 包一层，**中文原文就是 key**：

```js
import { useToolT } from '../../lib/useI18n.js'

const tt = useToolT('image-editor')
```

```html
<button>{{ tt('打开图片') }}</button>
<span :title="tt('撤销')">…</span>
<span>{{ tt('比原图小 {n}%', { n: 12 }) }}</span>
```

好处是**可以逐个工具增量接入**：没有 `i18n/en.json` 的工具照常显示中文，不会出现空白或 key 名。新增语言只要在同一目录再放一个 `zh-TW.json`。

批量包裹用脚本，它会读该工具的 `i18n/en.json`，把模板里的普通文本、`title`/`alt`/`placeholder` 属性和脚本里的 `label: '...'` 自动包成 `tt(...)`：

```bash
node scripts/i18n-wrap.mjs src/tools/pdf/PdfTool.vue pdf
```

### 组件里怎么用

```js
import { useI18n } from '../lib/useI18n'

const { t } = useI18n()
```

```html
<span>{{ t('menu.help') }}</span>
<span>{{ t('grid.count', { n: 12 }) }}</span>
```

词条支持 `a.b.c` 点号分组与 `{name}` 占位符；缺失时先回落到默认语言，再不行返回 key 本身 —— 界面上会直接暴露 `menu.help` 这种字符串，一眼能找到漏翻。

### 自动检查

`npm test` 里有四条跟语言包相关的断言，改词条时不会漏：

| 断言 | 作用 |
|---|---|
| 中英词条一一对应 | 一边加了 key 忘了另一边会失败 |
| 无多余 key | 改文案后残留的旧 key 会被揪出来 |
| 7 个分类都有翻译 | 新增分类必须补文案 |
| 75 个工具 id 都有英文 | 新增工具必须补 `tools.en.js` |
| 工具 i18n JSON 的 key 能在组件里找到 | 改了中文原字却忘了改 JSON，会立刻报出来 |
| 用了 `tt()` 必须引入 `useToolT` | 防止复制组件时漏掉 import |

核心逻辑（取值、插值、回落、语言探测）在 `src/lib/i18n.js`，是纯函数，不依赖 Vue，可以直接单测。

## 性能与体积

67 个工具组件全部通过 `defineAsyncComponent` 懒加载：首页只加载启动器与工具元数据，点开某个工具时才拉取它自己的代码块。

| 项 | 改造前 | 现在 |
|---|---|---|
| 首屏 JS | 2,234 KB | **105 KB**（gzip 41 KB） |
| 分包数 | 1 | 94 |

生产构建实测：打开首页只下载 `index-*.js` 一个 JS 文件；依次打开 PDF 工具、证书解析、Schema 校验，才各自下载 4 KB 左右的工具块，pdf-lib（416 KB）与 x509（186 KB）要等真正执行操作时才加载。

重依赖同样按需加载：`xlsx`（414 KB）、`pdf-lib`（416 KB）、`opencc-js`（1.1 MB）、`jsqr`、`@peculiar/x509` 都只在打开对应工具时下载。

测试分两层：纯函数单测（`npm test`，秒级，不需要浏览器）和端到端回归（`npm run test:e2e`，需先 `npm run dev`）。

回归检查脚本 `scripts/e2e.mjs` 做两件事：

1. **全量冒烟**：逐个打开 67 个工具，断言内容已渲染、无未捕获异常；
2. **功能断言**：对关键工具做真实计算校验（Base64、MD5 标准向量、JSON 格式化、IP 网段、Cron、文本对比、JSON 转 TS、URL 解析）；
3. **重构路径**：编辑器查找替换、HTTP 请求、ZIP 打包→解压内容比对、隐函数等值线像素、JSON 节点图结构；
4. **新工具链路**：脱敏打码与规则开关、正则速查搜索并跳到正则测试、接口文档字段表生成、Schema 校验定位字段、SSH 配置拼装、Git 场景命令。

```bash
npx @playwright/cli@latest run-code --filename=scripts/e2e.mjs
```

返回 `{"passed":22,"failed":0,"failures":[],"consoleErrors":[]}`，有失败时 `failures` 里带具体原因。第三方接口加载失败（`net::ERR_*`）不计为回归；工具首次打开要下载代码块，内容为空时会再等一轮才判定失败。

## 安全

纯前端应用，没有后端、没有账号体系，数据都在浏览器本地（OPFS / localStorage）。主要风险不是"服务器被打穿"，而是**别人给你的内容在本站被执行**。

### 已做的加固

| 风险 | 场景 | 处理 |
|---|---|---|
| **存储型 XSS** | Markdown 笔记里粘贴 `<a href="jav&#x61;script:...">`，预览渲染时点击触发 | 预览内容走 **DOM 级白名单净化**（`src/lib/sanitize.js`）：先让浏览器把实体解码成真实 DOM，再按标签/属性白名单裁剪，`script/style/iframe/svg/form` 整体删除，URL 属性按协议白名单校验 |
| **URL 协议注入** | 链接写成 `javascript:`、`vbscript:`、`data:text/html` | 只放行 `http/https/mailto/tel/ftp/blob` 与相对路径；`data:` 仅允许 `img` 的图片类型 |
| **事件属性注入** | `<img src=x onerror=...>`、`<div style="background:url(javascript:...)">` | 属性白名单只保留排版相关字段，`on*`、`style` 全部剥离 |
| **压缩炸弹** | 几十 KB 的 zip 解出几十 GB，页面内存耗尽 | 解压前按目录声明体积预估、解压中按实际字节数二次校验，超过 **300 MB** 中止并提示 |
| **开发代理被滥用** | `/__proxy?target=file:///...` 读取本机文件 | 代理只接受 `http/https`，非法协议直接 400 |
| **XSS 纵深防御** | 一旦净化器被绕过 | 生产构建注入 CSP（`script-src 'self'`、`object-src 'none'`、`base-uri 'none'`、`form-action 'none'`），恶意内联脚本无法执行 |
| **Referrer 泄露** | 请求外部图标 / 公共 API 时带上本地地址 | `<meta name="referrer" content="no-referrer">` |

### 扫描工具与结果

```bash
npm run security          # 依次跑下面三个
npm run security:audit    # npm audit（npm 官方漏洞库）
npm run security:osv      # Google OSV 漏洞库，逐版本核验生产依赖
npm run security:retire   # retire.js 扫描构建产物里的已知漏洞库
```

| 工具 | 覆盖范围 | 当前结果 |
|---|---|---|
| `npm audit` | 依赖 CVE | **0 个漏洞** |
| Google OSV API | 93 个生产依赖的逐版本核验 | **0 个未处理**（2 条已豁免，见下） |
| retire.js | 打包产物中的前端库 | **0 个已知漏洞库** |
| Lighthouse（best-practices 安全审计） | CSP、HSTS、点击劫持、可信类型等 | **100 分** |

**已修复的真实漏洞**：`xlsx@0.18.5` 存在原型污染（CVE-2023-30533）与 ReDoS（CVE-2024-22363），两个都是 HIGH。SheetJS 已迁出 npm，npm 上的最新版就是有洞的 0.18.5，因此改为引入官方 `0.20.3` 包（`vendor/xlsx-0.20.3.tgz`，来自 cdn.sheetjs.com）。

**为什么还留着两条豁免**：OSV 记录里这两条 CVE 只有 `introduced: 0`、没有 `fixed` 事件——因为修复版不在 npm 发布，漏洞库无法标注修复区间，于是「永远全版本受影响」。公告原文写的是 `through 0.19.2` 与 `before 0.20.2` 受影响，0.20.3 已修复。豁免清单在 `security/osv-allowlist.json`，每条都附理由与公告链接，`npm run security:osv` 会把它们单独打印出来而不是静默跳过。

**没跑成的**：OWASP ZAP 与 nuclei 需要从 GitHub Releases 下载上百 MB 二进制，本机没有 Docker / Go / Python，且该网络环境下 GitHub 连接会中断。需要的话在 CI 里加一层：

```yaml
- run: docker run --rm -v $PWD:/zap/wrk ghcr.io/zaproxy/zaproxy:stable \
         zap-baseline.py -t https://your.site -r zap.html
```

### 攻击测试

改动安全相关代码后，可直接跑这两组脚本复验（**只在本机跑，别指向别人的站点**）：

```bash
npx @playwright/cli@latest run-code --filename=scripts/attack-xss.mjs    # 8 种 HTML/XSS 载荷
npx @playwright/cli@latest run-code --filename=scripts/attack-inject.mjs # 原型污染与安全头
```

脚本会输出每个载荷是否执行、DOM 里是否残留危险属性。

### 部署时建议补的响应头

`frame-ancestors` 写进 `<meta>` 会被浏览器忽略，需要防点击劫持请在服务器加：

```nginx
add_header Content-Security-Policy "frame-ancestors 'none'" always;
add_header X-Frame-Options "DENY" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer" always;
```

### 已知边界

- **localStorage / OPFS 同源共享**：本站任何页面都能读到全部笔记，浏览器扩展也能。敏感内容不要长期存在这里。
- **HTTP 请求工具的代理**：仅开发模式存在（`vite.config.js` 的 `localProxy`），生产构建不含该中间件。
- **数据库工具**：连接串与密码存在 localStorage，仅适合本机调试。

## 安装为应用（关联 .txt 打开方式）

项目内置了 PWA 清单（`public/manifest.webmanifest`）和最小 Service Worker（`public/sw.js`），声明了对 `.txt / .md / .json / .log / .csv / .html / .css / .js / .xml / .yml / .sql` 等文本类型的文件关联。

步骤：

1. 部署到 **HTTPS** 域名（`localhost` 也算安全上下文）：`npm run build` 后把 `dist/` 发布出去
2. 用 Chrome / Edge 打开该地址，点地址栏右侧的「安装」图标（或菜单 → 应用 → 安装此站点）
3. 到系统「设置 → 应用 → 默认应用」把 `.txt` 的默认打开方式改成「工具箱」
4. 之后双击 .txt 会直接进入文本编辑器，`Ctrl / ⌘ + S` 即可写回原文件

说明：

- 开发模式（`npm run dev`）不注册 Service Worker，避免热更新拿到旧缓存；只有生产构建才会注册
- 如果部署在子路径（如 GitHub Pages 的 `/fastTools/`），需要在 `vite.config.js` 设置 `base: '/fastTools/'`，`index.html` 里的 manifest 与图标路径已用 `%BASE_URL%` 自动适配
- 应用内也有一层关联：文件管理器里双击任何文本文件，直接用文本编辑器打开并支持保存回原文件

## 文件管理器与 ZIP

文件管理器管理两块空间：**本站空间**（OPFS，页面专属沙盒）和**本地目录**（File System Access，需用户授权）。两者共用同一套操作函数。

右键任意文件或文件夹 → **打包为 zip**（目录会递归打包，带进度条）；右键 `.zip` → **解压到当前目录**，也可以直接双击 zip 解压。解压时会自动剥掉公共顶层目录，避免多套一层文件夹；目标目录重名会自动加 ` (1)`。



## 数据库工具（可选，需单独安装）

浏览器没有 TCP 能力，无法直连数据库。数据库工具依赖一个**可选的本地网关**，谁需要谁装，主项目不安装这些依赖：

```bash
cd server
npm install
npm start        # 监听 http://127.0.0.1:3100
```

网关运行在你本机，可以连接任何网络可达的数据库（本机、内网或远程，地址通即可）：

- 支持 MySQL、PostgreSQL、SQLite（SQLite 直接填文件路径，走 Node 内置 `node:sqlite`）
- 连接按数据源缓存复用（最多 6 个，空闲 10 分钟后回收）
- 网关只监听 `127.0.0.1:3100`，不对外暴露

功能：

- 多连接管理：保存、切换、编辑、删除、独立测试连接（配置存 localStorage）
- SSH 隧道：支持跳板机密码或私钥登录，数据库连接经隧道转发
- 对象树：表 / 视图，展开显示列名、类型与主键标记
- 表数据浏览与编辑：分页、点列头排序、WHERE 条件过滤（行数同步）；双击单元格改值、内联新增行、删除行，自动按主键拼 `UPDATE` / `DELETE`（无主键时按全列匹配并提示风险）
- 表结构：列定义、索引、DDL 建表语句
- SQL 控制台：多标签、选中片段执行、`Ctrl / ⌘ + Enter`、执行历史、表名/列名/关键字自动补全（`Tab` 采纳）
- ER 图：表关系可视化，节点可拖动，显示主键与外键连线
- 结果导出 CSV / JSON，支持复制
- 事务模式（可开关）：每 N 条写语句（默认 10，可改）自动提交为一组，可随时「回滚」丢弃本组未提交的修改；关闭开关时自动提交剩余语句。SELECT 等只读语句不占用分组额度

前端通过 Vite 的 `/api/db` 代理访问网关（见 `vite.config.js`）。未启动网关时，数据库工具会提示「网关无响应」，其他工具不受影响。

## 调用本地后端

HTTP 请求工具默认打开「代理」，请求由 Vite 开发服务器转发，绕开浏览器同源限制，可直接填 `http://localhost:8080/api/...`。

代理只在 `npm run dev` 下有效（实现见 `vite.config.js` 的 `localProxy`，转发入口为 `/__proxy?target=<url>`）。生产构建后没有这层转发，需目标接口自行允许跨域。

## 目录

```
server/                    # 可选：数据库网关（独立 package.json，需单独 npm install）
└─ index.js
src/
├─ App.vue                 # 桌面整体布局与状态
├─ styles/global.css       # 全局样式与主题变量
├─ components/             # 通用基础组件（AppIcon）
├─ layout/                 # macOS 窗口外壳：菜单栏、侧边栏、标题栏、网格、Dock、工具占位视图
└─ tools/
   ├─ index.js             # 工具注册表
   ├─ regex/RegexTester.vue
   ├─ json/JsonFormatter.vue
   └─ …                    # 一个工具一个目录
```

## 深色模式与设计令牌

所有颜色都走 CSS 变量（定义在 `src/styles/global.css`），深色模式只覆盖变量、组件里不写死颜色。命名参考 Tailwind 的语义化分层：

| 令牌 | 用途 | 浅色 | 深色 |
|---|---|---|---|
| `--surface-1` | 窗口主体 | `#fff` | `#1a1a1e` |
| `--surface-2` | 侧边栏 | `#f4f4f6` | `#131316` |
| `--surface-3` | 面板 / 卡片 | `#fff` | `#202024` |
| `--surface-4` | 表头 / 次级区域 | `#fafafa` | `#26262b` |
| `--panel-bg` | 工具内卡片底 | `#fff` | `#202024` |
| `--fill-1 / -2 / -3` | 叠加填充（hover、标签、输入框） | 黑 4% / 7% / 11% | 白 5.5% / 9% / 13% |
| `--border` / `--border-strong` | 描边 | 黑 9% / 15% | 白 8% / 15% |
| `--text` / `--text-dim` / `--text-faint` | 三级文字 | `#1d1d1f` / `#86868b` / `#aeaeb2` | `#ececee` / `#a1a1aa` / `#73737c` |
| `--accent` / `--accent-strong` / `--accent-soft` | 强调色、悬停、选中底 | 蓝 | 提亮蓝 |
| `--success` / `--warn` / `--danger`（各带 `-soft` 底色） | 状态提示 | 深绿 / 棕 / 红 | 亮绿 / 琥珀 / 珊瑚 |
| `--shadow-1` / `--shadow-2` | 阴影层级 | 轻 | 重 |
| `--icon-filter` / `--icon-inset` / `--icon-shadow` | 应用图标 | 无滤镜 | 压暗 + 深投影 |

约定：

- 新组件只使用变量，禁止直接写 `#fff`、`rgba(0, 0, 0, 0.05)` 这类固定值
- 需要「再亮/再暗一层」时用 `--fill-1 → 2 → 3` 递进，不要新造透明度
- 状态提示统一走 success / warn / danger 三组，深色下会自动提亮
- 图标颜色由 `hue` 生成，深色模式通过 `--icon-filter` 统一压暗，不需要逐个改色

## 如何添加自己的工具

1. 在 `src/tools/` 下新建工具目录，放入工具组件（如 `src/tools/json/JsonFormatter.vue`）。
2. 在 `src/tools/index.js` 里声明**懒加载**组件，再在 `TOOLS` 数组中注册一项：

```js
// 组件用 defineAsyncComponent 包裹，点开工具时才会下载对应代码块
const JsonFormatter = lazy(() => import('./json/JsonFormatter.vue'))

{
  id: 'json',
  name: 'JSON 格式化',
  desc: '格式化、压缩与校验 JSON',
  glyph: '{ }',        // 占位图标符号
  hue: 195,            // 占位图标色相
  category: 'text',    // 分类 id
  component: JsonFormatter, // 工具界面；不填则显示占位工作区
}
```

不要直接 `import X from './x/Y.vue'` 后再挂上去——那会把该工具的代码打进主包，首页会因此变大。

3. 通用逻辑优先复用 `src/lib/`，不要各写一份：

| 模块 | 用途 |
|---|---|
| `lib/useCopy.js` | `const { copied, copy } = useCopy()`，统一「复制 + 1.2 秒后复位」 |
| `lib/storage.js` | `readJSON(key, fallback)` / `writeJSON` / `createWriter`（防抖写） |
| `lib/format.js` | `formatSize` / `formatDate` / `formatNumber` |

4. 组件只做**状态编排与渲染**，纯逻辑放同目录的 `.js`：

```
src/tools/http/
├── HttpClient.vue    界面：ref、事件、模板
├── build.js          buildRequest / buildUrl / proxyEndpoint（纯函数）
├── response.js       prettyBody / makeResponse / statusClass
└── history.js        mergeHistory
```

判断标准很简单：**不依赖 `ref`、不碰 DOM、同样入参必得同样结果**的，就该放进 `.js`。
这样它能在 Node 里直接跑断言（如 `commonPrefix` 的 4 组用例），也不需要为了测一个算法去挂载整个组件。

已按此拆分的：`graphing/fitting.js`（最小二乘）、`files/zip.js`（递归收集 / 公共前缀）、`http/{build,response,history}.js`。

新分类在 `categories` 数组中添加即可，侧边栏与 Dock 会自动更新。
