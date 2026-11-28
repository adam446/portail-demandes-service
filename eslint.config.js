import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

// Détails techniques interdits dans le coeur applicatif (domaine + cas d'utilisation).
const FORBIDDEN_IN_CORE = [
  { name: 'express', message: 'Le coeur ne doit pas dépendre du framework Web.' },
  { name: 'react', message: 'Le coeur ne doit pas dépendre de React.' },
  { name: 'react-dom', message: 'Le coeur ne doit pas dépendre de React.' },
  { name: 'zod', message: "La validation d'interface appartient à l'adaptateur HTTP." },
  { name: 'pg', message: 'Le coeur ne doit pas dépendre d’un client SQL concret.' },
  { name: 'better-sqlite3', message: 'Le coeur ne doit pas dépendre d’un client SQL concret.' },
  { name: 'node:http', message: 'Le coeur ne doit pas manipuler HTTP.' },
];

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/domain/**/*.ts', 'src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: FORBIDDEN_IN_CORE,
          patterns: [
            { group: ['**/adapters/**'], message: 'Le coeur ne doit pas importer un adaptateur.' },
          ],
        },
      ],
    },
  },
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: FORBIDDEN_IN_CORE,
          patterns: [
            {
              group: ['**/adapters/**'],
              message: 'Le domaine ne doit pas importer un adaptateur.',
            },
            {
              group: ['**/application/**'],
              message: 'Le domaine ne connaît pas les cas d’utilisation.',
            },
          ],
        },
      ],
    },
  },
);
