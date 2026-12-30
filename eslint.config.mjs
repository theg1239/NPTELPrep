import parser from '@babel/eslint-parser';
import hooks from 'eslint-plugin-react-hooks';
import next from '@next/eslint-plugin-next';
import prettier from 'eslint-config-prettier';

export default [
  {
    ignores: [
      '.local/**',
      '.next/**',
      '.vinext/**',
      '.cloudflare/**',
      'dist/**',
      'prisma/generated/**',
      'next-env.d.ts',
    ],
  },
  {
    files: ['**/*.{ts,tsx,mts}'],
    languageOptions: {
      parser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: { plugins: ['@babel/plugin-syntax-typescript', '@babel/plugin-syntax-jsx'] },
      },
    },
    plugins: { 'react-hooks': hooks, '@next/next': next },
    rules: {
      ...next.configs['core-web-vitals'].rules,
      ...hooks.configs.flat.recommended.rules,
      'react-hooks/set-state-in-effect': 'warn',
      'no-restricted-syntax': [
        'error',
        { selector: 'TSAnyKeyword', message: 'Narrow unknown input at the boundary.' },
        { selector: 'TSNonNullExpression', message: 'Handle the missing value.' },
        {
          selector: "TSAsExpression:not([typeAnnotation.typeName.name='const']), TSTypeAssertion",
          message: 'Only as const is allowed.',
        },
      ],
    },
  },
  prettier,
];
