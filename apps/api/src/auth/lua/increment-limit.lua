-- 요청 횟수 증가 및 최초 만료 시간 설정 | 호출: ../auth-redis.store.ts의 incrementLimit | KEYS[1]: 요청 횟수 키 | ARGV[1]: 만료 시간(초)
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
