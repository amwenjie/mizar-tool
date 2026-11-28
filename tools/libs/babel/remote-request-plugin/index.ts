/**
 * Babel plugin for remote MF builds.
 *
 * It does NOT replace fetch/axios (which would break identity, monkey patches
 * and interceptors). It only wraps the URL argument of known request calls:
 *
 *   fetch("/api/x")            -> fetch(__mizarResolveUrl("/api/x"))
 *   window.fetch("/api/x")     -> window.fetch(__mizarResolveUrl("/api/x"))
 *   axios.get("/api/x")        -> axios.get(__mizarResolveUrl("/api/x"))
 *   axios({ url: "/api/x" })   -> axios({ url: __mizarResolveUrl("/api/x") })
 *   axios.create({ baseURL: "/api" }) -> ... baseURL resolved ...
 *   xhr.open("GET", "/api/x")  -> xhr.open("GET", __mizarResolveUrl("/api/x"))
 *
 * The actual functions stay untouched, so user interceptors and monkey patches
 * keep working; only the URL passed to them is made remote-aware.
 */
export default function remoteRequestBabelPlugin({ types: t }: any) {
    const isRelative = (node: any): boolean => {
        if (!node) {
            return false;
        }
        if (t.isStringLiteral(node)) {
            return node.value.startsWith("/") && !node.value.startsWith("//");
        }
        if (t.isTemplateLiteral(node)) {
            const head = node.quasis && node.quasis[0] && node.quasis[0].value
                ? node.quasis[0].value.cooked
                : "";
            return typeof head === "string" && head.startsWith("/") && !head.startsWith("//");
        }
        return false;
    };

    return {
        name: "mizar-remote-request",
        visitor: {
            Program: {
                enter(programPath: any, state: any) {
                    state.resolveId = programPath.scope.generateUidIdentifier("mizarResolveUrl");
                    state.used = false;
                    state.hasAxios = false;
                    state.axiosLocals = new Set<string>();
                    state.xhrLocals = new Set<string>();
                    for (const statement of programPath.get("body")) {
                        if (!statement.isImportDeclaration()) {
                            continue;
                        }
                        if (statement.node.source.value !== "axios") {
                            continue;
                        }
                        for (const specifier of statement.node.specifiers) {
                            if (specifier.local && specifier.local.name) {
                                state.axiosLocals.add(specifier.local.name);
                            }
                        }
                    }
                },
                exit(programPath: any, state: any) {
                    if (state.hasAxios) {
                        programPath.unshiftContainer("body", t.importDeclaration(
                            [],
                            t.stringLiteral("mizar/iso/libs/remoteAxiosSetup"),
                        ));
                    }
                    if (!state.used) {
                        return;
                    }
                    programPath.unshiftContainer("body", t.importDeclaration(
                        [t.importSpecifier(state.resolveId, t.identifier("resolveRemoteUrl"))],
                        t.stringLiteral("mizar/iso/libs/remoteRequest"),
                    ));
                },
            },
            VariableDeclarator(path: any, state: any) {
                const init = path.node.init;
                if (!init || !t.isCallExpression(init)) {
                    if (init && t.isNewExpression(init)
                        && t.isIdentifier(init.callee)
                        && init.callee.name === "XMLHttpRequest") {
                        state.xhrLocals.add(path.node.id.name);
                    }
                    return;
                }
                if (t.isIdentifier(init.callee) && init.callee.name === "require"
                    && init.arguments.length === 1
                    && t.isStringLiteral(init.arguments[0])
                    && init.arguments[0].value === "axios") {
                    if (t.isIdentifier(path.node.id)) {
                        state.axiosLocals.add(path.node.id.name);
                    }
                    return;
                }
                // const client = axios.create(...)
                if (t.isMemberExpression(init.callee)
                    && t.isIdentifier(init.callee.object)
                    && state.axiosLocals.has(init.callee.object.name)
                    && t.isIdentifier(init.callee.property)
                    && init.callee.property.name === "create"
                    && t.isIdentifier(path.node.id)) {
                    state.axiosLocals.add(path.node.id.name);
                }
            },
            CallExpression(path: any, state: any) {
                const wrapArgument = (index: number) => {
                    const args = path.get("arguments");
                    const arg = args[index];
                    if (!arg || !arg.node || !isRelative(arg.node)) {
                        return;
                    }
                    state.used = true;
                    arg.replaceWith(t.callExpression(t.cloneNode(state.resolveId), [arg.node]));
                };

                const wrapObjectProperties = (objectPath: any) => {
                    if (!objectPath || !objectPath.isObjectExpression()) {
                        return;
                    }
                    for (const property of objectPath.get("properties")) {
                        if (!property.isObjectProperty()) {
                            continue;
                        }
                        const key = property.node.key;
                        const name = t.isIdentifier(key) ? key.name : (t.isStringLiteral(key) ? key.value : "");
                        if (name !== "baseURL") {
                            continue;
                        }
                        const value = property.get("value");
                        if (value && isRelative(value.node)) {
                            state.used = true;
                            value.replaceWith(t.callExpression(t.cloneNode(state.resolveId), [value.node]));
                        }
                    }
                };

                const callee = path.node.callee;
                if (t.isIdentifier(callee) && callee.name === "fetch"
                    && !path.scope.hasBinding("fetch")) {
                    wrapArgument(0);
                    return;
                }
                if (t.isMemberExpression(callee)
                    && t.isIdentifier(callee.property)
                    && callee.property.name === "fetch"
                    && t.isIdentifier(callee.object)
                    && ["window", "globalThis", "self", "global"].includes(callee.object.name)) {
                    wrapArgument(0);
                    return;
                }

                if (t.isIdentifier(callee) && state.axiosLocals.has(callee.name)) {
                    state.hasAxios = true;
                    const first = path.get("arguments")[0];
                    if (first && first.isObjectExpression()) {
                        wrapObjectProperties(first);
                    }
                    return;
                }

                if (t.isMemberExpression(callee) && t.isIdentifier(callee.object)
                    && state.axiosLocals.has(callee.object.name)
                    && t.isIdentifier(callee.property)) {
                    const method = callee.property.name;
                    if (["get", "post", "put", "delete", "patch", "head", "options", "request"].includes(method)) {
                        state.hasAxios = true;
                        const first = path.get("arguments")[0];
                        if (first && first.isObjectExpression()) {
                            wrapObjectProperties(first);
                        }
                        return;
                    }
                    if (method === "create") {
                        state.hasAxios = true;
                        wrapObjectProperties(path.get("arguments")[0]);
                        return;
                    }
                }

                if (t.isMemberExpression(callee) && t.isIdentifier(callee.object)
                    && state.xhrLocals.has(callee.object.name)
                    && t.isIdentifier(callee.property)
                    && callee.property.name === "open") {
                    wrapArgument(1);
                }
            },
        },
    };
}
