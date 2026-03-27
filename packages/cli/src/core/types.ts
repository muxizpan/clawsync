export interface SnapFileEntry {
  /** 快照内的相对路径，如 identity/SOUL.md */
  snapPath: string;
  /** 原始文件的绝对路径（仅 export 时有效） */
  sourcePath: string;
  /** 文件 MD5 哈希 */
  hash: string;
  /** 文件修改时间 */
  mtime: string;
  /** 文件大小（字节） */
  size: number;
}

export interface SnapManifest {
  /** ClawSync 版本 */
  version: string;
  /** 快照创建时间 */
  createdAt: string;
  /** 来源工作区路径 */
  sourceWorkspace: string;
  /** 包含的文件列表 */
  files: SnapFileEntry[];
  /** 是否包含每日日志 */
  includeDaily: boolean;
  /** 日志起始日期（可选） */
  since?: string;
}

export type ImportStrategy = 'overwrite' | 'skip-existing' | 'merge';

export interface ImportResult {
  restored: string[];
  skipped: string[];
  conflicts: string[];
  errors: string[];
}

export interface ExportOptions {
  output?: string;
  noDaily?: boolean;
  since?: Date;
  workspace?: string;
  noConfig?: boolean;
  noSkills?: boolean;
}

export interface ImportOptions {
  strategy: ImportStrategy;
  workspace?: string;
  dryRun?: boolean;
}
