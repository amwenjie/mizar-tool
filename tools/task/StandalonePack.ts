import { cyan, yellow } from "colorette";
import CssMinimizerPlugin from "css-minimizer-webpack-plugin";
import fs from "fs-extra";
import klaw from "klaw";
import MiniCssExtractPlugin from "mini-css-extract-plugin";
import path from "node:path";
import TerserJSPlugin from "terser-webpack-plugin";
import type {
    EntryOptions,
    Configuration,
    EntryObject,
} from "webpack";
import { BundleAnalyzerPlugin } from "webpack-bundle-analyzer";
import type { webpackPluginsType } from "../interface.js";
import ConfigHelper from "../libs/ConfigHelper.js";
import getGlobalConfig, { type IGlobalConfig } from "../libs/getGlobalConfig.js";
import StandaloneManifestPlugin from "../libs/plugins/standalone-manifest-plugin/index.js";
import Logger from "../libs/Logger.js";
import { checkIsLegalIdentifier } from "../libs/Utils.js";
import { WebpackTaskBase } from "../libs/WebpackTaskBase.js";
import { HelperTask } from "./HelperTask.js";

export type StandaloneMode = "external" | "independent" | "shared";

export interface IPartialConf {
    entry: EntryObject;
    output: {
        filename: string;
        path: string;
        assetModuleFilename: string;
        library?: unknown;
    };
}

const log = Logger("StandalonePack");
const RESERVED_STANDALONE_KEYS = new Set(["mode", "externals", "shared"]);

export class StandalonePack extends WebpackTaskBase {
    private globalConfig: IGlobalConfig;

    constructor(taskName = "StandalonePack") {
        super(taskName);
        this.globalConfig = getGlobalConfig();
        this.src = path.resolve("./src/standalone");
        this.dist = path.resolve(`${this.rootPath}${this.globalConfig.staticOutput}/standalone`);
    }

    private getStandaloneConfig(): any {
        return ConfigHelper.get("standalone", false);
    }

    private getMode(config: any): StandaloneMode {
        const explicit = config && typeof config === "object" ? config.mode : undefined;
        if (explicit) {
            if (explicit !== "external" && explicit !== "independent" && explicit !== "shared") {
                throw new Error(`standalone.mode must be external | independent | shared, got: ${explicit}`);
            }
            return explicit;
        }
        return config.externals ? "external" : "independent";
    }

    private sanitizeExportName(raw: string): string {
        let name = raw.replace(/[^A-Za-z0-9_$]/g, "_");
        if (!/^[A-Za-z_$]/.test(name)) {
            name = `_${name}`;
        }
        return name;
    }

    private getDefaultExportName(entryKey: string): string {
        const pkgName = ConfigHelper.getPackageName() || "standalone";
        return this.sanitizeExportName(`${pkgName}_${entryKey}`);
    }

    private scan(mode: StandaloneMode, config: any): Promise<EntryObject> {
        return new Promise((resolve, reject) => {
            const entries: EntryObject = {};
            if (mode === "shared") {
                const shared = config.shared;
                if (!Array.isArray(shared) || shared.length === 0) {
                    reject(new Error("standalone.mode=shared requires a non-empty standalone.shared array"));
                    return;
                }
                entries["shared"] = {
                    import: shared,
                };
            }
            if (!fs.existsSync(this.src)) {
                log.warn(yellow(`standalone pack build 入口目录不存在：, ${this.src}`));
                resolve(entries);
                return;
            }
            const walk = klaw(this.src);
            walk.on("data", (state) => {
                const src = state.path;
                const isFile = state.stats.isFile();
                if (isFile && /\.tsx?$|\.js$/i.test(src)) {
                    const entryKey = src.replace(path.resolve(this.src), "")
                        .replace(".tsx", "")
                        .replace(".ts", "")
                        .replace(".js", "")
                        .replace(/\\/g, "/")
                        .replace(/^\//, "");
                    if (!entryKey || entryKey === "shared") {
                        return;
                    }
                    entries[entryKey] = {
                        import: src,
                        ...(mode === "shared" ? { dependOn: "shared" } : {}),
                    };
                }
            });
            walk.on("end", () => {
                log.info("StandalonePack.entryScan.end", path.resolve(this.rootPath));
                log.info("StandalonePack.entryScan.entries", entries);
                resolve(entries);
            });
            walk.on("error", (error) => {
                reject(error);
            });
        });
    }

    private getOptimization() {
        return {
            minimizer: [
                new TerserJSPlugin({
                    terserOptions: {
                        format: {
                            comments: false,
                        },
                    },
                    extractComments: false,
                }),
                new CssMinimizerPlugin(),
            ],
        };
    }

    private getPlugins(mode: StandaloneMode, config: any): webpackPluginsType[] {
        const plugins: webpackPluginsType[] = [];
        plugins.push(new MiniCssExtractPlugin({
            filename: "[name].css",
        }));
        plugins.push(new StandaloneManifestPlugin({
            mode,
            getExportName: (entryKey) => this.getExportName(entryKey, config),
            requiredGlobals: this.getRequiredGlobals(),
        }));
        if (this.isAnalyzMode) {
            plugins.push(new BundleAnalyzerPlugin({
                analyzerMode: this.isDebugMode ? "server" : "disabled",
                generateStatsFile: !this.isDebugMode,
                openAnalyzer: !!this.isDebugMode,
            }));
        }
        return plugins;
    }

    private getEntryAndOutputConfig(entry: EntryObject, config: any): IPartialConf {
        const returnedConfig: IPartialConf = {
            entry: {
                ...entry,
            },
            output: {
                filename: "[name].js",
                path: this.dist,
                assetModuleFilename: "assets/[name][ext][query]",
            },
        };

        for (const key of Object.keys(returnedConfig.entry)) {
            if (key === "shared") {
                continue;
            }
            const entryOptions = returnedConfig.entry[key] as EntryOptions;
            if (config === true) {
                entryOptions.library = {
                    name: this.getDefaultExportName(key),
                    type: "assign",
                };
                continue;
            }
            if (config && typeof config === "object"
                && !RESERVED_STANDALONE_KEYS.has(key)
                && config[key]) {
                const entryConfig = config[key];
                if (!entryConfig.name || !checkIsLegalIdentifier(entryConfig.name)) {
                    throw new Error(`the value of 'standalone["${key}"]["name"]' field should be a legal js identifier in ./config/configure.json `);
                }
                entryOptions.library = entryConfig;
            }
        }
        return returnedConfig;
    }

    private getExternalConfig() {
        const config = ConfigHelper.get("standalone.externals", false);
        if (typeof config === "object" && !Array.isArray(config)) {
            return [config];
        } else if (Array.isArray(config)) {
            return config;
        }
        return [];
    }

    private getRequiredGlobals(): string[] {
        const config = ConfigHelper.get("standalone.externals", false);
        if (config && typeof config === "object" && !Array.isArray(config)) {
            return Object.keys(config);
        }
        if (Array.isArray(config)) {
            return config.flatMap(item => (item && typeof item === "object") ? Object.keys(item) : []);
        }
        return [];
    }

    private getExportName(entryKey: string, config: any): string | undefined {
        if (config === true) {
            return this.getDefaultExportName(entryKey);
        }
        if (config && typeof config === "object" && !RESERVED_STANDALONE_KEYS.has(entryKey) && config[entryKey]) {
            return config[entryKey].name;
        }
        return undefined;
    }

    private async writeManifest(
        entries: EntryObject,
        mode: StandaloneMode,
        config: any,
    ): Promise<void> {
        const manifest: any = {
            mode,
            entries: {},
            requiredGlobals: this.getRequiredGlobals(),
        };
        for (const key of Object.keys(entries)) {
            if (key === "shared") {
                continue;
            }
            const js = `${key}.js`;
            const css = `${key}.css`;
            manifest.entries[key] = {
                js: fs.existsSync(path.resolve(this.dist, js)) ? js : undefined,
                css: fs.existsSync(path.resolve(this.dist, css)) ? css : undefined,
                exportName: this.getExportName(key, config),
                dependsOn: mode === "shared" ? ["shared.js"] : [],
            };
        }
        if (entries["shared"]) {
            manifest.shared = {
                js: fs.existsSync(path.resolve(this.dist, "shared.js")) ? "shared.js" : undefined,
                css: fs.existsSync(path.resolve(this.dist, "shared.css")) ? "shared.css" : undefined,
            };
        }
        await fs.outputJSON(path.resolve(this.dist, "standalone-manifest.json"), manifest, { spaces: 2 });
        log.info("standalone-manifest.json", manifest);
    }

    protected async compile(): Promise<void|Error> {
        const shouldStandaloneBuild = ConfigHelper.get("standalone", false);
        if (!shouldStandaloneBuild) {
            return;
        }
        log.info("->", "StandalonePack", HelperTask.taking());
        const rawConfig = this.getStandaloneConfig();
        const config = rawConfig === true ? true : (rawConfig || {});
        const mode = this.getMode(config);
        const entry: EntryObject = await this.scan(mode, config);
        if (!entry || Object.keys(entry).length === 0) {
            log.warn(yellow(`${cyan(this.getCmdName())}, scan emtpy entry`));
            return;
        }
        log.info(cyan(this.getCmdName()), "run.entry", entry);
        const finalConfig: Configuration = {
            ...this.getEntryAndOutputConfig(entry, config),
            externals: this.getExternalConfig(),
            name: this.taskName,
            plugins: this.getPlugins(mode, config),
            optimization: {
                splitChunks: false,
                ...this.getOptimization(),
            },
        } as Configuration;
        log.info(cyan(this.getCmdName()), "pack", finalConfig);
        await super.compile(finalConfig);
    }
}
export default StandalonePack;
