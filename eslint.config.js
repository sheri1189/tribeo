const expoConfig = require('eslint-config-expo/flat');

module.exports = [
  ...expoConfig,
  { ignores: ['legacy/**', 'backups/**', '.local-db/**', 'dist/*', 'node_modules/*', '.expo/*', 'supabase/functions/**', 'scripts/**', 'coverage/*'] },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      // Reanimated shared values (`sv.value = ...`) are mutable by design; the React Compiler lint cannot model them.
      'react-hooks/immutability': 'off',
      'import/no-named-as-default-member': 'off',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'lucide-react-native', message: 'Import icons only through src/components/ui/Icon.tsx' },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "CallExpression[callee.object.name='Alert'][callee.property.name='alert']", message: 'Use Toast/Dialog, not Alert.alert (Section 8.12).' },
      ],
    },
  },
  {
    files: ['src/components/ui/Icon.tsx', 'src/lib/permissions.ts', '**/__tests__/**'],
    rules: { 'no-restricted-imports': 'off', 'no-restricted-syntax': 'off' },
  },
];
