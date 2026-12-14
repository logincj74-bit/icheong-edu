#!/usr/bin/env bash
# 같은 request_id 동시 전송 → 브리핑 1건, 기록 1건(attempts 1). 다른 request_id 같은 주 동시 → 브리핑 1건.
set -euo pipefail
db="$1"
q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" -At "$@"; }
payload='{"week_start":"2027-02-01","title":"동시 브리핑","body":"본문"}'
for i in $(seq 1 8); do
  q -c "set role service_role; select public.edu_ingest_briefing('same-request-01', '$payload')->>'status';" >/dev/null &
  q -c "set role service_role; select public.edu_ingest_briefing('diff-request-0$i', '$payload')->>'status';" >/dev/null &
done
wait
[ "$(q -c "select count(*) from public.edu_briefings where week_start='2027-02-01'")" = 1 ] || { echo "FAIL: 동시 브리핑 중복"; exit 1; }
[ "$(q -c "select attempts from public.edu_briefing_ingest_log where request_id='same-request-01'")" = 1 ] || { echo "FAIL: 동시 재전송 기록"; exit 1; }
[ "$(q -c "select count(*) from public.edu_briefing_ingest_log where week_start='2027-02-01'")" = 9 ] || { echo "FAIL: 기록 수"; exit 1; }
echo "OK: 동시 수신 (같은 요청 8회·다른 요청 8회 → 브리핑 1건)"
