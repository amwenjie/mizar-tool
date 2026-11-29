import path from "node:path";
import { transformSync } from "@babel/core";

const ENTRY_FILE = /[\\/]src[\\/]isomorphic[\\/][^\\/]+\.(ts|tsx)$/i;

/**
 * Inject the build-time entry id into `defineEntry({...})`.
 *
 * The entry id is build metadata (the entry file basename), not an app name.
 * Users write:
 *
 *   export default defineEntry({ routes });
 *
 * and the client/server bundles both receive `{ id: "spa1", routes }`, so the
 * server can select the correct client asset entry without a name table.
 *
 * The loader is intentionally a no-op for any non-entry module, and falls back
 * to the source unchanged when the entry is not a literal defineEntry call
 * (the server then uses its documented fallback and warns).
 */
export default function entryIdInjectLoader(this: any, source: string): string {
    const resourcePath: string = this.resourcePath || "";
    if (!ENTRY_FILE.test(resourcePath)) {
        return source;
    }
    const entryId = path.basename(resourcePath).replace(/\.(ts|tsx)$/i, "");
    let changed = false;

    try {
        const result = transformSync(source, {
            filename: resourcePath,
            configFile: false,
            babelrc: false,
            sourceType: "module",
            parserOpts: {
                plugins: ["typescript", "jsx"],
            },
            generatorOpts: {
                retainLines: true,
            },
            plugins: [
                ({ types: t }: any) => ({
                    visitor: {
                        CallExpression(callPath: any) {
                            const callee = callPath.node.callee;
                            if (!t.isIdentifier(callee, { name: "defineEntry" })) {
                                return;
                            }
                            const arg = callPath.node.arguments[0];
                            if (!t.isObjectExpression(arg)) {
                                return;
                            }
                            const hasId = arg.properties.some((property: any) => {
                                if (!t.isObjectProperty(property)) {
                                    return false;
                                }
                                const key = property.key;
                                return (t.isIdentifier(key) && key.name === "id")
                                    || (t.isStringLiteral(key) && key.value === "id");
                            });
                            if (hasId) {
                                return;
                            }
                            arg.properties.unshift(
                                t.objectProperty(t.identifier("id"), t.stringLiteral(entryId)),
                            );
                            changed = true;
                        },
                    },
                }),
            ],
        });
        if (!changed || !result || !result.code) {
            return source;
        }
        this.cacheable?.(true);
        return result.code;
    } catch (e) {
        // Never break a build for metadata injection; the server has a
        // documented fallback and will warn when the id is missing.
        this.emitWarning?.(new Error(
            `[entry-id-inject-loader] skipped ${resourcePath}: ${e instanceof Error ? e.message : String(e)}`,
        ));
        return source;
    }
}
