import LoadablePlugin from "@loadable/webpack-plugin";
import CopyWebpackPlugin from "copy-webpack-plugin";
import CssMinimizerPlugin from "css-minimizer-webpack-plugin";
import fs from "fs-extra";
import MiniCssExtractPlugin from "mini-css-extract-plugin";
import path from "node:path";
import ts from "typescript";
import TerserJSPlugin from "terser-webpack-plugin";
import type { Configuration } from "webpack";
import { BundleAnalyzerPlugin } from "webpack-bundle-analyzer";
import { merge } from "webpack-merge";
import { getLintPlugins } from "../config/base.js";
import clientBase from "../config/client.base.js";
import sharePlugin from "../config/share.plugin.js";
import type { webpackPluginsType } from "../interface.js";
import ConfigHelper from "../libs/ConfigHelper.js";
import getGlobalConfig, { assetModuleFilename, type IGlobalConfig } from "../libs/getGlobalConfig.js";
import Logger from "../libs/Logger.js";
import { WebpackTaskBase } from "../libs/WebpackTaskBase.js";
import { HelperTask } from "./HelperTask.js";

const log = Logger("IsomorphicPack");

export class IsomorphicPack extends WebpackTaskBase {
    private clientEntrySrc = "src/isomorphic/index";
    private globalConfig: IGlobalConfig;

    constructor(taskName = "IsomorphicPack") {
        super(taskName);
        this.globalConfig = getGlobalConfig();
        this.src = path.resolve(`${this.rootPath}${this.clientEntrySrc}`);
        this.dist = path.resolve(`${this.rootPath}${this.globalConfig.clientOutput}`);
    }

    /**
     * Each .ts/.tsx file directly under src/isomorphic is an Entry; the file
     * basename is the entry id. Subdirectories (pages, routers, common…) are
     * never entries.
     */
    private getIsomorphicEntryFiles(): Record<string, string> {
        const dir = path.resolve(this.rootPath, "src/isomorphic");
        const files: Record<string, string> = {};
        if (!fs.existsSync(dir)) {
            return files;
        }
        for (const name of fs.readdirSync(dir)) {
            const file = path.join(dir, name);
            if (!fs.statSync(file).isFile()) {
                continue;
            }
            if (!/\.(ts|tsx)$/i.test(name) || /\.d\.ts$/i.test(name)) {
                continue;
            }
            files[name.replace(/\.(ts|tsx)$/i, "")] = file;
        }
        return files;
    }

    /**
     * Read the literal `render` value from `defineEntry({...})`.
     *
     * A server-only entry (pure MPA) must not be compiled into a browser
     * bundle: its pages may import server-only modules, and the browser route
     * table is built from ServerRoutes instead. The scan is a build-time
     * metadata read, not a runtime rule.
     */
    private getEntryRender(file: string): string | undefined {
        let code: string;
        try {
            code = fs.readFileSync(file, "utf-8");
        } catch {
            return undefined;
        }
        const source = ts.createSourceFile(
            file,
            code,
            ts.ScriptTarget.Latest,
            true,
            /\.tsx$/i.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
        );
        let render: string | undefined;
        const visit = (node: ts.Node): void => {
            if (ts.isCallExpression(node)
                && ts.isIdentifier(node.expression)
                && node.expression.text === "defineEntry") {
                const arg = node.arguments[0];
                if (arg && ts.isObjectLiteralExpression(arg)) {
                    for (const property of arg.properties) {
                        if (ts.isPropertyAssignment(property)
                            && ts.isIdentifier(property.name)
                            && property.name.text === "render"
                            && ts.isStringLiteral(property.initializer)) {
                            render = property.initializer.text;
                        }
                    }
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(source);
        return render;
    }

    private getEntries(): Record<string, string | string[]> {
        // No generated module is prepended: remotes are resolved at runtime
        // from window.__REMOTES__ by RemoteBoundary, so an app entry is exactly
        // the user's src/isomorphic/<app>.ts(x).
        const files = this.getIsomorphicEntryFiles();
        const entries: Record<string, string | string[]> = {};
        for (const [name, file] of Object.entries(files)) {
            if (this.getEntryRender(file) === "server") {
                log.info(`entry "${name}" is render: "server"; skip client bundle`);
                continue;
            }
            entries[name] = file;
        }
        if (Object.keys(entries).length === 0) {
            log.info("no client entries found; this build is server-only/MPA");
        }
        log.info("IsomorphicPack.entries", entries);
        return entries;
    }

    private getOptimization() {
        return {
            runtimeChunk: {
                name: "runtime",
            },
            splitChunks: {
                // chunks: "all",
                cacheGroups: {
                    libBase: {
                        test: /[\\/](?:core-js|raf|react(?:-[^\\/]+)?|redux(?:-[^\\/]+)?)[\\/]/,
                        name: "lib",
                        priority: 30,
                        chunks: "all",
                        // maxSize: 204800,
                    },
                    nmDeps: {
                        test: /[\\/]node_modules[\\/]/,
                        name: "nmdeps",
                        priority: 20,
                        chunks: "all",
                        reuseExistingChunk: true,
                        // maxSize: 204800,
                    },
                    common: {
                        name: "common",
                        minChunks: 2,
                        chunks: "initial",
                        reuseExistingChunk: true,
                    },
                },
            },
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

    private getPlugins(): webpackPluginsType[] {
        const plugins: webpackPluginsType[] = [];
        plugins.push(new MiniCssExtractPlugin({
            filename: this.isDebugMode ? "[name]_bundle.css" : "[name]_[contenthash:8].css",
            // chunkFilename: "[name]-chunk-[id]_[contenthash:8].css",
        }));
        if (fs.existsSync(path.resolve(this.rootPath, "src/public"))) {
            plugins.push(new CopyWebpackPlugin({
                patterns: [
                    {
                        context: "src",
                        from: "public/**/*",
                    },
                ],
            }));
        }
        plugins.push(...sharePlugin.remoteMfPlugin);
        const relativePath = path.relative(this.globalConfig.clientOutput, this.globalConfig.rootOutput);
        plugins.push(new LoadablePlugin({
            filename: `${relativePath}/loadable-stats.json`,
            writeToDisk: true,
        }) as webpackPluginsType);
        // Lint runs exactly once per build, on the client compilation.
        plugins.push(...getLintPlugins(this.isDebugMode));
        if (this.isAnalyzMode) {
            plugins.push(new BundleAnalyzerPlugin({
                analyzerMode: this.isDebugMode ? "server" : "disabled",
                generateStatsFile: !this.isDebugMode,
                openAnalyzer: !!this.isDebugMode,
            }));
        }
        return plugins;
    }

    protected async compile(): Promise<void | Error> {
        log.info("->", "IsomorphicPack", HelperTask.taking());
        const entries = this.getEntries();
        if (Object.keys(entries).length === 0) {
            // Pure MPA / server-only project: there is no browser entry and no
            // loadable-stats.json. The server renders SSR without hydration.
            log.info("no client entries; skip client build (MPA/server-only)");
            this.markSkipped();
            return;
        }
        const config: Configuration = {
            entry: entries,
            output: {
                chunkFilename: this.isDebugMode ? "[name]_chunk.js" : "[name]_[contenthash:8].js",
                publicPath: ConfigHelper.getClientPublicPath(this.isDebugMode),
                filename: this.isDebugMode ? "[name]_bundle.js" : "[name]_[contenthash:8].js",
                path: this.dist,
                assetModuleFilename,
            },
            name: this.taskName,
            plugins: this.getPlugins(),
            optimization: this.getOptimization() as object,
        };
        if (this.isHotReload) {
            // @ts-ignore
            config.devServer = ConfigHelper.get("hotReload", {});
        }
        await super.compile(config);
        log.info("IsomorphicPack done");
    }

    // protected getCompileConfig(conf: Configuration): Configuration {
    //     // const baseConf = merge({}, clientBase(this.isDebugMode));
    //     // if (this.isDebugMode) {
    //     //     baseConf.module.rules = baseConf.module.rules.slice(0);
    //     //     baseConf.module.rules.splice(2, 0, {
    //     //         test: /\.(?:css|less|s[ac]ss)$/i,
    //     //         exclude: /[\\/]node_modules[\\/]/i,
    //     //         loader: "alcor-loaders/typing-for-css-module",
    //     //     });
    //     // }

    //     // const innerConf = merge(baseConf, conf);
    //     // return innerConf;
    //     return merge({}, clientBase(this.isDebugMode), conf);
    // }

    public setHotReloadMode(isHotReload) {
        this.isHotReload = isHotReload;
        return this;
    }
}

export default IsomorphicPack;
