#!/usr/bin/env bash
# Usage: bash scripts/smoke-admissions.sh   (API and web running, plus pnpm infra:up).
# The public form allows 5 requests a minute, so wait a minute between runs.
set -euo pipefail
cd "$(dirname "$0")/.."
API=${API_URL:-http://localhost:4000}
WEB=${WEB_URL:-http://localhost:3000}
S=$(date +%s)
pass=0; fail=0
json() { node -pe "try { const d=JSON.parse(require('fs').readFileSync(0,'utf8')); $1 } catch(e) { 'PARSE-ERROR' }"; }
check() { if [ "$2" = "$3" ]; then echo "✔ $1"; pass=$((pass+1)); else echo "✘ $1 (got: $2, want: $3)"; fail=$((fail+1)); fi; }
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
where() { curl -s -o /dev/null -w "%{redirect_url}" "$@" | sed "s|^$WEB||"; }
has() { local html; html=$(curl -s ${1:+-b "$1"} "$WEB$2"); if grep -q -- "$3" <<<"$html"; then echo yes; else echo no; fi; }
sql() { docker compose -f infra/docker-compose.yml exec -T postgres psql -U shiksha -d shiksha -tAc "$1" | tr -d ' \r\n'; }
login() { curl -s -X POST "$API/auth/login" -H 'content-type: application/json' \
  -d "{\"tenant\":\"$1\",\"email\":\"$2\",\"password\":\"${3:-demo1234}\"}" | json 'd.accessToken'; }
rq() { # token method path [body...]
  local t=$1 m=$2 p=$3; shift 3
  if [ $# -gt 0 ]; then curl -s -X "$m" "$API$p" -H "authorization: Bearer $t" -H 'content-type: application/json' --data-binary "$*"
  else curl -s -X "$m" "$API$p" -H "authorization: Bearer $t"; fi
}
pubpost() { curl -s -o /tmp/pub.body -w "%{http_code}" -X POST "$API/public/enquiries" -H 'content-type: application/json' --data-binary "$1"; }

AT=$(login demo-academy admin@demo.test); TT=$(login demo-academy teacher@demo.test)
S1=$(login demo-academy student1@demo.test); OTHER=$(login other-academy admin@other.test)
PH="9${S: -9}"; NAME="Adm Lead $S"; EM="adm$S@demo.test"; QN="${NAME// /+}"

echo "--- the public form ---"
check "the public page gives the institute's name and courses" "$(curl -s "$API/public/institutes/demo-academy" | json 'd.name+"|"+Array.isArray(d.courses)')" "Demo Academy|true"
check "an unknown institute is a 404" "$(curl -s "$API/public/institutes/no-such-institute" | json 'd.error.code')" not_found
BODY=$(printf '{"institute":"demo-academy","name":"%s","phone":"%s","email":"%s","message":"Interested in NEET"}' "$NAME" "$PH" "$EM")
check "an enquiry is accepted (201)" "$(pubpost "$BODY")" 201
BOT=$(printf '{"institute":"demo-academy","name":"Bot %s","phone":"9%s0","website":"http://spam.example"}' "$S" "${S: -8}")
check "a bot that fills the hidden field is told 201 as well" "$(pubpost "$BOT")" 201
check "the same phone again is accepted quietly (201)" "$(pubpost "$BODY")" 201
BADP=$(printf '{"institute":"demo-academy","name":"Bad Phone %s","phone":"abc123"}' "$S")
check "an invalid phone number is a 400" "$(pubpost "$BADP")" 400
check "...with a plain message" "$(json 'd.error.message' < /tmp/pub.body)" "Enter a valid phone number."
UNK=$(printf '{"institute":"no-such-institute","name":"Nobody Here","phone":"9876543210"}')
check "an enquiry to an unknown institute is a 404" "$(pubpost "$UNK")" 404
check "the sixth request in a minute is rate limited (429)" "$(pubpost "$BODY")" 429

echo "--- what staff see ---"
L=$(rq "$AT" GET "/leads?q=$QN")
check "the enquiry appears exactly once" "$(echo "$L" | json 'd.total')" 1
check "...as new, from the website" "$(echo "$L" | json '[d.items[0].status,d.items[0].source].join()')" new,website
check "...with the phone cleaned up" "$(echo "$L" | json 'd.items[0].phone')" "$PH"
LID=$(echo "$L" | json 'd.items[0].id')
check "the repeat enquiry did not create a second one" "$(rq "$AT" GET "/leads?q=$PH" | json 'd.total')" 1
check "the bot's enquiry was dropped" "$(rq "$AT" GET "/leads?q=Bot+$S" | json 'd.total')" 0
check "one acknowledgement email was queued" "$(sql "select count(*) from email_outbox where to_email='$EM' and subject like '%received your enquiry%'")" 1
check "a student can't read enquiries" "$(rq "$S1" GET /leads | json 'd.error.code')" forbidden
check "a teacher can't read them either" "$(rq "$TT" GET /leads | json 'd.error.code')" forbidden
check "another institute can't see the enquiry" "$(rq "$OTHER" GET "/leads/$LID" | json 'd.error.code')" not_found
check "...nor in its list" "$(rq "$OTHER" GET "/leads?q=$QN" | json 'd.total')" 0

echo "--- working an enquiry ---"
check "status moves to contacted" "$(rq "$AT" PATCH "/leads/$LID" '{"status":"contacted"}' | json 'd.ok')" true
check "status can't be set to admitted by hand" "$(rq "$AT" PATCH "/leads/$LID" '{"status":"admitted"}' | json 'd.error.message.includes("Admit")')" true
YDAY=$(node -pe 'new Date(Date.now()-86400e3).toISOString().slice(0,10)')
rq "$AT" PATCH "/leads/$LID" "$(printf '{"nextFollowUpOn":"%s","entranceScore":82.5}' "$YDAY")" >/dev/null
DET=$(rq "$AT" GET "/leads/$LID")
check "the follow-up date and score were saved" "$(echo "$DET" | json '[d.nextFollowUpOn,d.entranceScore].join()')" "$YDAY,82.5"
check "an overdue follow-up is flagged in the list" "$(rq "$AT" GET "/leads?q=$QN" | json 'd.items[0].followUpDue')" true
check "an empty update is refused" "$(rq "$AT" PATCH "/leads/$LID" '{}' | json 'd.error.code')" bad_request
check "a score of 20000 is refused" "$(rq "$AT" PATCH "/leads/$LID" '{"entranceScore":20000}' | json 'd.error.code')" validation_error
check "a note is added" "$(rq "$AT" POST "/leads/$LID/notes" '{"body":"Called the parent, will visit Saturday."}' | json 'd.ok')" true
check "the note shows on the enquiry" "$(rq "$AT" GET "/leads/$LID" | json 'd.notes[0].body')" "Called the parent, will visit Saturday."
check "an empty note is refused" "$(rq "$AT" POST "/leads/$LID/notes" '{"body":"  "}' | json 'd.error.code')" validation_error
FN=$(rq "$AT" GET /leads/funnel)
check "the funnel counts enquiries" "$(echo "$FN" | json 'd.total>=1')" true
check "...and overdue follow-ups" "$(echo "$FN" | json 'd.followUpsDue>=1')" true

echo "--- merit list ---"
COURSE=$(rq "$AT" POST /courses "$(printf '{"name":"Adm Course %s","code":"AC%s"}' "$S" "$S")" | json 'd.id')
mklead() { rq "$AT" POST /leads "$(printf '{"name":"%s","phone":"%s","email":"%s","courseId":"%s","source":"walk-in"}' "$1" "$2" "$3" "$COURSE")"; }
M1=$(mklead "Merit A $S" "9${S: -8}1" "ma$S@demo.test" | json 'd.id')
M2=$(mklead "Merit B $S" "9${S: -8}2" "mb$S@demo.test" | json 'd.id')
M3=$(mklead "Merit C $S" "9${S: -8}3" "mc$S@demo.test" | json 'd.id')
M4=$(mklead "Merit D $S" "9${S: -8}4" "md$S@demo.test" | json 'd.id')
check "four enquiries were added" "$([ "$M1" != undefined ] && [ "$M4" != undefined ] && echo yes)" yes
for pair in "$M1:90" "$M2:90" "$M3:70"; do rq "$AT" PATCH "/leads/${pair%%:*}" "$(printf '{"entranceScore":%s}' "${pair##*:}")" >/dev/null; done
MR=$(rq "$AT" GET "/leads/merit?courseId=$COURSE")
check "only scored enquiries are listed" "$(echo "$MR" | json 'd.length')" 3
check "ranks are 1, 1, 3: ties share a position" "$(echo "$MR" | json 'd.map(r=>r.rank).join()')" 1,1,3
check "an enquiry with no score is left out" "$(echo "$MR" | json "d.some(r=>r.id==='$M4')")" false
check "a teacher can't see the merit list" "$(rq "$TT" GET /leads/merit | json 'd.error.code')" forbidden

echo "--- admitting ---"
B1=$(rq "$AT" POST /batches "$(printf '{"courseId":"%s","name":"Adm One %s","capacity":1}' "$COURSE" "$S")" | json 'd.id')
B2=$(rq "$AT" POST /batches "$(printf '{"courseId":"%s","name":"Adm Two %s","capacity":5}' "$COURSE" "$S")" | json 'd.id')
NOEM=$(rq "$AT" POST /leads "$(printf '{"name":"No Email %s","phone":"9%s5"}' "$S" "${S: -8}")" | json 'd.id')
check "an enquiry with no email can't be admitted" "$(rq "$AT" POST "/leads/$NOEM/convert" "$(printf '{"batchId":"%s"}' "$B1")" | json 'd.error.code')" bad_request
check "a teacher can't admit" "$(rq "$TT" POST "/leads/$M1/convert" "$(printf '{"batchId":"%s"}' "$B1")" | json 'd.error.code')" forbidden
C1=$(rq "$AT" POST "/leads/$M1/convert" "$(printf '{"batchId":"%s"}' "$B1")")
ADM1=$(echo "$C1" | json 'd.admissionNo')
check "the first enquiry is admitted" "$(echo "$C1" | json 'Boolean(d.studentId && d.temporaryPassword)')" true
check "the admission number looks like ADM-year-number" "$(node -pe "/^ADM-[0-9]{4}-[0-9]{4,}\$/.test('$ADM1')")" true
check "it is also the student's roll number" "$(echo "$C1" | json 'd.rollNo===d.admissionNo')" true
SA=$(login demo-academy "ma$S@demo.test" "$(echo "$C1" | json 'd.temporaryPassword')")
check "the new student can sign in" "$(rq "$SA" GET /auth/me | json 'd.role')" student
check "the existing search finds them by admission number" "$(rq "$AT" GET "/students?q=$ADM1" | json 'd.items[0].rollNo')" "$ADM1"
check "they are enrolled in the batch" "$(rq "$AT" GET "/batches/$B1" | json 'd.enrolled')" 1
check "the enquiry is now admitted" "$(rq "$AT" GET "/leads/$M1" | json '[d.status,Boolean(d.studentId),d.admissionNo].join()')" "admitted,true,$ADM1"
check "admitting twice is refused" "$(rq "$AT" POST "/leads/$M1/convert" "$(printf '{"batchId":"%s"}' "$B2")" | json 'd.error.code')" conflict
check "an admitted enquiry can't be edited" "$(rq "$AT" PATCH "/leads/$M1" '{"status":"lost"}' | json 'd.error.code')" conflict
check "...but it still takes notes" "$(rq "$AT" POST "/leads/$M1/notes" '{"body":"Paid the first installment."}' | json 'd.ok')" true
check "a full batch refuses the next admission" "$(rq "$AT" POST "/leads/$M2/convert" "$(printf '{"batchId":"%s"}' "$B1")" | json 'd.error.message.includes("full")')" true
check "...and leaves the enquiry untouched" "$(rq "$AT" GET "/leads/$M2" | json 'd.status+"|"+d.admissionNo')" "new|null"
C2=$(rq "$AT" POST "/leads/$M2/convert" "$(printf '{"batchId":"%s"}' "$B2")")
ADM2=$(echo "$C2" | json 'd.admissionNo')
check "the next admission goes through, in a batch with room" "$(echo "$C2" | json 'Boolean(d.studentId)')" true
check "admission numbers count upwards" "$(node -pe "Number('$ADM2'.split('-')[2]) > Number('$ADM1'.split('-')[2])")" true
TAKEN=$(rq "$AT" POST /leads "$(printf '{"name":"Taken Email %s","phone":"9%s6","email":"admin@demo.test"}' "$S" "${S: -8}")" | json 'd.id')
check "an email that already has an account is refused" "$(rq "$AT" POST "/leads/$TAKEN/convert" "$(printf '{"batchId":"%s"}' "$B2")" | json 'd.error.code')" conflict
check "...and the enquiry stays open" "$(rq "$AT" GET "/leads/$TAKEN" | json 'd.status')" new
check "the funnel shows the admissions" "$(rq "$AT" GET /leads/funnel | json 'd.byStatus.admitted>=2 && typeof d.conversion==="number"')" true

echo "--- web ---"
JA=$(mktemp); JT=$(mktemp)
curl -s -c "$JA" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"admin@demo.test","password":"demo1234"}' >/dev/null
curl -s -c "$JT" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"teacher@demo.test","password":"demo1234"}' >/dev/null
check "the public form opens without signing in" "$(has "" /apply/demo-academy 'Send enquiry')" yes
check "...and shows the institute's name" "$(has "" /apply/demo-academy 'Demo Academy')" yes
check "an unknown institute's form is a 404" "$(code "$WEB/apply/no-such-institute")" 404
check "the admissions page renders for an admin" "$(has "$JA" /admin/admissions 'Add an enquiry')" yes
check "...and lists the website enquiry" "$(has "$JA" "/admin/admissions?q=$QN" "$NAME")" yes
check "the enquiry page offers admission" "$(has "$JA" "/admin/admissions/$LID" 'Admit this student')" yes
check "...and shows its notes" "$(has "$JA" "/admin/admissions/$LID" 'Called the parent')" yes
check "an unknown enquiry is a 404" "$(code -b "$JA" "$WEB/admin/admissions/00000000-0000-4000-8000-000000000000")" 404
check "the merit page lists the remaining scored enquiry" "$(has "$JA" /admin/admissions/merit "Merit C $S")" yes
check "the dashboard shows the follow-up tile" "$(has "$JA" /admin 'Enquiries to follow up')" yes
check "teachers are kept out of admissions" "$(where -b "$JT" "$WEB/admin/admissions")" /teacher
check "signed-out visitors are kept out of the admin page" "$(where "$WEB/admin/admissions")" /login
rm -f "$JA" "$JT"

check "audit chain is intact" "$(rq "$AT" GET /audit/verify | json 'd.ok')" true
echo; echo "$pass passed, $fail failed"; [ "$fail" -eq 0 ]
