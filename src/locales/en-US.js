export default {
  meta: { code: 'en-US', name: 'English', short: 'EN' },

  app: { name: 'Toolbox', title: 'All Tools' },

  menu: {
    file: 'File',
    edit: 'Edit',
    view: 'View',
    tools: 'Tools',
    window: 'Window',
    help: 'Help',
    openFiles: 'Open File Manager',
    resetOrder: 'Reset icon order',
    resetOrderHint: 'Click to restore the default layout',
    language: 'Language',
    languageHint: 'Switch interface language',
  },

  toolbar: {
    search: 'Search tools',
    grid: 'Grid view',
    list: 'List view',
    back: 'Close',
  },

  sidebar: { all: 'All Tools', categories: 'Categories', favorites: 'Favorites' },

  grid: { empty: 'No matching tools' },
  common: { loading: 'Loading…' },

  categories: {
    text: 'Text',
    encode: 'Encoding',
    color: 'Color & Design',
    dev: 'Developer',
    media: 'Media',
    system: 'System',
    daily: 'Everyday',
  },
}
