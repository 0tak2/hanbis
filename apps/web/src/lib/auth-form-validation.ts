export function validatePasswordLength(value: string) {
  const length = Array.from(value.normalize('NFC')).length;
  return length >= 15 && length <= 128 || '비밀번호는 15~128자여야 합니다.';
}

export function validateNicknameLength(value: string) {
  const length = Array.from(value.normalize('NFC').trim()).length;
  return length >= 1 && length <= 30 || '닉네임은 1~30자여야 합니다.';
}
