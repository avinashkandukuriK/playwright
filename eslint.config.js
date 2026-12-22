const tseslint = require('typescript-eslint');
module.exports = [
  { ignores: ['reports/**','artifacts/**','node_modules/**','playwright/.auth/**'] },
  ...tseslint.configs.recommended.map(config=>({...config,files:['**/*.ts']})),
  {files:['src/fixtures/*.ts'],rules:{'no-empty-pattern':'off'}},
  {files:['**/*.ts'],rules:{'no-debugger':'error','no-duplicate-imports':'error'}}
];
