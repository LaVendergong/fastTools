/**
 * 工具名称与描述的英文版。
 * key 是 src/tools/index.js 里的工具 id，值为 [名称, 描述]。
 * 缺条目时自动回落到中文，不会出现空标题。
 */
export const TOOL_EN = {
  regex: ['Regex Tester', 'Validate patterns and matches live'],
  json: ['JSON Formatter', 'Format, minify and validate JSON'],
  markdown: ['Markdown Notes', 'Multiple notes, highlighting, live preview'],
  base64: ['Base64', 'Convert text and Base64, CJK safe'],
  unicode: ['Unicode', 'CJK text ↔ code points'],
  timestamp: ['Timestamp', 'Unix time ↔ date'],
  'color-convert': ['Color Tools', 'Screen picker, conversions and palettes'],
  gradient: ['Gradient Generator', 'Build CSS gradients and copy code'],
  shadow: ['Shadow Generator', 'Visual box-shadow editor'],
  contrast: ['Contrast Checker', 'Check foreground/background readability'],
  uuid: ['ID Generator', 'UUID v4/v7, ULID and short IDs'],
  qrcode: ['QR Code', 'Turn text or links into QR codes'],
  image: ['Image Editor', 'Adjust, rotate, compress and export'],
  http: ['HTTP Client', 'Send HTTP requests like Postman'],
  currency: ['Currency Rates', 'Convert currencies, refresh rates online'],
  graphing: ['Graphing', 'Desmos-style plots with parameter sliders'],
  calculator: ['Calculator', 'Standard calculator with keyboard and history'],
  database: ['Database', 'Connect MySQL / PostgreSQL / SQLite and run SQL'],
  music: ['Music Player', 'Playlists, favorites and spectrum view'],
  files: ['File Manager', 'Private storage, mount local folders'],
  nav: ['Link Hub', 'Quick access to sites, add your own'],
  editor: ['Text Editor', 'Highlighting, find & replace, local files'],
  jwt: ['JWT Decoder', 'Decode header/payload, check expiry and signature'],
  convert: ['Format Converter', 'JSON / YAML / XML / CSV'],
  hash: ['Hashing', 'MD5 / SHA for text and files'],
  cron: ['Cron Builder', 'Visual cron builder with next-run preview'],
  rename: ['Batch Rename', 'Regex, numbering and case changes'],
  'text-batch': ['Text Batch', 'Dedupe, sort, case, numbering, regex extract'],
  'json-query': ['JSON Query', 'Path expressions and tree navigation'],
  'sql-format': ['SQL Formatter', 'Uppercase keywords, indent and line breaks'],
  password: ['Password Generator', 'Strong random passwords and strength check'],
  worldclock: ['World Clock', 'Compare cities and convert time zones'],
  watermark: ['Watermark', 'Text watermarks, tiling and batch export'],
  'qr-decode': ['QR Decoder', 'Read QR codes from an image or camera'],
  aes: ['AES Crypto', 'Passphrase encryption with AES-256-GCM'],
  'api-catalog': ['Public APIs', 'Free API collection with live testing'],
  gitignore: ['.gitignore Builder', 'Generate by language, framework and editor'],
  curl: ['cURL to Code', 'Convert captured commands to fetch / axios / Java'],
  hmac: ['HMAC Signing', 'Sign with a key to debug platform auth'],
  totp: ['TOTP', 'Two-factor codes generated locally'],
  subnet: ['IPv4 Subnet', 'Network, mask, usable range and splitting'],
  devsetup: ['Setup Guide', 'Install the toolchain for any stack'],
  'image-compress': ['Image Compress', 'Batch compress, convert to WebP and resize'],
  compose: ['Docker Converter', 'docker run → docker-compose.yml'],
  'json-graph': ['JSON Graph', 'Node graph with folding and export'],
  'json-ts': ['JSON to TS', 'Generate TypeScript types from JSON'],
  search: ['File Search', 'Recursive search by name and content'],
  chmod: ['chmod Permissions', 'Checkboxes to octal and symbolic modes'],
  rsa: ['Key Pairs', 'Generate PEM keys, RSA / ECDSA'],
  exif: ['EXIF Viewer', 'Inspect shooting info and GPS, strip it'],
  excel: ['Excel Converter', 'xlsx / csv ↔ JSON with preview'],
  pdf: ['PDF Tools', 'Merge, split by page range, images to PDF'],
  diff: ['Text Diff', 'Line-by-line diff with highlights'],
  'sql-code': ['SQL to Code', 'DDL to entity, mapper and Vue page'],
  url: ['URL Parser', 'Break down links, edit params, encode'],
  'image-stitch': ['Image Stitch', 'Combine several images into one long image'],
  favicon: ['Favicon Generator', 'One image to favicon and PWA icon pack'],
  svg: ['SVG Inspector', 'Preview, inspect and optimize SVG icons'],
  'qr-design': ['QR Designer', 'Custom colors, dot styles and center logo'],
  nginx: ['Nginx Config', 'Reverse proxy, static site and HTTPS'],
  'csv-sql': ['CSV to SQL', 'Turn table data into INSERT statements'],
  cert: ['Certificate Inspector', 'Check PEM validity, SAN and chain'],
  sysinfo: ['Device Info', 'Browser, screen, network and capabilities'],
  'http-ref': ['HTTP Reference', 'Status codes, methods, MIME and headers'],
  entity: ['HTML Entities', 'Encode/decode entities and common characters'],
  chinese: ['Chinese Converter', 'Simplified ↔ Traditional (TW / HK wording)'],
  palette: ['Color Extractor', 'Dominant colors, palettes and CSS variables'],
  loan: ['Loan & Tax', 'Equal payment, equal principal and tax estimates'],
  mask: ['Data Masking', 'Bulk mask phones, IDs and emails'],
  'regex-ref': ['Regex Cheatsheet', 'Common patterns with one-click testing'],
  'api-doc': ['API Docs', 'Generate Markdown field tables from JSON'],
  ssh: ['SSH Config', 'Multiple hosts and jump hosts'],
  'git-cmd': ['Git Commands', 'Build undo, merge and debugging commands'],
  'schema-validate': ['Schema Validator', 'Validate data against a JSON Schema'],
  'qr-batch': ['Batch QR', 'Many QR codes from one column, packed as a zip'],
  spacewar: ['Space War', 'HTML5 plane shooter: arrows to move, space to fire'],
}

/** 按语言给出工具显示名；英文缺条目时回落到中文 */
export function localizeTool(tool, locale) {
  if (!tool) return tool
  if (locale !== 'en-US') return tool

  const entry = TOOL_EN[tool.id]
  if (!entry) return tool
  return { ...tool, name: entry[0], desc: entry[1] }
}

export function localizeTools(tools, locale) {
  if (locale !== 'en-US') return tools
  return tools.map((tool) => localizeTool(tool, locale))
}
