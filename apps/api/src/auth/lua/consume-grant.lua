-- 일회용 인증 권한의 목적 확인 및 소비 | 호출: ../auth-redis.store.ts의 consumeGrant | KEYS[1]: 인증 권한 키 | ARGV[1]: 인증 목적(signup, password-reset, recovery)
local raw = redis.call('GET', KEYS[1])
if not raw then return false end
local grant = cjson.decode(raw)
if grant.purpose ~= ARGV[1] then return false end
redis.call('DEL', KEYS[1])
return raw
