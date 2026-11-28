import type { Compiler, WebpackError } from "webpack";
// webpack is CJS: named imports such as `Compilation` are not always detected
// by Node's CJS named-export analysis, so read them off the default export.
import webpack from "webpack";

const { Compilation } = webpack;

/**
 * Secret scan for browser-facing bundles (N16).
 *
 * Server bundles legitimately contain credentials, the client bundle must not.
 * A leaked key is already public by the time someone greps the bundle, so it is
 * checked at build time.
 *
 * Patterns are intentionally high-signal to keep false positives near zero;
 * minified vendor code is scanned too (it is part of the shipped asset).
 */
const PATTERNS: Array<{ name: string; test: RegExp }> = [
    { name: "private-key", test: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/ },
    { name: "aws-access-key-id", test: /\bAKIA[0-9A-Z]{16}\b/ },
    { name: "aws-secret-access-key", test: /\baws_?secret_?access_?key\b\s*[:=]\s*["'][A-Za-z0-9/+=]{32,}["']/i },
    { name: "stripe-live-key", test: /\bsk_live_[0-9A-Za-z]{16,}\b/ },
    { name: "github-token", test: /\bgh[pousr]_[0-9A-Za-z]{30,}\b/ },
    { name: "slack-token", test: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/ },
    { name: "google-api-key", test: /\bAIza[0-9A-Za-z_-]{35}\b/ },
    { name: "jwt", test: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
];

export interface ISecretScanPluginOptions {
    /** "warn" (default) keeps the build green, "error" fails it. */
    severity?: "warn" | "error";
    /** Only scan assets whose filename matches (default: all .js/.css). */
    test?: RegExp;
    /** Skip assets matching this (default: none). */
    exclude?: RegExp;
}

function collectAssets(compilation: any, test: RegExp, exclude?: RegExp) {
    const names: string[] = [];
    for (const name of compilation.getAssets().map((asset: any) => asset.name)) {
        if (!test.test(name)) continue;
        if (exclude && exclude.test(name)) continue;
        names.push(name);
    }
    return names;
}

export class SecretScanPlugin {
    private options: ISecretScanPluginOptions;

    constructor(options: ISecretScanPluginOptions = {}) {
        this.options = {
            severity: "warn",
            test: /\.(?:js|mjs|css)$/i,
            ...options,
        };
    }

    public apply(compiler: Compiler) {
        compiler.hooks.thisCompilation.tap("SecretScanPlugin", (compilation) => {
            compilation.hooks.processAssets.tap(
                {
                    name: "SecretScanPlugin",
                    stage: Compilation.PROCESS_ASSETS_STAGE_ANALYSE,
                },
                () => {
                    const assetNames = collectAssets(
                        compilation,
                        this.options.test || /\.(?:js|mjs|css)$/i,
                        this.options.exclude,
                    );
                    for (const assetName of assetNames) {
                        const asset = compilation.getAsset(assetName);
                        if (!asset) continue;
                        const source = asset.source.source().toString();
                        for (const pattern of PATTERNS) {
                            const matched = pattern.test.exec(source);
                            if (!matched) continue;
                            const snippet = matched[0].slice(0, 16) + "…";
                            const message = `[secret-scan] possible ${pattern.name} in ${assetName}: ${snippet}`;
                            const error = new Error(message) as WebpackError;
                            error.name = "SecretScanError";
                            if (this.options.severity === "error") {
                                compilation.errors.push(error);
                            } else {
                                compilation.warnings.push(error);
                            }
                        }
                    }
                },
            );
        });
    }
}

export default SecretScanPlugin;
