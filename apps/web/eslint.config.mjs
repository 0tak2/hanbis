import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { files: ['src/dto/*.ts'], rules: {
    '@typescript-eslint/no-empty-object-type': ['error', { allowInterfaces: 'with-single-extends' }],
  } },
  { files: ['src/design-system/hanbis.d.ts'], rules: { '@typescript-eslint/triple-slash-reference': 'off' } },
  // 음식 사진은 운영자가 관리하는 CDN 주소를 직접 표시한다.
  { rules: { '@next/next/no-img-element': 'off' } },
  { files: ['**/*.{js,jsx,ts,tsx,mjs,cjs}'], rules: {
    'no-restricted-imports': ['warn', { paths: [{ name: 'react', importNames: ['useEffect'], message: 'useEffect 대신 렌더링, 이벤트 핸들러 또는 외부 스토어 구독을 사용하세요.' }] }],
    'no-restricted-syntax': ['warn', {
      selector: "MemberExpression[property.name='useEffect'], MemberExpression[computed=true][property.value='useEffect']",
      message: 'useEffect 대신 렌더링, 이벤트 핸들러 또는 외부 스토어 구독을 사용하세요.',
    }],
  } },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
