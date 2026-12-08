// 린트 규칙. CI는 이것만 돌린다(npm run lint). 모양(줄 바꿈, 따옴표)은 prettier가 맡고 여기서는 틀린 코드만 잡는다.
import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import globals from 'globals'
import prettier from 'eslint-config-prettier'

export default [
  // 작업 환경이 생성하는 런타임은 앱 소스 검사가 아니다.
  { ignores: ['dist/**', 'node_modules/**', 'tools/**', '.github/modernize/.runtime/**'] },
  js.configs.recommended,
  ...vue.configs['flat/recommended'],
  prettier,
  {
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'vue/no-unused-vars': 'error',
      'vue/no-unused-components': 'error',
      // Vue 스타일 가이드 우선순위 A: 조각 이름은 두 낱말 이상. 옛 한 낱말 이름만 예외로 둔다(새로 만들지 않는다)
      'vue/multi-word-component-names': ['error', { ignores: ['Monitoring', 'Rca', 'Ask', 'Alarm', 'Sk', 'Toast'] }],
      // 템플릿에서는 조각을 PascalCase로 쓴다(우선순위 B)
      'vue/component-name-in-template-casing': ['error', 'PascalCase', { registeredComponentsOnly: true }],
      'vue/prop-name-casing': ['error', 'camelCase'],
      'vue/require-prop-types': 'error',
      'vue/no-use-v-if-with-v-for': 'error',
      'vue/require-v-for-key': 'error',
      'vue/require-default-prop': 'off',
      'vue/no-v-html': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'smart'],
    },
  },
]
