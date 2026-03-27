import * as os from 'os';
import * as path from 'path';

// WorkBuddy 全局目录
export const WORKBUDDY_HOME = path.join(os.homedir(), '.workbuddy');

// 身份文件列表（全局）
export const IDENTITY_FILES = [
  'SOUL.md',
  'IDENTITY.md',
  'USER.md',
];

// 可选配置文件
export const CONFIG_FILES = [
  'settings.json',
  'mcp.json',
];

// Skills 目录
export const SKILLS_DIR = path.join(WORKBUDDY_HOME, 'skills');

// 快照文件扩展名
export const SNAPSHOT_EXT = '.clawsnap';

// 快照内部目录结构
export const SNAP_DIRS = {
  identity: 'identity',
  skills: 'skills',
  memory: 'memory',
  memoryDaily: 'memory/daily',
  config: 'config',
};

// manifest 文件名
export const MANIFEST_FILE = 'manifest.json';

// 版本号
export const CLAWSYNC_VERSION = '0.1.0';
