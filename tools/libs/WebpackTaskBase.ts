import { bold, cyan, red, white, yellow } from "colorette";
import fs from "fs-extra";
import path from "node:path";
import { pathToFileURL } from "node:url";
import webpack, {
    type Configuration,
    type Stats,
    type WebpackError,
} from "webpack";
import { merge } from "webpack-merge";
import WebpackDevServer from "webpack-dev-server";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import ConfigHelper from "./ConfigHelper.js";
import clientBase from "../config/client.base.js";
import serverBase from "../config/server.base.js";
import { cliArgv } from "../interface.js";
import HelperTask from "../task/HelperTask.js";
import Logger from "./Logger.js";
import TaskBase from "./TaskBase.js";

const log = Logger("WebpackTaskBase");
const argv:cliArgv = yargs(hideBin(process.argv)).argv as cliArgv;
const hooksName = "alcor-webpack-task-base";

const taskCuzConfFileNameMap = {
    "IsomorphicPack": "client",
    "ModuleFederatePack": "mf",
    "StandalonePack": "standalone",
    "ServerApiPack": "api",
    "ServerPack": "server",
}

export class WebpackTaskBase extends TaskBase {
    private helperTask: HelperTask;
    private static compileQueue: any[] = [];
    private static compileDoneCallback: any[] = [];
    protected index = 0;
    public isHotReload = false;

    constructor(taskName = "WebpackTaskBase") {
        super(taskName);
        this.helperTask = new HelperTask();
        this.index = WebpackTaskBase.compileQueue.length;
        WebpackTaskBase.compileQueue.push({
            state: false,
            hash: "",
        });
    }

    private compileInvalid(fileName, changeTime) {
        const context = WebpackTaskBase.compileQueue[this.index];
        if (context) {
            context.state = false;
            log.info(`${cyan(this.getCmdName())}, file change: ${fileName}`, Date.now());
        }
    }
    
    private compileWatchRun() {
        const context = WebpackTaskBase.compileQueue[this.index];
        if (context) {
            context.state = false;
        }
    }

    private async compileDone(stats: Stats): Promise<void> {
        const context = WebpackTaskBase.compileQueue[this.index];
        if (context) {
            await this.done();
            context.state = true;
            context.hash = stats.hash;
        }
    }

    private isAllCompileDone() {
        const result = WebpackTaskBase.compileQueue.every(context => context && context.state === true);
        return result;
    }

    /**
     * Mark this task as complete without running webpack. Used when a task is
     * intentionally a no-op (e.g. a pure MPA has no client entries), so the
     * shared compile queue still converges and done-callbacks can run.
     */
    protected markSkipped(): void {
        const context = WebpackTaskBase.compileQueue[this.index];
        if (context) {
            context.state = true;
            context.hash = "skipped";
        }
    }
    
    private printCompileResult(stats: Stats): void {
        // stats.toJson() without options serializes the entire compilation
        // (modules/chunks/sources), which is expensive on large builds. Only
        // pull the error/warning lists.
        if (stats.hasErrors()) {
            const info = stats.toJson({ all: false, errors: true });
            const errors = info.errors || [];
            this.helperTask.sendMessage(this.getCmdName(), `代码有${errors.length}个错误`);
            errors.forEach(error => {
                log.error([
                    error.moduleName ? white("\n" + error.moduleName) : "",
                    red("\n  " + error.message),
                ].join(""));
                log.info(error);
            });
            // 非watch模式直接抛异常
            if (this.isDebugMode === false) {
                const message = cyan(this.getCmdName()) + ".fail";
                throw new Error(message);
            }
        }

        if (stats.hasWarnings()) {
            // 有警告
            if (this.isDebugMode === true) {
                const info = stats.toJson({ all: false, warnings: true });
                const warnings = info.warnings || [];
                const showWarnList = warnings.filter(warning => {
                    return !(
                        /dependency\s+is\s+an\s+expression/.test(warning.message)
                    );
                });
                showWarnList.forEach(warning => {
                    log.warn([
                        warning.moduleName ? white("\n" + warning.moduleName) : "",
                        yellow("\n  " + warning.message),
                    ].join(""));
                    log.info(warning);
                });
                (warnings.length - showWarnList.length) > 0 && this.helperTask.sendMessage(this.getCmdName(), "代码有警告");
            }
        }

        // 完成
        this.helperTask.sendMessage(this.getCmdName(), "编译结束:" + this.count++);

        if (stats && (argv.verbose || argv.debug)) {
            log.info(stats.toString({
                chunks: argv.verbose,
                colors: true
            }));
        }
    }

    protected compileFinishedCallback(fn) {
        WebpackTaskBase.compileDoneCallback.push(fn);
    }

    /**
     * webpack treats node_modules as immutable and would keep a stale mizar
     * after `sync-framework` replaces it. Instead of disabling that
     * optimization, fold the framework build timestamp into the cache version:
     * a framework change invalidates the whole cache, which only happens during
     * local framework development.
     */
    private getFrameworkCacheVersion(): string {
        const latestMtime = (root: string): number => {
            let latest = 0;
            const walk = (dir: string, depth: number) => {
                if (depth > 6) {
                    return;
                }
                let entries: fs.Dirent[];
                try {
                    entries = fs.readdirSync(dir, { withFileTypes: true });
                } catch {
                    return;
                }
                for (const entry of entries) {
                    const full = path.join(dir, entry.name);
                    try {
                        const stat = fs.statSync(full);
                        latest = Math.max(latest, stat.mtimeMs);
                        if (entry.isDirectory() && entry.name !== "node_modules") {
                            walk(full, depth + 1);
                        }
                    } catch {
                        // ignore vanished files
                    }
                }
            };
            walk(root, 0);
            return latest;
        };
        const mizarMtime = latestMtime(path.resolve("node_modules/mizar"));
        const alcorMtime = latestMtime(path.resolve("node_modules/alcor/tools"));
        return `${Math.round(mizarMtime)}-${Math.round(alcorMtime)}`;
    }

    private getCacheConfig(): any {
        if (this.isDebugMode) {
            return { type: "memory" };
        }
        const cacheDirectory = path.resolve("node_modules/.cache/alcor", this.taskName);
        const configFiles = [
            path.resolve("tsconfig.json"),
            path.resolve("config/configure.json"),
            path.resolve("config/app.json"),
        ].filter(file => fs.existsSync(file));
        return {
            type: "filesystem",
            cacheDirectory,
            version: this.getFrameworkCacheVersion(),
            name: `alcor-${this.taskName}-${process.env.NODE_ENV || "production"}`,
            buildDependencies: {
                config: configFiles,
            },
        };
    }

    protected getCompileConfig(config: Configuration): Configuration  {
        const innerConf = merge({}, (/server/i.test(this.taskName) ? serverBase : clientBase)(this.isDebugMode, this.isHotReload), config);
        if (!innerConf.cache) {
            innerConf.cache = this.getCacheConfig();
        }
        return innerConf;
    }

    protected async compile(innerConf: webpack.Configuration): Promise<void|Error> {
        let finalConf = this.getCompileConfig(innerConf);
        const cuzConfigPath = path.resolve(`./webpack.config/${taskCuzConfFileNameMap[this.taskName]}.js`);
        if (fs.existsSync(cuzConfigPath)) {
            // pathToFileURL handles Windows drive letters/backslashes correctly;
            // a hand-built "file:///" + path string breaks on Windows.
            const cuzConf: (conf: Configuration) => Configuration =
                (await import(pathToFileURL(cuzConfigPath).href)).default;
            if (typeof cuzConf === "function") {
                finalConf = merge(finalConf, cuzConf(finalConf));
            }
        }
        if (argv.verbose || argv.debug) {
            log.info("compile", { config: JSON.stringify(finalConf) });
        }
        return new Promise((resolve, reject) => {
            const compiler = webpack(finalConf);
            compiler.hooks.invalid.tap(hooksName, (fileName, changeTime) => {
                this.compileInvalid(fileName, changeTime);
            });
            compiler.hooks.watchRun.tapAsync(hooksName, (compiler, callback = () => {}) => {
                this.compileWatchRun();
                callback();
            });
            compiler.hooks.done.tapAsync(hooksName, async (stats: Stats, callback = () => {}) => {
                log.info(cyan(this.getCmdName()), "done, newhash: ", stats.hash, " , oldhash: ", WebpackTaskBase.compileQueue[this.index].hash);
                await this.compileDone(stats);
                callback();
            });

            if (this.taskName === "IsomorphicPack" && this.isHotReload) {
                const wds = new WebpackDevServer({
                    devMiddleware: {
                        stats: false,
                    },
                    headers: {
                        "Access-Control-Allow-Origin": "*",
                    },
                    hot: true,
                    port: 9000,
                    static: `/${ConfigHelper.getPublicPath()}client`,
                    ...(finalConf.devServer || {})
                }, compiler);
                wds.start().then(() => {
                    process.on('exit', () => {
                        log.warn('hmr server 关闭');
                        wds.stop();
                    });
                    resolve();
                }).catch(reject);
                return;
            }

            const compileCallback = async (error: WebpackError|null|undefined, stats?: Stats): Promise<void> => {
                if (error) {
                    this.helperTask.sendMessage(this.getCmdName(), "webpack执行出错");
                    log.error(cyan(this.getCmdName()), ` > ${red(bold("webpack error:"))}`);
                    log.error(error.stack || error);
                    if (error.details) {
                        log.error(error.details);
                    }
                    reject(error);
                    return;
                }
                try {
                    stats && this.printCompileResult(stats);
                    if (this.isAllCompileDone()) {
                        while (WebpackTaskBase.compileDoneCallback.length) {
                            await WebpackTaskBase.compileDoneCallback.shift()();
                        }
                    }
                } catch (e) {
                    reject(e);
                    return;
                }
                resolve();
            };

            if (this.isWatchMode) {
                this.watcher = compiler.watch({
                    ignored: /[\\/]node_modules[\\/]|[\\/]dist[\\/]|\.d\.ts$|\.js\.map$|\.css\.map$/i,
                    aggregateTimeout: 600,
                }, compileCallback as any);
            } else {
                compiler.run((error: Error | null, stats?: Stats) => {
                    compileCallback(error as WebpackError | null | undefined, stats).finally(() => {
                        // Close only after the compilation settled: closing a
                        // compiler before run() finishes can drop its cache and
                        // leave the process with open handles.
                        compiler.close((closeError) => {
                            if (closeError) {
                                log.warn(cyan(this.getCmdName()), "compiler close error", closeError);
                            }
                        });
                    });
                });
            }
        });
    }

    protected getEnvDef(): "development"|"production" {
        return this.isDebugMode ? "development" : "production";
    }
}

export default WebpackTaskBase;
