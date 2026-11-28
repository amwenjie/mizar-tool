import jsLint from "@eslint/js";
import tsESLintPlugin from "@typescript-eslint/eslint-plugin";
import tsESLintParser from "@typescript-eslint/parser";
import { defineConfig } from 'eslint/config';
import reactPlugin from "eslint-plugin-react";
import globals from "globals";
import tsESLint from 'typescript-eslint';

import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const customeLintConfig = [
    {
        files: ['**/*.{js,jsx,mjs,cjs,ts,tsx}'],
        ignores: ["dist/", "node_modules/"],
        ...reactPlugin.configs.flat.recommended,
        languageOptions: {
            parser: tsESLintParser,
            ...reactPlugin.configs.flat.recommended.languageOptions,
            parserOptions: {
                tsconfigRootDir: __dirname,
                project: ["./tsconfig.json"],
            },
            globals: {
                ...globals.serviceworker,
                ...globals.browser,
            },
        },
        plugins: {
            "@typescript-eslint": tsESLintPlugin,
            react: reactPlugin,
        },
        rules: {
            "@typescript-esling/no-require-imports": 0,
            "@typescript-eslint/no-misused-promises": 0,
            "@typescript-eslint/require-await": 0,
            "@typescript-eslint/no-empty-function": 0,
            "@typescript-eslint/no-unsafe-return": 0,
            "@typescript-eslint/no-unused-vars": 0,
            "@typescript-eslint/no-unsafe-argument": 0,
            "@typescript-eslint/no-unsafe-call": 0,
            "@typescript-eslint/no-unsafe-assignment": 0,
            "@typescript-eslint/restrict-plus-operands": 0,
            "@typescript-eslint/no-unsafe-member-access": 0,
            "@typescript-eslint/restrict-template-expressions": 0,
            "@typescript-eslint/no-floating-promises": 0,
            "@typescript-eslint/no-explicit-any": 0,
            "@typescript-eslint/no-unused-expressions": 0,
            "@typescript-eslint/ban-ts-comment": 0,
            "no-useless-assignment": 0,
        },
    },
];

export default defineConfig(
    jsLint.configs.recommended,
    ...tsESLint.configs.recommended,
    ...customeLintConfig,
);