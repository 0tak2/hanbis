import { emailSchema, newPasswordSchema, nicknameSchema } from '../common/auth-validation.js';

describe('인증 요청 입력 검증', () => {
  it('이메일 공백을 제거하고 소문자로 정규화한다', () => {
    expect(emailSchema.parse(' Test.User@Example.COM ')).toBe('test.user@example.com');
  });

  it('닉네임을 NFC와 공백 정리 후 Unicode 코드포인트 1~30자로 제한한다', () => {
    expect(nicknameSchema.parse('  e\u0301 사용자  ')).toBe('é 사용자');
    expect(nicknameSchema.safeParse('   ').success).toBe(false);
    expect(nicknameSchema.safeParse('이'.repeat(31)).success).toBe(false);
  });

  it('비밀번호를 NFC로 바꾸고 Unicode 코드포인트 15~128자로 제한한다', () => {
    expect(newPasswordSchema.parse('e\u0301'.repeat(15))).toBe('é'.repeat(15));
    expect(newPasswordSchema.safeParse('가'.repeat(14)).success).toBe(false);
    expect(newPasswordSchema.safeParse('가'.repeat(129)).success).toBe(false);
    expect(newPasswordSchema.parse(' 😀'.repeat(8))).toBe(' 😀'.repeat(8));
  });
});
