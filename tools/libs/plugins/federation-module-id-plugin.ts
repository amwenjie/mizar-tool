import type { Compiler } from "webpack";

const PLUGIN_NAME = "FederationModuleIdPlugin";
const extensionRegex = /\.[^/.]+$/;

/**
 * Keep remote expose module ids stable (`webpack/container/remote/...`).
 *
 * The original third-party plugin reads `ModuleFederationPlugin._options`,
 * which only exists on older webpack versions. Webpack 5.113 renamed it to
 * `options`; this compatible copy accepts both so remote builds work on both.
 */
export default class FederationModuleIdPlugin {
    public apply(compiler: Compiler): void {
        const context = compiler.options.context;
        const federationPlugin = compiler.options.plugins
            && compiler.options.plugins.find((plugin) => plugin.constructor.name === "ModuleFederationPlugin");
        if (!federationPlugin) {
            throw new Error("No ModuleFederationPlugin found.");
        }
        const options = (federationPlugin as any).options || (federationPlugin as any)._options || {};
        const exposes = options.exposes || {};
        const appName = options.name;
        const exposesModules = Object.values(exposes).map((module: any) => module.import || module);
        const modulesNamesMap = Object.fromEntries(
            Object.entries(exposes).map(([key, value]: [string, any]) => [
                value,
                key.replace("./", ""),
            ]),
        );

        compiler.hooks.compilation.tap(PLUGIN_NAME, (compilation: any) => {
            compilation.hooks.beforeModuleIds.tap(PLUGIN_NAME, (modules: any[]) => {
                const chunkGraph = compilation.chunkGraph;
                for (const module of modules) {
                    const originalId = module.libIdent && module.libIdent({ context });
                    if (!originalId) {
                        continue;
                    }
                    const moduleId = originalId.replace(extensionRegex, "");
                    if (exposesModules.includes(moduleId)) {
                        const moduleName = modulesNamesMap[moduleId];
                        chunkGraph.setModuleId(module, `webpack/container/remote/${appName}/${moduleName}`);
                    }
                }
            });
        });
    }
}
