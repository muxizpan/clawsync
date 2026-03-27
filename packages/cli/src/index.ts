#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { registerExportCommand } from './commands/export';
import { registerImportCommand } from './commands/import';
import { registerMergeCommand } from './commands/merge';
import { CLAWSYNC_VERSION } from './utils/constants';

const program = new Command();

program
  .name('clawsync')
  .description(
    chalk.cyan('🦞 ClawSync') + ' — WorkBuddy (OpenClaw) 龙虾记忆迁移与合并工具'
  )
  .version(CLAWSYNC_VERSION, '-v, --version', '显示版本号');

registerExportCommand(program);
registerImportCommand(program);
registerMergeCommand(program);

// 未知命令处理
program.on('command:*', () => {
  console.error(chalk.red(`\n未知命令：${program.args.join(' ')}`));
  console.log(`运行 ${chalk.cyan('clawsync --help')} 查看可用命令\n`);
  process.exit(1);
});

// 无参数时展示帮助
if (process.argv.length <= 2) {
  program.help();
}

program.parse(process.argv);
