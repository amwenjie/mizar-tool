import fs from "fs-extra";
import MiniCssExtractPlugin from "mini-css-extract-plugin";
import path from "node:path";
import webpack, { type Configuration } from "webpack";
import { BundleAnalyzerPlugin } from "webpack-bundle-analyzer";
import sharePlugin from "../config/share.plugin.js";
import type { webpackPluginsType } from "../interface.js";
import ConfigHelper from "../libs/ConfigHelper.js";
import getGlobalConfig, { assetModuleFilename } from "../libs/getGlobalConfig.js";
import Logger from "../libs/Logger.js";
import remoteRequestBabelPlugin from "../libs/babel/remote-request-plugin/index.js";
import RemoteManifestPlugin from "../libs/plugins/remote-manifest-plugin/index.js";
import { WebpackTaskBase } from "../libs/WebpackTaskBase.js";
import { HelperTask } from "./HelperTask.js";

const log = Logger("ModuleFederatePack");

export class ModuleFederatePack extends WebpackTaskBase {
    constructor(taskName = "ModuleFederatePack") {
        super(taskName);
    }

    private getFederation(): any {
        return ConfigHelper.get("federation", false) || {};
    }

    private getPackageInfo(): { version?: string; peerVersions: Record<string, string> } {
        let packageJson: any = {};
        try {
            packageJson = fs.readJSONSync(path.resolve("./package.json"));
        } catch {
            packageJson = {};
        }
        const all = {
            ...(packageJson.dependencies || {}),
            ...(packageJson.peerDependencies || {}),
        };
        const peerVersions: Record<string, string> = {};
        for (const name of ["react", "react-dom", "redux"]) {
            if (all[name]) {
                peerVersions[name] = all[name];
            }
        }
        if (!peerVersions.react) {
            peerVersions.react = "^18.0.0";
        }
        if (!peerVersions["react-dom"]) {
            peerVersions["react-dom"] = "^18.0.0";
        }
        return { version: packageJson.version, peerVersions };
    }

    protected getCompileConfig(config: Configuration): Configuration {
        const merged = super.getCompileConfig(config);
        const rules: any[] = (merged.module && merged.module.rules) || [];
        for (const rule of rules) {
            const use = Array.isArray(rule.use) ? rule.use : (rule.use ? [rule.use] : []);
            for (const item of use) {
                if (!item || typeof item !== "object") {
                    continue;
                }
                const loader = typeof item.loader === "string" ? item.loader : "";
                if (!loader.includes("babel-loader")) {
                    continue;
                }
                const options = item.options || (item.options = {});
                const plugins = options.plugins || (options.plugins = []);
                if (!plugins.includes(remoteRequestBabelPlugin)) {
                    plugins.push(remoteRequestBabelPlugin);
                }
            }
        }
        return merged;
    }

    protected async compile(): Promise<void | Error> {
        log.info("->", "ModuleFederatePack", HelperTask.taking());
        const federation = this.getFederation();
        const entryFile = federation.filename || "remoteEntry.js";
        const format: "classic" | "esm" = federation.format === "esm" ? "esm" : "classic";
        const isEsm = format === "esm";
        const { version, peerVersions } = this.getPackageInfo();
        const config: Configuration = {
            entry: {
                "index": path.resolve(import.meta.dirname, "../libs/entry/federate-entry.js"),
            },
            output: {
                publicPath: "auto",
                path: path.resolve(`./dist/${ConfigHelper.getAssetsPathPrefix()}client/federate`),
                // Stable, readable chunk names let the manifest point at them
                // and make remote failures diagnosable.
                chunkFilename: this.isDebugMode ? "[name]_chunk.js" : "[name]_[contenthash:8].js",
                assetModuleFilename,
                ...(isEsm
                    ? {
                        module: true,
                        chunkFormat: "module",
                        library: { type: "module" as const },
                    }
                    : {}),
            },
            experiments: isEsm ? { outputModule: true } : undefined,
            name: this.taskName,
            plugins: this.getPlugins(federation, entryFile, version, peerVersions, format),
            optimization: {
                splitChunks: false,
                // Browser asset: minify (unlike the server-side bundles).
                minimize: !this.isDebugMode,
            },
        };
        await super.compile(config);
    }

    private getPlugins(
        federation: any,
        entryFile: string,
        version: string | undefined,
        peerVersions: Record<string, string>,
        format: "classic" | "esm",
    ): webpackPluginsType[] {
        const plugins: webpackPluginsType[] = [];
        plugins.push(new MiniCssExtractPlugin({
            filename: "[name]_[contenthash:8].css",
        }));
        // URL arguments of fetch/axios are rewritten by the Babel plugin below;
        // the functions themselves stay untouched so user interceptors work.
        plugins.push(new webpack.DefinePlugin({
            __MIZAR_REMOTE_NAME__: JSON.stringify(federation.name),
        }));
        plugins.push(...sharePlugin.exposeMfPlugin);
        if (federation.exposes) {
            plugins.push(new RemoteManifestPlugin({
                name: federation.name,
                entryFile,
                publicPath: ConfigHelper.getClientPublicPath(this.isDebugMode),
                exposes: federation.exposes,
                version,
                contractVersion: federation.contractVersion,
                peerVersions,
                format,
            }));
        }
        if (this.isAnalyzMode) {
            plugins.push(new BundleAnalyzerPlugin({
                analyzerMode: this.isDebugMode ? "server" : "disabled",
                generateStatsFile: !this.isDebugMode,
                openAnalyzer: !!this.isDebugMode,
            }));
        }
        return plugins;
    }
}

export default ModuleFederatePack;
