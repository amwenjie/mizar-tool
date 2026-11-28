import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import webpack from "webpack";
import type { ModuleFederationPluginOptions } from "webpack/lib/container/ModuleFederationPlugin.js";
import FederationModuleIdPlugin from "../libs/plugins/federation-module-id-plugin.js";
import { sharePluginMapType } from "../interface.js";
import ConfigHelper from "../libs/ConfigHelper.js";
import { checkIsLegalIdentifier } from "../libs/Utils.js";

const pluginMap: sharePluginMapType = {
    remoteMfPlugin: [],
    exposeMfPlugin: [],
};

const identifierIllegalErrMsg = "the value of 'federation[\"name\"]' should be a legal js identifier in ./config/configure.json.";
const mfNameEmptypErrMsg = "the value of 'federation[\"name\"]' can't be empty when specified 'federation.exposes' field in ./config/configure.json.";

/**
 * These are the dependencies whose MODULE IDENTITY must be shared between the
 * host and a remote container. react-redux is the important one: a remote
 * `connect()` must see the host Provider's ReactReduxContext. React/ReactDOM are
 * already required; redux and the router are shared because a remote component
 * may legitimately use them.
 *
 * Sharing is added automatically: users keep configuring only remotes/exposes.
 */
const AUTO_SHARED = [
    "react",
    "react-dom",
    "react-redux",
    "redux",
    "react-router",
    "react-router-dom",
];

function readInstalledVersion(name: string): string | undefined {
    const candidates: string[] = [];
    try {
        const req = createRequire(path.join(process.cwd(), "package.json"));
        candidates.push(req.resolve(`${name}/package.json`));
    } catch {
        // fall through to the direct node_modules lookup
    }
    candidates.push(path.join(process.cwd(), "node_modules", name, "package.json"));
    for (const file of candidates) {
        try {
            if (fs.existsSync(file)) {
                const pkg = JSON.parse(fs.readFileSync(file, "utf-8"));
                return pkg.version;
            }
        } catch {
            // ignore malformed package.json
        }
    }
    return undefined;
}

function normalizeShared(raw: any): Record<string, any> {
    if (raw === false) {
        return {};
    }
    if (Array.isArray(raw)) {
        const result: Record<string, any> = {};
        for (const name of raw) {
            result[name] = {};
        }
        return result;
    }
    const result: Record<string, any> = {};
    if (raw && typeof raw === "object") {
        for (const [name, value] of Object.entries(raw)) {
            if (value === false) {
                result[name] = value;
            } else if (typeof value === "string") {
                result[name] = { requiredVersion: value };
            } else if (value && typeof value === "object") {
                result[name] = { ...(value as object) };
            } else {
                result[name] = {};
            }
        }
    }
    return result;
}

function withDefaults(raw: any): Record<string, any> {
    const shared = normalizeShared(raw);
    for (const name of AUTO_SHARED) {
        if (shared[name] === false) {
            continue;
        }
        if (!shared[name]) {
            const version = readInstalledVersion(name);
            if (!version) {
                continue;
            }
            shared[name] = {
                singleton: true,
                requiredVersion: `^${version}`,
            };
            continue;
        }
        if (shared[name] && typeof shared[name] === "object" && shared[name].singleton === undefined) {
            shared[name].singleton = true;
        }
    }
    return shared;
}

function setEager(shared: Record<string, any>, eager: boolean): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [name, value] of Object.entries(shared)) {
        if (value === false) {
            result[name] = value;
            continue;
        }
        result[name] = { ...(value as object), eager };
    }
    return result;
}

const moduleFederationConfig: ModuleFederationPluginOptions = ConfigHelper.get("federation", false);
const mergedShared = moduleFederationConfig
    ? withDefaults((moduleFederationConfig as any).shared)
    : {};
// The app's own client entry imports react/react-redux synchronously, so its
// share-scope provider must be eager. A remote container's expose chunks are
// loaded after container.init and must NOT bundle the provider eagerly.
const hostShared = setEager(mergedShared, true);
const exposeShared = setEager(mergedShared, false);

/**
 * Module Federation is used for exactly one thing: the single shared module
 * scope (React/Redux/router) and, for a remote build, the exposed container.
 *
 * The host's `federation.remotes` is runtime configuration (mizar reads it),
 * so it is deliberately NOT passed to webpack: no remote requests are compiled
 * into the host.
 */
if (moduleFederationConfig) {
    const mfName = moduleFederationConfig.name;
    const hasExposes = !!moduleFederationConfig.exposes;
    const hasShared = Object.keys(mergedShared).length > 0;
    // `format` / `contractVersion` are alcor's options, not
    // ModuleFederationPlugin options.
    const {
        format: remoteFormat,
        contractVersion: _contractVersion,
        ...rawMfOptions
    } = moduleFederationConfig as any;

    if ((hasExposes || hasShared) && !mfName) {
        throw new Error(mfNameEmptypErrMsg);
    }
    if (mfName && !checkIsLegalIdentifier(mfName)) {
        throw new Error(identifierIllegalErrMsg);
    }

    if (hasShared) {
        // A host that only consumes remotes still needs the share scope, so it
        // gets a container with shared modules but no static remotes.
        pluginMap.remoteMfPlugin = [
            new webpack.container.ModuleFederationPlugin(
                Object.assign(
                    {
                        name: mfName,
                    },
                    rawMfOptions,
                    {
                        shared: hostShared,
                        exposes: undefined,
                        remotes: undefined,
                    },
                )
            ),
        ];
    }

    if (hasExposes) {
        const isEsm = remoteFormat === "esm";
        pluginMap.exposeMfPlugin = [
            new FederationModuleIdPlugin(),
            new webpack.container.ModuleFederationPlugin(
                Object.assign(
                    {
                        filename: rawMfOptions.filename || "remoteEntry.js",
                        name: mfName,
                    },
                    rawMfOptions,
                    {
                        shared: exposeShared,
                        remotes: undefined,
                        ...(isEsm ? { library: { type: "module" } } : {}),
                    },
                )
            ),
        ];
    }
}

export default pluginMap;
