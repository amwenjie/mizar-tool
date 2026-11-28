import type { Compiler } from "webpack";

const PLUGIN_NAME = "ServerOnlyImportPlugin";

/**
 * Guardrail for client/standalone builds: application server code and
 * configuration must never be pulled into a browser bundle.
 *
 * Enforced conventions (N13/N14):
 *   - src/server/**                     server-only pages, APIs, remote entries
 *   - config/{app,apps,configure}.json  server config
 *   - <name>.server.(ts|tsx|js|jsx)     explicit client/server split module
 *
 * mizar's own node_modules/mizar/server is allowed because isomorphic fetch.ts
 * intentionally references server helpers that are stubbed by client.base.ts.
 */
export default class ServerOnlyImportPlugin {
    apply(compiler: Compiler) {
        compiler.hooks.compilation.tap(PLUGIN_NAME, (compilation) => {
            compilation.hooks.finishModules.tap(PLUGIN_NAME, (modules) => {
                for (const module of modules as any[]) {
                    const resource = module.resource;
                    if (!resource || /[\\/]node_modules[\\/]/.test(resource)) {
                        continue;
                    }
                    const normalized = resource.replace(/\\/g, "/");
                    const isAppServer = /\/src\/server\//.test(normalized);
                    const isServerConfig = /\/config\/(?:app|apps|configure)\.json$/.test(normalized);
                    const isServerModule = /\.server\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(normalized);
                    if (isAppServer || isServerConfig || isServerModule) {
                        compilation.errors.push(
                            new Error(
                                `${PLUGIN_NAME}: client bundle must not import server-only module (${resource}). ` +
                                "Use a *.client/*.server split, move it to src/server, or build a server-only app.",
                            ),
                        );
                    }
                }
            });
        });
    }
}
