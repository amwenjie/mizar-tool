import webpack, { type Compiler } from "webpack";

const PLUGIN_NAME = "StandaloneManifestPlugin";

export interface IStandaloneManifestPluginOptions {
    mode: "external" | "independent" | "shared";
    getExportName: (entryKey: string) => string | undefined;
    requiredGlobals: string[];
    filename?: string;
}

/**
 * Emits standalone-manifest.json from compilation entrypoints, so every
 * auxiliary chunk of a shared entry is included and load order is explicit.
 */
export default class StandaloneManifestPlugin {
    constructor(private readonly options: IStandaloneManifestPluginOptions) {}

    private collectAssets(entrypoint: any): { js: string[]; css: string[] } {
        const js = new Set<string>();
        const css = new Set<string>();
        const visited = new Set<any>();

        const visit = (chunk: any) => {
            if (!chunk || visited.has(chunk)) {
                return;
            }
            visited.add(chunk);
            for (const file of chunk.files || []) {
                if (/\.js$/i.test(file)) {
                    js.add(file);
                } else if (/\.css$/i.test(file)) {
                    css.add(file);
                }
            }
            for (const file of chunk.auxiliaryFiles || []) {
                if (/\.css$/i.test(file)) {
                    css.add(file);
                }
            }
            if (typeof chunk.getAllAsyncChunks === "function") {
                for (const child of chunk.getAllAsyncChunks()) {
                    visit(child);
                }
            }
        };

        for (const chunk of entrypoint.chunks || []) {
            visit(chunk);
        }
        return { js: Array.from(js), css: Array.from(css) };
    }

    apply(compiler: Compiler) {
        compiler.hooks.thisCompilation.tap(PLUGIN_NAME, (compilation) => {
            compilation.hooks.processAssets.tap(
                {
                    name: PLUGIN_NAME,
                    stage: webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
                },
                () => {
                    const entrypoints = compilation.entrypoints;
                    const sharedEntry = entrypoints.get("shared");
                    const shared = sharedEntry ? this.collectAssets(sharedEntry) : undefined;
                    const entries: any = {};

                    for (const [name, entrypoint] of entrypoints) {
                        if (name === "shared") {
                            continue;
                        }
                        const assets = this.collectAssets(entrypoint);
                        entries[name] = {
                            js: assets.js,
                            css: assets.css,
                            exportName: this.options.getExportName(name),
                            dependsOn: this.options.mode === "shared" && shared ? shared.js : [],
                        };
                    }

                    const manifest = {
                        mode: this.options.mode,
                        entries,
                        requiredGlobals: this.options.requiredGlobals,
                        ...(shared ? { shared } : {}),
                    };
                    const filename = this.options.filename || "standalone-manifest.json";
                    const source = new webpack.sources.RawSource(JSON.stringify(manifest, null, 2));
                    if (compilation.getAsset(filename)) {
                        compilation.updateAsset(filename, source);
                    } else {
                        compilation.emitAsset(filename, source);
                    }
                },
            );
        });
    }
}
