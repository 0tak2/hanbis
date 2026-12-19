-- 이메일 인증 코드 검증 및 시도 횟수 관리 | 호출: ../auth-redis.store.ts의 verifyChallenge | KEYS[1]: 인증 요청 키 | ARGV[1]: 제출된 인증 코드의 SHA-256 해시(목적과 이메일 포함)
local raw = redis.call('GET', KEYS[1])
if not raw then return -1 end
local challenge = cjson.decode(raw)
if challenge.attempts >= 5 then redis.call('DEL', KEYS[1]); return -2 end
if challenge.digest ~= ARGV[1] then
  challenge.attempts = challenge.attempts + 1
  redis.call('SET', KEYS[1], cjson.encode(challenge), 'KEEPTTL')
  return 0
end
redis.call('DEL', KEYS[1])
return raw
