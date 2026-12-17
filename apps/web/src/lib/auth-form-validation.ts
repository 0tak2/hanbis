export function validatePasswordLength(value: string) {
  const length = Array.from(value.normalize('NFC')).length;
  return length >= 15 && length <= 128 || '비밀번호를 15~128자로 입력해 주세요.';
}

export function validateNicknameLength(value: string) {
  const length = Array.from(value.normalize('NFC').trim()).length;
  return length >= 1 && length <= 30 || '닉네임을 1~30자로 입력해 주세요.';
}
