import type { Options as eslintOptions } from "eslint-webpack-plugin";
import fs from "fs-extra";
import path from "node:path";
import type { Options as stylelintOptions } from "stylelint-webpack-plugin";
import Logger from "../libs/Logger.js";

const log = Logger("ConfigHelper");
const configureJSON = path.resolve("./config/configure.json");
const appConfJSON = path.resolve("./config/app.json");

export interface IAppConf {
    name: string;
    port: number;
    assetsPathPrefix?: string;
    cdn?: string;
    [conf: string]: unknown;
}

export interface IConfigure {
    debugPort?: number;
    logger?: string;
    eslint?: false | eslintOptions;
    stylelint?: false | stylelintOptions;
    [conf: string]: unknown;
}

export default class ConfigHelper {
    public static store: {
        [key: string]: boolean | string | number | RegExp | object | null | undefined;
    } = {};

    /** Parsed JSON files, so a get() never re-reads the file from disk. */
    private static fileCache = new Map<string, any>();
    /** Memoized values. ``has`` is used instead of truthiness so "", 0 and false hit the cache too. */
    private static valueCache = new Map<string, any>();

    private static readConfig(configPath: string): any {
        if (ConfigHelper.fileCache.has(configPath)) {
            return ConfigHelper.fileCache.get(configPath);
        }
        let parsed: any = null;
        try {
            parsed = fs.readJSONSync(configPath);
        } catch {
            parsed = null;
        }
        ConfigHelper.fileCache.set(configPath, parsed);
        return parsed;
    }

    private static privateGet(node: string, defaultValue: any, configPath = configureJSON): unknown {
        const key = `${configPath}->${node}`;
        if (ConfigHelper.valueCache.has(key)) {
            return ConfigHelper.valueCache.get(key);
        }
        let result = defaultValue;
        const store = ConfigHelper.readConfig(configPath);
        if (store !== null && typeof store !== "undefined") {
            let cursor = store;
            const parts = node.split(".");
            for (const item of parts) {
                if (cursor !== null && typeof cursor === "object" && typeof cursor[item] !== "undefined") {
                    cursor = cursor[item];
                } else {
                    cursor = null;
                    break;
                }
            }
            if (cursor !== null) {
                result = cursor;
            }
        }
        if (result === null) {
            const msg = `ConfigHelper > 未能获取到缺省和默认配置,${configPath},${node}。`;
            throw new Error(msg);
        }
        log.debug("get", key, "->", JSON.stringify(result));
        ConfigHelper.valueCache.set(key, result);
        return result;
    }

    public static set(node: string, value, configPath = configureJSON): void {
        ConfigHelper.valueCache.set(`${configPath}->${node}`, value);
    }

    public static get(node: string, defaultValue: any, configPath = configureJSON): any {
        return ConfigHelper.privateGet(node, defaultValue, configPath);
    }

    public static getPackageName(): string {
        return ConfigHelper.get("name", null, appConfJSON);
    }

    public static getAssetsPathPrefix(): string {
        let prefix = ConfigHelper.get("assetsPathPrefix", "", appConfJSON) as string;
        if (prefix && !prefix.endsWith("/")) {
            prefix += "/";
        }
        return prefix;
    }

    public static getCDN(): string {
        return ConfigHelper.get("cdn", "", appConfJSON) as string;
    }

    public static getPublicPath(): string {
        return `${ConfigHelper.getAssetsPathPrefix()}`;
    }

    /**
     * Browser-facing root of the client assets, e.g. "/static/client/" or
     * "https://cdn.example.com/app/static/client/". Used both as the client
     * compiler publicPath and as the manifest publicPath of a remote build.
     */
    public static getClientPublicPath(isDebugMode = false): string {
        return `${isDebugMode ? "/" : ConfigHelper.getCDN()}${ConfigHelper.getAssetsPathPrefix()}client/`;
    }
}
