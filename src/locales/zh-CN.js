export default {
  meta: { code: 'zh-CN', name: '简体中文', short: '中' },

  app: { name: '工具箱', title: '全部工具' },

  menu: {
    file: '文件',
    edit: '编辑',
    view: '视图',
    tools: '工具',
    window: '窗口',
    help: '帮助',
    openFiles: '打开文件管理器',
    resetOrder: '恢复默认图标顺序',
    resetOrderHint: '拖乱之后点这里复位',
    language: '语言',
    languageHint: '切换界面语言',
  },

  toolbar: {
    search: '搜索工具',
    grid: '图标视图',
    list: '列表视图',
    back: '关闭',
  },

  sidebar: { all: '全部工具', categories: '分类', favorites: '收藏夹' },

  grid: { empty: '没有匹配的工具' },
  common: { loading: '加载中…' },

  categories: {
    text: '文本处理',
    encode: '编码转换',
    color: '颜色设计',
    dev: '开发工具',
    media: '多媒体',
    system: '系统',
    daily: '日常',
  },
}
