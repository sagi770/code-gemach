import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules', 'coverage', '.superpowers', '.claude', '.agents', 'tests/rehearsal/project'] },
  ...tseslint.configs.recommended,
);
