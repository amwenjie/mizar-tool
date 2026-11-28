/**
 * alcor's compile-time reducer injection for `connect()(Component)`.
 *
 * The same rule must run in every compilation that can evaluate a component's
 * module: the app client build, the app server build, and — critically — the
 * remote server bundle. Otherwise a remote component's reducer/reducerName is
 * missing exactly on the server and SSR can never mount its store slice.
 */
export function getConnectInjectRule() {
    return {
        exclude: /\.d\.ts$/i,
        test: /[\\/]src[\\/]isomorphic[\\/].+[\\/][A-Z][^\\/]+[\\/]index\.tsx?$/,
        loader: "connect-param-inject-loader",
    };
}
