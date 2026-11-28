import fs from "fs-extra";
import path from "node:path";
import webpack, { type Compiler } from "webpack";

const PLUGIN_NAME = "RemoteManifestPlugin";

export interface IRemoteManifestPluginOptions {
    /** Remote name, e.g. "micro_1". */
    name: string;
    /** Browser entry filename emitted by ModuleFederationPlugin. */
    entryFile: string;
    /** Browser-facing client asset root, e.g. "/static/client/". */
    publicPath: string;
    /** federation.exposes: { "./counting": "./src/isomorphic/..." }. */
    exposes: Record<string, string>;
    /** Remote package version. */
    version?: string;
    contractVersion?: string;
    peerVersions?: Record<string, string>;
    /** Container format; default classic. */
    format?: "classic" | "esm";
}

function toPosix(value: string): string {
    return value.replace(/\\/g, "/");
}

function normalizeForCompare(value: string): string {
    return toPosix(path.resolve(value)).toLowerCase();
}

/**
 * A module can be wrapped by webpack's concatenation/runtime layers, in which
 * case `module.resource` is not the original file. Collect every resource the
 * wrapper represents so an expose can still be matched to its chunk.
 */
function collectModuleResources(module: any, into: Set<string>): void {
    if (!module) {
        return;
    }
    if (typeof module.resource === "string") {
        into.add(module.resource);
    }
    if (module.rootModule) {
        collectModuleResources(module.rootModule, into);
    }
    if (module.modules && typeof module.modules[Symbol.iterator] === "function") {
        for (const inner of module.modules) {
            collectModuleResources(inner, into);
        }
    }
}

function resolveExposeSource(source: string): string | null {
    const abs = path.resolve(source);
    if (!fs.existsSync(abs)) {
        return null;
    }
    const stat = fs.statSync(abs);
    if (!stat.isDirectory()) {
        return abs;
    }
    for (const name of ["index.tsx", "index.ts"]) {
        const candidate = path.join(abs, name);
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }
    return null;
}

/**
 * Writes <entry>.manifest.json next to the browser remote entry.
 *
 * The host only configures the browser entry URL; this manifest is the remote's
 * self-description: publicPath, per-expose CSS/JS, and (filled in later by
 * RemoteServerPack) the server entry + checksum. No webpack stats serialization
 * is involved: chunks are read from the chunk graph directly.
 */
export default class RemoteManifestPlugin {
    constructor(private readonly options: IRemoteManifestPluginOptions) {}

    public apply(compiler: Compiler) {
        compiler.hooks.thisCompilation.tap(PLUGIN_NAME, (compilation) => {
            compilation.hooks.processAssets.tap(
                {
                    name: PLUGIN_NAME,
                    stage: webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
                },
                () => {
                    const outputPath = compilation.outputOptions.path;
                    if (!outputPath) {
                        return;
                    }
                    const manifestName = this.options.entryFile.replace(/\.js$/i, ".manifest.json");
                    const manifestPath = path.join(outputPath, manifestName);

                    const previous = fs.existsSync(manifestPath)
                        ? (fs.readJSONSync(manifestPath) || {})
                        : {};

                    const wanted = new Map<string, any>();
                    for (const [exposeKey, source] of Object.entries(this.options.exposes || {})) {
                        const exposeName = exposeKey.replace(/^\.\//, "");
                        const resolved = resolveExposeSource(source);
                        wanted.set(resolved ? normalizeForCompare(resolved) : "", {
                            exposeName,
                            js: new Set<string>(),
                            css: new Set<string>(),
                        });
                    }

                    const chunkGraph = compilation.chunkGraph;
                    for (const module of compilation.modules) {
                        const resources = new Set<string>();
                        collectModuleResources(module, resources);
                        if (resources.size === 0) {
                            continue;
                        }
                        let entry: any;
                        for (const resource of resources) {
                            entry = wanted.get(normalizeForCompare(resource));
                            if (entry) {
                                break;
                            }
                        }
                        if (!entry) {
                            continue;
                        }
                        for (const chunk of chunkGraph.getModuleChunksIterable(module)) {
                            const files = new Set<string>([
                                ...Array.from(chunk.files),
                                ...Array.from(chunk.auxiliaryFiles || []),
                            ]);
                            for (const file of files) {
                                if (/\.css$/i.test(file)) {
                                    entry.css.add(`federate/${file}`);
                                } else if (/\.js$/i.test(file)) {
                                    entry.js.add(`federate/${file}`);
                                }
                            }
                        }
                    }

                    const exposes: Record<string, any> = {};
                    for (const entry of wanted.values()) {
                        if (!entry.exposeName) {
                            continue;
                        }
                        exposes[entry.exposeName] = {
                            js: Array.from(entry.js).sort(),
                            css: Array.from(entry.css).sort(),
                        };
                    }

                    const manifest = {
                        ...previous,
                        name: this.options.name,
                        version: this.options.version,
                        contractVersion: this.options.contractVersion || previous.contractVersion || "1.0.0",
                        format: this.options.format || previous.format || "classic",
                        publicPath: this.options.publicPath,
                        peerVersions: this.options.peerVersions || previous.peerVersions,
                        client: {
                            entry: `federate/${this.options.entryFile}`,
                            exposes,
                        },
                        server: previous.server,
                        builtAt: new Date().toISOString(),
                    };
                    // Emit (not fs.write) so the manifest is part of webpack's
                    // cached assets: a fully cached rebuild after `clean` must
                    // still produce it.
                    compilation.emitAsset(
                        manifestName,
                        new webpack.sources.RawSource(JSON.stringify(manifest, null, 2)),
                    );
                },
            );
        });
    }
}
