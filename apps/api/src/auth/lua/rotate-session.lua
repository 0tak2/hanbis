-- 리프레시 토큰 식별자 교체 및 재사용 감지 | 호출: ../auth-redis.store.ts의 rotateSession | KEYS[1]: 세션 키 | ARGV[1]: 현재 리프레시 토큰 JTI | ARGV[2]: 새 리프레시 토큰 JTI
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local session = cjson.decode(raw)
if session.refreshJti ~= ARGV[1] then
  redis.call('DEL', KEYS[1])
  return -1
end
session.refreshJti = ARGV[2]
redis.call('SET', KEYS[1], cjson.encode(session), 'PXAT', session.expiresAt)
return 1
