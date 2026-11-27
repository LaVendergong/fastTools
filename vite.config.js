import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// 开发环境本地代理：/__proxy?target=<encodeURIComponent(完整地址)>
// 浏览器直连本地后端会被 CORS 拦下，这里由 dev server 代为转发，无跨域限制。
function localProxy() {
  return {
    name: 'toolbox-local-proxy',
    configureServer(server) {
      server.middlewares.use('/__proxy', async (req, res) => {
        const target = new URL(req.url ?? '', 'http://localhost').searchParams.get('target')
        if (!target) {
          res.statusCode = 400
          res.end('缺少 target 参数')
          return
        }

        // 只允许 http(s)：否则 target=file:///... 能把本机文件读出来
        let parsed
        try {
          parsed = new URL(target)
        } catch {
          res.statusCode = 400
          res.end('target 不是合法地址')
          return
        }
        if (!/^https?:$/.test(parsed.protocol)) {
          res.statusCode = 400
          res.end('只允许代理 http / https 地址')
          return
        }

        try {
          const headers = { ...req.headers }
          for (const key of [
            'host',
            'connection',
            'content-length',
            'accept-encoding',
            'origin',
            'referer',
          ]) {
            delete headers[key]
          }

          let body
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            const chunks = []
            for await (const chunk of req) chunks.push(chunk)
            body = Buffer.concat(chunks)
          }

          const resp = await fetch(target, {
            method: req.method,
            headers,
            body,
            redirect: 'manual',
          })

          res.statusCode = resp.status
          resp.headers.forEach((value, key) => {
            if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(key)) {
              res.setHeader(key, value)
            }
          })
          res.end(Buffer.from(await resp.arrayBuffer()))
        } catch (e) {
          res.statusCode = 502
          res.end(`代理请求失败：${e.message}`)
        }
      })
    },
  }
}

/**
 * 生产构建注入 CSP。
 * 只在 build 阶段插入，避免开发时 Vite 的内联脚本与 HMR 被拦截。
 */
function contentSecurityPolicy() {
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    // Vue 的 scoped 样式与 :style 绑定需要 inline
    "style-src 'self' 'unsafe-inline'",
    // 图片/音频工具会用到 blob: 与 data:，外链图标走 https
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: data: https:",
    "font-src 'self' data:",
    // 工具箱要主动请求外部接口（HTTP 请求、汇率、公共 API）
    "connect-src 'self' http: https: blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    // frame-ancestors 只能在 HTTP 响应头里生效，写进 <meta> 会被浏览器忽略并告警；
    // 需要防点击劫持时在部署层加 header（README「安全」一节有 nginx 片段）
  ].join('; ')

  return {
    name: 'toolbox-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}" />`
      return html.replace('</head>', `    ${meta}\n  </head>`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), localProxy(), contentSecurityPolicy()],
  server: {
    // 固定端口，避免与其它项目的 5173 冲突导致打开错页面
    port: 5200,
    strictPort: false,
    proxy: {
      // 数据库网关（server/index.js），避免浏览器跨域
      '/api/db': 'http://127.0.0.1:3100',
    },
  },
})
