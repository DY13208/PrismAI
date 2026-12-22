import fileUi from '../extensions/nocobase-file-component-ui/locales/zh-CN.js';
import type { AppResource } from './en-US.js';
import systemZhCN from './system/zh-CN.js';

const zhCN: AppResource = {
  // The template's own copy; see `./en-US.ts`.
  ...systemZhCN,
  ...fileUi,
  app: { ...systemZhCN.app, title: '棱镜' },
  'navigation.brandApps': '棱镜应用',
  home: { ...systemZhCN.home, platform: 'AI + 棱镜 构建可靠的业务系统' },
  navigation: {
    ...systemZhCN.navigation,
    prism: '棱镜 AI',
    visualDesigner: '页面设计',
  },
};

export default zhCN;
