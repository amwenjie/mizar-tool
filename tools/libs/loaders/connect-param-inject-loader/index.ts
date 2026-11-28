import fs from "fs-extra";
import path from "node:path";
import { green, red, yellow } from "colorette";

export default function loader(source) {
    // @ts-expect-error 2683
    const callback = this.async();
    // @ts-expect-error 2683
    const sourcePath = this.resourcePath;
    if (
        /[\\/]src[\\/]isomorphic[\\/].+[\\/][A-Z][^\\/]+[\\/]index\.tsx?$/.test(sourcePath)
        // || proceed.indexOf(sourcePath) > -1
    ) {
        // `connectGlobal()` is the cross-page variant; it takes the same
        // (component, reducer, reducerName, subComponents) enhancer arguments.
        const outterReg = /\b(?:connectGlobal|connect)\s*\(.*?\)\s*\((.+?)\)(?:$|;)/;
        const outterMatched = outterReg.exec(source);
        // 先取出connect(xxxxx)(bbbbbbbbbbb)的bbbbbbbbb部分
        if (outterMatched) {
            const connectParamStr = outterMatched[1];
            const childComponentReg = /,\s*\[([^\]]+)\]/;
            const childComponentMatch =  childComponentReg.exec(connectParamStr);
            const excludeChildString = connectParamStr.replace(childComponentReg, "");
            // 再取出connect(xxxxx)(cccccccc, [dddddddddddd]) 的ccccccc部分，因为ddddddd部分中可能包含逗号，会干扰下面的处理
            // 下面的处理是根据逗号来split看有多少个参数，然后遍历参数，
            // 1、len == 3 说明参数完备，直接return；
            // 2、len == 2 再识别第二个参数，如果是字符串，说明是reduerName，需要注入reduerFunction，如果不是字符串，说明需要注入reduerName
            // 3、len == 1 说明需要自动注入reducer function和reduerName

            const paramArr = excludeChildString.split(/\s*,\s*/);
            const len = paramArr.length;
            if (len === 3) {
                callback(null, source);
                return;
            }

            const shouldInjectReducerName = len === 1 || !/'|"/.test(paramArr[1]);
            const shouldInjectReducer = len === 1 || /'|"/.test(paramArr[1]);
            const parsedPathObj = path.parse(sourcePath);
            const basenameArr = parsedPathObj.dir.split(path.sep);
            const componentName = basenameArr[basenameArr.length - 1];
            // Pages under src/isomorphic/apps/<app>/ get an app-prefixed reducer
            // name so two apps can own pages with the same directory name.
            // Shared pages (src/isomorphic/pages) keep the historical name.
            const appMatch = sourcePath.match(/[\\/]src[\\/]isomorphic[\\/]apps[\\/]([^\\/]+)[\\/]/i);
            const injectedReducerName = appMatch
                ? `${appMatch[1]}.${componentName}`
                : componentName;
            let emsg: string;
            let injectedReducerImport: string = "";
            if (shouldInjectReducer) {
                const firstLetterLowerCaseName = `${componentName.slice(0, 1).toLowerCase()}${componentName.slice(1)}`;
                const reducerPath = `${parsedPathObj.dir}${path.sep}reducer.ts`;

                if (fs.existsSync(reducerPath)) {
                    const reducerContent = fs.readFileSync(reducerPath, "utf-8");
                    if (/export\s+default\s+function[^(]*\(/.test(reducerContent)) {
                        paramArr.splice(1, 0, "alcorInjectedReducer");
                        injectedReducerImport = `import { default as alcorInjectedReducer } from "./reducer";`;
                    } else if ((new RegExp(`export\\s+function\\s+${firstLetterLowerCaseName}Reducer\\s*\\(`)).test(reducerContent)) {
                        paramArr.splice(1, 0, "alcorInjectedReducer");
                        injectedReducerImport = `import { ${firstLetterLowerCaseName}Reducer as alcorInjectedReducer } from "./reducer";`;
                    } else {
                        emsg = `cannot find default reducer function for the component: ${red(sourcePath)}`;
                        callback(new Error(emsg), "");
                        return;
                    }
                } else {
                    emsg = `cannot find reducer file: ${red(reducerPath)}`;
                    callback(new Error(emsg), "");
                    return;
                }
            }
            if (shouldInjectReducerName) {
                paramArr[2] = `"${injectedReducerName}"`;
            }

            if (shouldInjectReducer || shouldInjectReducerName) {
                let str = outterMatched[1].replace(excludeChildString, paramArr.join(','));
                str = outterMatched[0].replace(outterMatched[1], str);
                callback(null, injectedReducerImport + source.replace(outterMatched[0], str));
                return;
            }
        }
    }

    callback(null, source);
    return;
}