/**
 * ============================================================
 * FILE: eslint.config.js
 * PURPOSE: Tells ESLint (the code proofreader) which rules to enforce.
 * USED BY: the "npm run lint" command and the VS Code ESLint extension.
 * HOW IT WORKS (plain English): 1) skips folders we never check
 *   (installed packages, build output, generated code) 2) applies the standard
 *   recommended JavaScript and TypeScript rules 3) turns off rules that
 *   clash with Prettier 4) forbids the "any" type completely.
 * RELATED REQUIREMENT: Section 9.4: Prettier + ESLint, strict TypeScript, no "any"
 * ============================================================
 */

import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

// ------------------------------------------------------------
// SECTION 1: The rule list
// What it does: combines the base rules, the TypeScript rules and our own.
// Why: one place to see and change how strict the project is.
// ------------------------------------------------------------
export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/generated/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  { rules: { '@typescript-eslint/no-explicit-any': 'error' } },
];
