import { AuthPasswordService } from './auth-password.service.js';

describe('AuthPasswordService', () => {
  const service = new AuthPasswordService();

  it('비밀번호를 NFC 정규화한 Argon2id PHC 값으로 검증한다', async () => {
    const encoded = await service.hash('비밀번호Password!123');
    expect(encoded).toContain('$argon2id$');
    expect(await service.verify(encoded, '비밀번호Password!123')).toBe(true);
    expect(await service.verify(encoded, '다른비밀번호Password!123')).toBe(false);
  });

  it('같은 정규 문자열로 입력한 비밀번호를 동일하게 검증한다', async () => {
    const encoded = await service.hash('e\u0301Password!123456');
    expect(await service.verify(encoded, 'éPassword!123456')).toBe(true);
  });

  it('현재 Argon2id 비용을 충족하는 해시는 다시 계산하지 않는다', async () => {
    const encoded = await service.hash('검증Password!123456');
    expect(service.needsRehash(encoded)).toBe(false);
  });
});
