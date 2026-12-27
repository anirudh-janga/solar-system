import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', '.cache/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    // In tests a wrong assumption should crash the test, which is what `!` does.
    files: ['**/*.test.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    // Other code uses core/ through core/api/, so its internals can change freely. Landmark
    // catalogues stay importable by path: each world owns one, and there is no shared list.
    files: ['src/**/*.ts', 'test/**/*.ts', 'tools/**/*.ts', 'scripts/**/*.ts'],
    ignores: ['src/core/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(\\.{1,2}/)+(src/)?core/(?!api/|landmarks/)',
              message: 'Import from core/api/. If something is missing there, see AGENTS.md.',
            },
          ],
        },
      ],
    },
  },
  {
    // A body is not always at the scene's origin, so this is not its surface direction.
    files: ['src/scenes/**/*.ts'],
    // Temporary: written before the rule. Take each file out when it moves to the body frame.
    // test/body-frame-boundary.test.ts keeps the uses in these files from growing.
    ignores: [
      'src/scenes/proceduralMars.ts',
      'src/scenes/proceduralMercury.ts',
      'src/scenes/proceduralMoon.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[
          "CallExpression[callee.name='normalize'][arguments.0.name='positionWorld']",
          "CallExpression[callee.object.name='positionWorld'][callee.property.name='normalize']",
        ].map((selector) => ({
          selector,
          message: 'The body may not be at the scene origin. Subtract its centre first.',
        })),
      ],
    },
  },
  {
    // core/ holds every truth-critical pure function. It must stay renderer-free,
    // so it can be tested in Node and survive three.js upgrades untouched.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['three', 'three/*'],
              message: 'core/ must not depend on three.js. Keep it pure TypeScript.',
            },
            {
              regex: '^\\.{1,2}/(\\.\\./)*api/',
              message: 'core/api/ is for code outside core/. Import the module itself.',
            },
          ],
        },
      ],
    },
  },
);
