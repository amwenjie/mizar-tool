import { spawnSync } from "node:child_process";
import chokidar from "chokidar";
import { cyan, red } from "colorette";
import Logger from "../libs/Logger.js";
import TaskBase from "../libs/TaskBase.js";
import { HelperTask } from "./HelperTask.js";

const log = Logger("ShellTask");
export class ShellTask extends TaskBase {
    constructor(src = ".", taskName = "ShellTask") {
        super(taskName);
        this.src = src;
    }

    private exec(cli): void|Error {
        // Use inherited stdio instead of execSync: piping the child's output
        // buffers everything, deadlocks on large output and fails in
        // restricted environments (e.g. sandboxes that forbid pipe creation).
        const result = spawnSync(cli, {
            cwd: this.rootPath,
            shell: true,
            stdio: "inherit",
        });
        if (result.error) {
            log.error(red(`${cyan(this.getCmdName())} spawn error: ${result.error.message}`));
            throw new Error(cyan(this.getCmdName()) + " 无法执行命令:" + cli);
        }
        if (typeof result.status === "number" && result.status !== 0) {
            const msg = cyan(this.getCmdName())
                + ` 执行失败(exit ${result.status}),请检查代码或命令:` + cli;
            log.error(red(msg));
            throw new Error(msg);
        }
    }

    protected async compile(cmd: string, ...args): Promise<void> {
        log.info("->", cyan(this.getCmdName()), HelperTask.taking());
        const cli = [
            cmd,
            ...args,
            this.src
        ].join(" ");
        log.info(cyan(this.getCmdName()), "start", "cwd:", this.rootPath, "cli:", cli);
        this.exec(cli);
        
        if (this.isWatchMode) {
            this.watcher = chokidar
                .watch(this.src, {
                    interval: 600,
                })
                .on('change', path => {
                    log.info(cyan(this.getCmdName()), " file change: ", path, " re-run shell");
                    this.exec(cli);
                });
            log.info(cyan(this.getCmdName()), "start watching ", this.src);
        }
        return Promise.resolve();
    }
}

export default ShellTask;
