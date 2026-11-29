import ESLintWebpackPlugin from "eslint-webpack-plugin";
import { createRequire } from "node:module";
import path from "node:path";
import StylelintPlugin from "stylelint-webpack-plugin";
import type { Configuration } from "webpack";
import type {
    webpackPluginsType, webpackRulesType,
} from "../interface.js";
import ConfigHelper from "../libs/ConfigHelper.js";

function getEnvDef(isDebugMode: boolean): "development" | "production" {
    return isDebugMode ? "development" : "production";
}

/**
 * Lint plugins are attached to exactly ONE compiler (the client build) so a
 * project is linted once per build instead of once per webpack compilation.
 * Each plugin keeps its own on-disk cache, and lint failures still fail the
 * build in production.
 */
export function getLintPlugins(isDebugMode: boolean): webpackPluginsType[] {
    const plugins: webpackPluginsType[] = [];

    const defaultStylelintConf = {
        extensions: ["css", "less", "scss", "sass"],
        files: "./src",
        cache: true,
    };
    let stylelintConf = ConfigHelper.get("stylelint", true);
    if (stylelintConf === true) {
        stylelintConf = defaultStylelintConf;
    }
    if (stylelintConf) {
        plugins.push(new StylelintPlugin(stylelintConf));
    }

    const defaultESLintConf = {
        files: "./src",
        extensions: ["ts", "tsx", "js", "jsx", "mjs", "cjs"],
        failOnError: !isDebugMode,
        configType: "flat",
        cache: true,
    };
    let esLintPluginConf = ConfigHelper.get("eslint", true);
    if (esLintPluginConf === true) {
        esLintPluginConf = defaultESLintConf;
    }
    if (esLintPluginConf) {
        plugins.push(new ESLintWebpackPlugin(esLintPluginConf));
    }
    return plugins;
}

/**
 * Resolve an alcor-owned loader package.
 *
 * alcor is installed in three different layouts in practice:
 *   - npm flat install: <app>/node_modules/babel-loader
 *   - nested install:   <app>/node_modules/alcor/node_modules/babel-loader
 *   - copied dist:      the same two locations, but the package.json of alcor
 *                       may not have been installed at all
 * Trying the app root first and then alcor's own location covers all of them.
 * When nothing resolves, the bare id is returned so webpack reports its own
 * (clear) "can't resolve loader" error instead of a stack trace here.
 */
function resolveLoaderPath(id: string): string {
    const candidates: NodeJS.Require[] = [];
    try {
        candidates.push(createRequire(path.join(process.cwd(), "package.json")));
    } catch {
        // ignore: cwd without package.json
    }
    candidates.push(createRequire(import.meta.url));
    for (const candidate of candidates) {
        try {
            return candidate.resolve(id);
        } catch {
            // try next layout
        }
    }
    return id;
}

function getRules(): webpackRulesType[] {
    const rules: webpackRulesType[] = [];

    // loaders are executed from right to left: ts-loader first, then babel-loader.
    // @loadable/babel-plugin adds requireSync/chunkName metadata needed by @loadable/server.
    // Resolve absolute paths so the app project does not need to install Babel itself.
    const loadableBabelLoader = {
        loader: resolveLoaderPath("babel-loader"),
        options: {
            babelrc: false,
            configFile: false,
            sourceType: "module",
            plugins: [
                [resolveLoaderPath("@loadable/babel-plugin"), {}],
            ],
        },
    };

    rules.push({
        exclude: /[\\/]node_modules[\\/]|\.d\.ts$/i,
        test: /\.tsx?$/i,
        use: [
            loadableBabelLoader,
            // Runs after ts-loader (loaders execute right-to-left) and injects
            // the entry id into defineEntry({...}) for src/isomorphic/*.ts(x).
            // This is build metadata, not a user-facing app name.
            { loader: "entry-id-inject-loader" },
            {
                loader: "ts-loader",
                // Type checking runs once, through TypeCheckTask (tsc --noEmit).
                // Doing it in every compiler was the single largest build cost.
                options: {
                    transpileOnly: true,
                },
            },
        ],
    });

    rules.push({
        exclude: /[\\/]node_modules[\\/]|\.d\.ts$/i,
        test: /\.jsx?$/i,
        use: [
            loadableBabelLoader,
        ],
    });
    return rules;
}

export default function base(isDebugMode: boolean): Configuration {
    // Production source maps are published separately from the served assets
    // (hidden-source-map) and are opt-in: they leak source paths when exposed
    // (N16).
    const productionSourceMap = ConfigHelper.get("productionSourceMap", false);
    return {
        mode: getEnvDef(isDebugMode),
        devtool: isDebugMode ? "source-map" : (productionSourceMap ? "hidden-source-map" : false),
        plugins: [],
        module: {
            rules: getRules(),
        },
        resolve: {
            extensions: [".ts", ".tsx", ".js", ".jsx", ".css", ".png", ".jpg", ".gif", ".less", "sass", "scss", "..."],
            // Add support for TypeScripts fully qualified ESM imports.
            extensionAlias: {
                ".js": [".js", ".ts"],
                ".cjs": [".cjs", ".cts"],
                ".mjs": [".mjs", ".mts"],
            },
            modules: [
                "node_modules",
                path.resolve("./src"),
            ],
        },
        resolveLoader: {
            modules: [
                "node_modules",
                path.resolve(import.meta.dirname, "../libs/loaders"),
            ],
        },
    };
}
