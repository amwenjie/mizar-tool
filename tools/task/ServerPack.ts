import { cyan } from "colorette";
import fs from "fs-extra";
import path from "node:path";
import type { Configuration } from "webpack";
import {
    type webpackPluginsType,
    type webpackRulesType,
} from "../interface.js";
import ConfigHelper from "../libs/ConfigHelper.js";
import getGlobalConfig, {
    assetModuleFilename,
    devLocalIdentName,
    prodLocalIdentName,
    type IGlobalConfig,
} from "../libs/getGlobalConfig.js";
import Logger from "../libs/Logger.js";
import { shouldSourceModuled, } from "../libs/Utils.js";
import { WebpackTaskBase } from "../libs/WebpackTaskBase.js";
import { getStatefulInjectRule } from "../config/stateful-inject.js";
import { HelperTask } from "./HelperTask.js";
import RunServer from "./RunServer.js";
const log = Logger("ServerPack");
let timeout;

export class ServerPack extends WebpackTaskBase {
    private globalConfig: IGlobalConfig;
    private autoRun = false;
    private debugPort = 0;

    constructor(taskName = "ServerPack") {
        super(taskName);
        this.globalConfig = getGlobalConfig();
        this.src = path.resolve("./src/server/index");
        this.dist = path.resolve(`${this.globalConfig.rootOutput}`);
    }

    private getPlugins(): webpackPluginsType[] {
        // Pages that use loadable(() => import(...)) are emitted as server
        // chunks and loaded on demand; no maxChunks:1 any more.
        return [];
    }
    
    private getCssLoaders(isDebugMode: boolean, extraLoaders: any[] = []): webpackRulesType[] {
        const loaders: webpackRulesType[] = [];
        let localIdentName = prodLocalIdentName;
        let sourceMap = false;
        if (isDebugMode) {
            localIdentName = devLocalIdentName;
            sourceMap = true;
        }
        return loaders.concat([
            {
                loader: "css-loader",
                options: {
                    esModule: true,
                    importLoaders: 1 + extraLoaders.length,
                    sourceMap,
                    modules: {
                        auto: shouldSourceModuled,
                        localIdentName: localIdentName,
                        exportLocalsConvention: "camel-case-only",
                        namedExport: true,
                        exportOnlyLocals: true
                    },
                },
            },
            {
                loader: "postcss-loader",
                options: Object.assign(
                    {
                        postcssOptions: {
                            plugins: [
                                "postcss-preset-env",
                            ],
                        },
                    },
                    ConfigHelper.get("postcss-loader", {}),
                ),
            },
        ], extraLoaders);
    }

    private getRules(isDebugMode: boolean): webpackRulesType[] {
        const rules: webpackRulesType[] = [];
        rules.push(getStatefulInjectRule());
        rules.push({
            test: /\.css$/i,
            use: this.getCssLoaders(isDebugMode),
            type: "javascript/auto",
        });
        rules.push({
            test: /\.less$/i,
            use: this.getCssLoaders(isDebugMode, [
                {
                    loader: "less-loader",
                    options: Object.assign(
                            {
                            sourceMap: isDebugMode,
                        },
                        ConfigHelper.get("less-loader", {}),
                    ),
                },
            ]),
            type: "javascript/auto",
        });
        rules.push({
            test: /\.s[ac]ss$/i,
            use: this.getCssLoaders(isDebugMode, [
                {
                    loader: "sass-loader",
                    options: Object.assign(
                        {
                            sourceMap: isDebugMode,
                        },
                        ConfigHelper.get("sass-loader", {}),
                    ),
                },
            ]),
            type: "javascript/auto",
        });
        rules.push({
            test: /\.(ico|jpg|jpeg|png|gif|eot|otf|webp|svg|ttf|woff|woff2)(\?.*)?$/i,
            // asset/resource + emit:false: the file already exists in the
            // client build, SSR only needs the browser URL. publicPath makes
            // that URL point at the client asset root (CDN when configured).
            type: "asset/resource",
            generator: {
                filename: assetModuleFilename,
                publicPath: ConfigHelper.getClientPublicPath(this.isDebugMode),
                emit: false,
            },
        });
        return rules;
    }

    protected async done(): Promise<void> {
        // console.log(green(`${cyan(this.getCmdName())} task completed.\n`));
        this.compileFinishedCallback(async (): Promise<void> => {
            if (this.autoRun === true && this.isDebugMode === true) {
                const serverEntry = "index.js";
                if (timeout) {
                    clearTimeout(timeout);
                }
                timeout = setTimeout(async () => {
                    await RunServer(serverEntry, this.debugPort);
                }, 800);
            }
        });
    }

    public setAutoRun(autoRun = true): ServerPack {
        this.autoRun = autoRun;
        this.debugPort = ConfigHelper.get("debugPort", 0) as number;
        log.info("debugPort", this.debugPort);
        return this;
    }

    protected async compile(): Promise<void|Error> {
        log.info("->", cyan(this.getCmdName()), HelperTask.taking());
        const config: Configuration = {
            entry: { "index": this.src },
            resolve: {
                alias: {
                    // Server pages are split into chunks; @loadable's requireSync
                    // cannot resolve a nested loadable that has not been loaded
                    // yet. mizar's shim suspends on requireAsync instead and
                    // registers the client chunk with the request's extractor.
                    "@loadable/component": "mizar/server/libs/serverLoadable",
                },
            },
            module: {
                parser: {
                    javascript: {
                        commonjsMagicComments: true,
                    },
                },
                rules: this.getRules(this.isDebugMode),
            },
            name: this.taskName,
            output: {
                path: this.dist,
                chunkFilename: "server-chunks/[name]_[contenthash:8].js",
                chunkFormat: "module",
            },
            plugins: this.getPlugins(),
            optimization: {
                splitChunks: false,
                minimize: false,
            },
        };
        await super.compile(config);
    }
    
    public setHotReloadMode(isHotReload) {
        this.isHotReload = isHotReload;
        return this;
    }
}

export default ServerPack;
