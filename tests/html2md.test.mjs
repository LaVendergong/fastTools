// HTML → Markdown 转换与预览清洗
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  decodeEntities,
  describeConversion,
  htmlToMarkdown,
  looksLikeHtml,
  sanitizeHtml,
} from '../src/tools/markdown/html2md.js'

const SAMPLE = `<font style="color:#000000;">ArcVideo iFace</font>
<font style="color:#000000;">视频分析大数据平台2.3</font>
<h1><font style="color:#000000;">概述</font></h1>
<p><font style="color:#000000;">本文档提供了人脸识别服务器 HTTP REST API 的详细描述。</font></p>
<ul>
  <li><font style="color:#000000;">支持实时视频分析</font></li>
  <li><font style="color:#000000;">支持离线视频分析</font></li>
</ul>`

test('looksLikeHtml: 原生标签与转义标签都能识别', () => {
  assert.equal(looksLikeHtml(SAMPLE), true)
  assert.equal(looksLikeHtml('&lt;h1&gt;标题&lt;/h1&gt;&lt;p&gt;正文&lt;/p&gt;'), true)
  assert.equal(looksLikeHtml('# 普通标题\n\n- 列表项\n\n正文'), false)
  assert.equal(looksLikeHtml(''), false)
})

test('decodeEntities: 常见实体与数字实体', () => {
  assert.equal(decodeEntities('a&nbsp;b &lt;c&gt; &quot;d&quot; &#39;e&#39;'), 'a b <c> "d" \'e\'')
  assert.equal(decodeEntities('&amp;lt;'), '&lt;') // &amp; 最后解码，不二次展开
})

test('sanitizeHtml: 去掉脚本、事件属性与 javascript:', () => {
  const dirty = '<div onclick="evil()">x</div><script>alert(1)</script><a href="javascript:bad()">y</a>'
  const clean = sanitizeHtml(dirty)
  assert.ok(!clean.includes('<script'), clean)
  assert.ok(!clean.includes('onclick'), clean)
  assert.ok(!clean.includes('javascript:'), clean)
  assert.ok(clean.includes('<div>'), clean)
})

test('sanitizeHtml: 保留 font/br 等排版标签', () => {
  const html = '<font style="color:#000">红色</font><br><span>普通</span>'
  const out = sanitizeHtml(html)
  assert.ok(out.includes('<font style="color:#000">'))
  assert.ok(out.includes('<br>'))
  assert.ok(out.includes('<span>'))
})

test('htmlToMarkdown: 剥掉 font、转标题与列表', () => {
  const md = htmlToMarkdown(SAMPLE)
  assert.ok(md.includes('ArcVideo iFace'))
  assert.ok(md.includes('视频分析大数据平台2.3'))
  assert.ok(md.includes('# 概述'))
  assert.ok(md.includes('- 支持实时视频分析'))
  assert.ok(md.includes('- 支持离线视频分析'))
  assert.ok(!md.includes('<font'), md)
  assert.ok(!md.includes('style='), md)
})

test('htmlToMarkdown: br 转换行、p 转段落', () => {
  const md = htmlToMarkdown('<p>第一段</p><p>第二段<br>换行</p>')
  assert.equal(md, '第一段\n\n第二段\n换行')
})

test('htmlToMarkdown: 表格转 GFM，单元格内 br 保留', () => {
  const md = htmlToMarkdown(
    '<table><tr><td>文件状态<br/>[ ]草稿</td><td>版本</td><td>2.3</td></tr>' +
      '<tr><td>批准人</td><td></td><td></td></tr></table>',
  )
  const lines = md.split('\n')
  assert.equal(lines[0], '| 文件状态<br>[ ]草稿 | 版本 | 2.3 |')
  assert.equal(lines[1], '| --- | --- | --- |')
  assert.ok(lines[2].startsWith('| 批准人 |'))
})

test('htmlToMarkdown: 链接、图片、行内代码、粗斜体', () => {
  const md = htmlToMarkdown(
    '<a href="https://a.com">站点</a> <img src="x.png" alt="图"> <code>npm i</code> ' +
      '<b>粗</b> <i>斜</i> <del>删</del>',
  )
  assert.ok(md.includes('[站点](https://a.com)'))
  assert.ok(md.includes('![图](x.png)'))
  assert.ok(md.includes('`npm i`'))
  assert.ok(md.includes('**粗**'))
  assert.ok(md.includes('*斜*'))
  assert.ok(md.includes('~~删~~'))
})

test('htmlToMarkdown: 有序列表与引用', () => {
  const md = htmlToMarkdown('<ol><li>一</li><li>二</li></ol><blockquote>引用内容</blockquote>')
  assert.ok(md.includes('1. 一'))
  assert.ok(md.includes('2. 二'))
  assert.ok(md.includes('> 引用内容'))
})

test('htmlToMarkdown: pre 代码块保留原文', () => {
  const md = htmlToMarkdown('<pre>const a = 1 &lt; 2</pre>')
  assert.ok(md.includes('```'))
  assert.ok(md.includes('const a = 1 < 2'))
})

test('htmlToMarkdown: 实体转义的 HTML 也能转换', () => {
  const md = htmlToMarkdown('&lt;h2&gt;标题&lt;/h2&gt;&lt;p&gt;正文&lt;/p&gt;')
  assert.ok(md.includes('## 标题'))
  assert.ok(md.includes('正文'))
})

test('htmlToMarkdown: 纯净 Markdown 保持原样', () => {
  const source = '# 标题\n\n- 项目\n\n正文 **加粗**'
  assert.equal(htmlToMarkdown(source), source)
})

test('htmlToMarkdown: 空输入与纯空白', () => {
  assert.equal(htmlToMarkdown(''), '')
  assert.equal(htmlToMarkdown('   \n\n '), '')
})

test('describeConversion: 统计移除的标签数', () => {
  assert.match(describeConversion('<p><b>x</b></p>', 'x'), /移除 \d+ 个 HTML 标签/)
  assert.match(describeConversion('纯文本', '纯文本'), /不需要|未做改动/)
})
