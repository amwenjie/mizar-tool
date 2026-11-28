import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "fs-extra";
import path from "node:path";
import { cyan, red } from "colorette";
import Logger from "../libs/Logger.js";
import TaskBase from "../libs/TaskBase.js";

const log = Logger("TypeCheckTask");

/**
 * One TypeScript type check per build.
 *
 * Every webpack compiler used to run ts-loader with a full program, so a
 * 4-compiler build type-checked the same files 4 times. Now ts-loader runs in
 * transpileOnly mode and this task runs `tsc --noEmit` exactly once, in
 * parallel with the build. Type errors still fail a production build.
 */
export class TypeCheckTask extends TaskBase {
    constructor(taskName = "TypeCheckTask") {
        super(taskName);
    }

    private resolveTsc(): string | null {
        const candidates: string[] = [];
        try {
            const appRequire = createRequire(path.join(process.cwd(), "package.json"));
            candidates.push(path.join(path.dirname(appRequire.resolve("typescript/package.json")), "bin/tsc"));
        } catch {
            // app does not depend on typescript directly
        }
        try {
            const ownRequire = createRequire(import.meta.url);
            candidates.push(path.join(path.dirname(ownRequire.resolve("typescript/package.json")), "bin/tsc"));
        } catch {
            // ignore
        }
        return candidates.find(candidate => fs.existsSync(candidate)) || null;
    }

    protected async compile(): Promise<void | Error> {
        if (this.isWatchMode) {
            // Watch builds type-check lazily; a separate watcher would duplicate
            // the compiler's work on every keystroke.
            return;
        }
        const tsconfig = path.resolve("tsconfig.json");
        if (!fs.existsSync(tsconfig)) {
            log.warn(cyan(this.getCmdName()), "no tsconfig.json, skip type check");
            return;
        }
        const tsc = this.resolveTsc();
        if (!tsc) {
            log.warn(cyan(this.getCmdName()), "typescript not found, skip type check");
            return;
        }
        log.info("->", cyan(this.getCmdName()), "tsc --noEmit");
        await new Promise<void>((resolve, reject) => {
            const child = spawn(process.execPath, [
                tsc,
                "-p",
                tsconfig,
                "--noEmit",
                "--pretty",
                "false",
                // Application code must type-check; third-party d.ts files are
                // not our build's responsibility (and @types/node can lag the
                // TypeScript version installed by alcor).
                "--skipLibCheck",
            ], {
                cwd: process.cwd(),
                stdio: "inherit",
            });
            child.on("error", (error) => reject(error));
            child.on("exit", (code) => {
                if (code === 0) {
                    resolve();
                    return;
                }
                reject(new Error(red(`type check failed (exit ${code})`)));
            });
        });
    }
}

export default TypeCheckTask;
