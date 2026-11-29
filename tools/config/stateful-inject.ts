/**
 * alcor's compile-time reducer/id injection for `defineStateful(Component)`.
 *
 * The same rule must run in every compilation that can evaluate a component's
 * module: the app client build, the app server build, and the remote server
 * bundle. Otherwise a remote component's reducer/ModuleId is missing exactly
 * on the server and SSR can never mount its store slice.
 */
export function getStatefulInjectRule() {
    return {
        exclude: /\.d\.ts$/i,
        test: /[\\/]src[\\/]isomorphic[\\/].+[\\/][A-Z][^\\/]+[\\/]index\.tsx?$/,
        loader: "stateful-param-inject-loader",
    };
}
