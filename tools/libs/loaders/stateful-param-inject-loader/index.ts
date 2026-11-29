import fs from "fs-extra";
import path from "node:path";
import { red } from "colorette";

/**
 * v3 compile-time injection for `defineStateful(Component)`.
 *
 * Injects the sibling reducer and the path-derived ModuleId:
 *
 *   defineStateful(Home)
 *   -> defineStateful(Home, alcorInjectedReducer, "pages/Home")
 *
 * The component must live in src/isomorphic/<path>/Xxx/index.tsx with a
 * sibling reducer.ts. There is no connect() compatibility path in v3.
 */
export default function statefulParamInjectLoader(source: string) {
    // @ts-expect-error 2683
    const callback = this.async();
    // @ts-expect-error 2683
    const sourcePath: string = this.resourcePath;
    if (!/[\\/]src[\\/]isomorphic[\\/].+[\\/][A-Z][^\\/]+[\\/]index\.tsx?$/.test(sourcePath)) {
        callback(null, source);
        return;
    }

    const statefulReg = /\b(defineGlobalStateful|defineStateful)\s*\(\s*([A-Za-z_$][\w$]*)\s*\)/;
    const matched = statefulReg.exec(source);
    if (!matched) {
        callback(null, source);
        return;
    }

    const parsedPathObj = path.parse(sourcePath);
    const basenameArr = parsedPathObj.dir.split(path.sep);
    const componentName = basenameArr[basenameArr.length - 1];
    const relative = sourcePath.split(/[\\/]src[\\/]isomorphic[\\/]/i)[1] || "";
    const moduleId = relative
        .replace(/[\\/]index\.(tsx?|jsx?)$/i, "")
        .replace(/\\/g, "/") || componentName;
    const firstLetterLowerCaseName = `${componentName.slice(0, 1).toLowerCase()}${componentName.slice(1)}`;
    const reducerPath = `${parsedPathObj.dir}${path.sep}reducer.ts`;

    if (!fs.existsSync(reducerPath)) {
        callback(new Error(`cannot find reducer file: ${red(reducerPath)}`), "");
        return;
    }

    const reducerContent = fs.readFileSync(reducerPath, "utf-8");
    let injectedReducerImport = "";
    if (/export\s+default\s+function[^(]*\(/.test(reducerContent)) {
        injectedReducerImport = `import { default as alcorInjectedReducer } from "./reducer";`;
    } else if ((new RegExp(`export\\s+function\\s+${firstLetterLowerCaseName}Reducer\\s*\\(`)).test(reducerContent)) {
        injectedReducerImport = `import { ${firstLetterLowerCaseName}Reducer as alcorInjectedReducer } from "./reducer";`;
    } else {
        callback(new Error(`cannot find default reducer function for the component: ${red(sourcePath)}`), "");
        return;
    }

    const replacement = `${matched[1]}(${matched[2]}, alcorInjectedReducer, "${moduleId}")`;
    callback(null, injectedReducerImport + source.replace(matched[0], replacement));
}
