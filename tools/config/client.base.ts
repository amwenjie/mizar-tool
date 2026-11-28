import DirectoryNamedWebpackPlugin from "directory-named-webpack-plugin";
import MiniCssExtractPlugin from "mini-css-extract-plugin";
import webpack, {
    type Configuration,
} from "webpack";
import { merge } from "webpack-merge";
import {
    type webpackPluginsType,
    type webpackRulesType,
} from "../interface.js";
import ConfigHelper from "../libs/ConfigHelper.js";
import { devLocalIdentName, prodLocalIdentName } from "../libs/getGlobalConfig.js";
import SecretScanPlugin from "../libs/plugins/secret-scan-plugin/index.js";
import ServerOnlyImportPlugin from "../libs/plugins/server-only-import-plugin/index.js";
import { getCssModuleMode, shouldSourceModuled, } from "../libs/Utils.js";
import base from "./base.js";
import { getConnectInjectRule } from "./connect-inject.js";

function getCssLoaders(isDebugMode: boolean, extraLoaders: any[] = []): webpackRulesType[] {
    const loaders: webpackRulesType[] = [{
        loader: "css-module-typing-loader",
    }, {
        loader: MiniCssExtractPlugin.loader,
    }];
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
                    mode: getCssModuleMode,
                    exportLocalsConvention: "camel-case-only",
                    localIdentName,
                    namedExport: true,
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

function getRules(isDebugMode: boolean): webpackRulesType[] {
    const rules: webpackRulesType[] = [];

    rules.push(getConnectInjectRule());
    // if (isDebugMode) {
    //     rules.push({
    //         test: /\.(?:css|less|s[ac]ss)$/i,
    //         exclude: /[\\/]node_modules[\\/]/i,
    //         loader: "alcor-loaders/typing-for-css-module",
    //     });
    // };
    rules.push({
        test: /\.css$/i,
        use: getCssLoaders(isDebugMode),
        type: "javascript/auto",
    });
    rules.push({
        test: /\.less$/i,
        use: getCssLoaders(isDebugMode, [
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
        use: getCssLoaders(isDebugMode, [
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
        test: /\.(ico|jpg|jpeg|png|gif|eot|otf|webp|svg|ttf|woff|woff2|swf)(\?.*)?$/i,
        // asset/resource (not "asset") so a file always becomes a URL: SSR and
        // hydration must render the same src for small images too, otherwise
        // the client would inline a data URI where the server emitted a URL.
        type: "asset/resource",
    });
    return rules;
}

function getPlugins(isDebugMode: boolean): webpackPluginsType[] {
    const plugins: webpackPluginsType[] = [];
    const defineOption = {
        IS_SERVER_RUNTIME: JSON.stringify(false),
        IS_DEBUG_MODE: JSON.stringify(!!isDebugMode),
    };
    plugins.push(new webpack.DefinePlugin(defineOption));
    plugins.push(new ServerOnlyImportPlugin());
    // secrets must never reach a browser bundle
    const secretScanConfig = ConfigHelper.get("secretScan", true);
    if (secretScanConfig !== false) {
        plugins.push(new SecretScanPlugin(
            typeof secretScanConfig === "object" ? secretScanConfig : {},
        ));
    }
    return plugins;
}

export default function clientBase(isDebugMode: boolean, isHotReload = false): Configuration {
    const idMode = isDebugMode ? "named" : "deterministic";
    return merge(base(isDebugMode), {
        externals: [({ context, request }, callback) => {
            const isServerRequest = /[\\/]server[\\/]/i.test(request);
            const fromMizarRuntime = /[\\/]node_modules[\\/]mizar[\\/]/i.test(context || "");
            const isAppServerImport = isServerRequest && !fromMizarRuntime;
            const isServerConfigImport = /[\\/]config[\\/](?:app|apps|configure)\.json$/i.test(request);
            if (isAppServerImport || isServerConfigImport) {
                throw new Error(
                    `[client-externals] client bundle must not import server-only module: ${request} ` +
                    `(from ${context}). Move it to src/server or use a server-only app/router.`,
                );
            }
            // mizar's own isomorphic fetch.ts intentionally references server
            // helpers; they are replaced with an empty module on the client.
            if ((isServerRequest && fromMizarRuntime) || request === "node-mocks-http") {
                callback(null, "''");
            } else {
                callback();
            }
        }],
        module: {
            rules: getRules(isDebugMode),
        },
        resolve: {
            plugins: [
                new DirectoryNamedWebpackPlugin(),
            ],
        },
        plugins: getPlugins(isDebugMode),
        optimization: {
            minimize: !isDebugMode,
            chunkIds: idMode,
            moduleIds: idMode,
        },
        target: ['web'],
    });
}