#! /usr/bin/env node
import { green, red } from "colorette";
import fs from "fs-extra";
import path from "node:path";
import type { ModuleFederationPluginOptions } from "webpack/lib/container/ModuleFederationPlugin.js";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import ConfigHelper from "./libs/ConfigHelper.js";
import Logger from "./libs/Logger.js";
import { CopyTask } from "./task/CopyTask.js";
import { HelperTask } from "./task/HelperTask.js";
import { IsomorphicPack } from "./task/IsomorphicPack.js";
import { ModuleFederatePack } from "./task/ModuleFederatePack.js";
import { PackageInfo } from "./task/PackageInfo.js";
import { PublishTask } from "./task/PublishTask.js";
import { RemoteServerPack } from "./task/RemoteServerPack.js";
import { ServerApiPack } from "./task/ServerApiPack.js";
import { ServerPack } from "./task/ServerPack.js";
import { StandalonePack } from "./task/StandalonePack.js";
import { TypeCheckTask } from "./task/TypeCheckTask.js";
import { cliArgv } from "./interface.js";

const log = Logger("ProjectBuild");

export class ProjectBuild {
    private isDebugMode = false;
    private isWatchMode = false;
    private isRunServerMode = false;
    private isPublishMode = false;
    private isAnalyzMode = false;
    private isOnlyStandalone = false;
    private isHotReload = false;

    public async start() {
        try {
            await this.build();
            if (this.isPublishMode) {
                await this.publish();
            }
        } catch (e) {
            log.error(red("ProjectBuild error: "), e);
            process.exitCode = 1;
        }
    }

    public setAnalyzMode(isAnalyzMode: boolean) {
        this.isAnalyzMode = isAnalyzMode;
    }

    public setDebugMode(isDebugMode: boolean) {
        this.isDebugMode = isDebugMode;
    }

    public setWatchMode(isWatchMode: boolean) {
        this.isWatchMode = isWatchMode;
    }

    public setPublishModel(isPublishMode: boolean) {
        this.isPublishMode = isPublishMode;
    }

    public setRunServerMode(isRunServerMode: boolean) {
        this.isRunServerMode = isRunServerMode;
    }

    public setOnlyStandalone(isOnlyStandalone: boolean) {
        this.isOnlyStandalone = isOnlyStandalone;
    }

    public setHotReloadMode(isHotReload: boolean) {
        this.isHotReload = isHotReload;
    }

    private async publish() {
        await new PublishTask().run();
    }

    private async build() {
        // 环境准备
        const task = new HelperTask();
        task.setDebugMode(this.isDebugMode);
        task.start();
        let typeCheck: Promise<void> | null = null;
        let typeCheckError: unknown = null;
        try {
            // 1 clean
            await task.cleanAsync();
            if (!this.isOnlyStandalone) {
                const packageInfo = new PackageInfo();
                packageInfo
                    .setDebugMode(this.isDebugMode)
                    .setWatchMode(this.isWatchMode);
                await packageInfo.run();
                const copyTask = new CopyTask("./config", "./config");
                copyTask.setDebugMode(this.isDebugMode);
                await copyTask.run();
                // Type checking runs once, in parallel with the compilations.
                // ts-loader is transpileOnly in every compiler.
                typeCheck = new TypeCheckTask()
                    .setDebugMode(this.isDebugMode)
                    .setWatchMode(this.isWatchMode)
                    .run()
                    .catch((error) => {
                        typeCheckError = error;
                    });
                // 2. 编译./src/isomorphic 代码
                const isomorphicClientPack = new IsomorphicPack();
                isomorphicClientPack
                    .setDebugMode(this.isDebugMode)
                    .setWatchMode(this.isWatchMode)
                    .setAnalyzMode(this.isAnalyzMode);
                isomorphicClientPack.setHotReloadMode(this.isDebugMode && this.isHotReload);
                await isomorphicClientPack.run();
                const shouldServerApiBuild = ConfigHelper.get("serverapi", false);
                if (shouldServerApiBuild) {
                    if (fs.existsSync(path.resolve("./src/server/apis"))) {
                        // 3. 编译./src/server/apis 服务端api代码
                        const serverApiPack = new ServerApiPack();
                        serverApiPack
                            .setWatchMode(this.isWatchMode)
                            .setDebugMode(this.isDebugMode);
                        await serverApiPack.run();
                    } else {
                        throw new Error("server apis config is turned on, but server/apis path not exist.");
                    }
                }
                // 4. 编译module federation 代码
                const shouldModuleFederateBuild = ConfigHelper.get("federation", false) as ModuleFederationPluginOptions;
                if (shouldModuleFederateBuild && shouldModuleFederateBuild.exposes) {
                    const moduleFederatePack = new ModuleFederatePack();
                    moduleFederatePack
                        .setDebugMode(this.isDebugMode)
                        .setWatchMode(this.isWatchMode)
                    await moduleFederatePack.run();

                    // M1: generate the bundled remote server entry + manifest
                    // from exposes. The client manifest section is produced by
                    // ModuleFederatePack; this task adds the server section.
                    const remoteServerPack = new RemoteServerPack();
                    await remoteServerPack.run();
                }

                if (fs.existsSync(path.resolve("./src/server"))) {
                    // 5. 编译./src/server 服务端代码
                    const serverPack = new ServerPack();
                    serverPack
                        .setAutoRun(this.isRunServerMode)
                        .setDebugMode(this.isDebugMode)
                        .setWatchMode(this.isWatchMode);
                    serverPack.setHotReloadMode(this.isDebugMode && this.isHotReload);
                    await serverPack.run();
                }
            }
            const shouldStandaloneBuild = ConfigHelper.get("standalone", false);
            if (shouldStandaloneBuild) {
                if (fs.existsSync(path.resolve("./src/standalone"))) {
                    // 6. 编译./src/standalone 代码 
                    const standalonePack = new StandalonePack();
                    standalonePack
                        .setDebugMode(this.isDebugMode)
                        .setWatchMode(this.isWatchMode);
                    await standalonePack.run();
                }  else {
                    throw new Error("standalone config is turned on, but src/standalone path not exist.");
                }
            } else if (this.isOnlyStandalone) {
                throw new Error("the value of 'standalone' field must be an object in ./config/configure.json while build with --ost argument")
            }
            if (typeCheck) {
                await typeCheck;
                if (typeCheckError) {
                    throw typeCheckError;
                }
            }
            console.log(green("build success"));
        } catch (e) {
            log.error(red("ProjectBuild has error: "), e);
        }
        task.end();
    }
}

(async () => {
    const projectBuild = new ProjectBuild();
    const argv:cliArgv = yargs(hideBin(process.argv)).argv as cliArgv;
    if (argv.debug) {
        projectBuild.setDebugMode(true);
    }
    if (argv.watch) {
        projectBuild.setWatchMode(true);
    }
    if (argv.runServer) {
        projectBuild.setRunServerMode(true);
    }
    if (argv.hotReload) {
        projectBuild.setHotReloadMode(true);
    }
    if (argv.analyz) {
        projectBuild.setAnalyzMode(true);
    }
    if (argv.onlystandalone) {
        projectBuild.setOnlyStandalone(true);
    }
    // if (argv.publish) {
    //     projectBuild.setPublishModel(true);
    // }
    try {
        await projectBuild.start();
    } catch {
        process.exit(1);
    }
})();
