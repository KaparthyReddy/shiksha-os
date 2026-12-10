#!/usr/bin/env bash
# Usage: bash scripts/smoke-comms.sh   (API, web and pnpm infra:up running). About 8 logins, so wait a minute after other scripts.
set -euo pipefail
cd "$(dirname "$0")/.."
API=${API_URL:-http://localhost:4000}
WEB=${WEB_URL:-http://localhost:3000}
S=$(date +%s)
pass=0; fail=0
json() { node -pe "try { const d=JSON.parse(require('fs').readFileSync(0,'utf8')); $1 } catch(e) { 'PARSE-ERROR' }"; }
check() { if [ "$2" = "$3" ]; then echo "✔ $1"; pass=$((pass+1)); else echo "✘ $1 (got: $2, want: $3)"; fail=$((fail+1)); fi; }
where() { curl -s -o /dev/null -w "%{redirect_url}" "$@" | sed "s|^$WEB||"; }
has() { local html; html=$(curl -s -b "$1" "$WEB$2"); if grep -q -- "$3" <<<"$html"; then echo yes; else echo no; fi; }
sql() { docker compose -f infra/docker-compose.yml exec -T postgres psql -U shiksha -d shiksha -tAc "$1" | tr -d ' \r\n'; }
login() { curl -s -X POST "$API/auth/login" -H 'content-type: application/json' \
  -d "{\"tenant\":\"$1\",\"email\":\"$2\",\"password\":\"${3:-demo1234}\"}" | json 'd.accessToken'; }
rq() { # token method path [body]
  if [ -n "${4:-}" ]; then curl -s -X "$2" "$API$3" -H "authorization: Bearer $1" -H 'content-type: application/json' -d "$4"
  else curl -s -X "$2" "$API$3" -H "authorization: Bearer $1"; fi
}
worker() { pnpm --filter @shiksha/worker run once "$1" >/dev/null 2>&1; }

AT=$(login demo-academy admin@demo.test); TT=$(login demo-academy teacher@demo.test)
OTHER=$(login other-academy admin@other.test)
COURSE=$(rq "$AT" GET /courses | json 'd[0].id')
BATCH=$(rq "$AT" POST /batches "{\"courseId\":\"$COURSE\",\"name\":\"Comms Test $S\",\"capacity\":10}" | json 'd.id')
mkstu() { rq "$AT" POST /students "{\"name\":\"$1 $S\",\"email\":\"$2$S@demo.test\",\"rollNo\":\"$3-$S\"$4}"; }
A=$(mkstu CommsA commsa CA ",\"batchId\":\"$BATCH\""); C=$(mkstu CommsC commsc CC "")
R=$(mkstu CommsR commsr CR ",\"batchId\":\"$BATCH\""); P=$(mkstu CommsP commsp CP "")
SA=$(login demo-academy "commsa$S@demo.test" "$(echo "$A" | json 'd.temporaryPassword')")
SC=$(login demo-academy "commsc$S@demo.test" "$(echo "$C" | json 'd.temporaryPassword')")
RSID=$(echo "$R" | json 'd.student.id'); PSID=$(echo "$P" | json 'd.student.id')
check "test data created" "$([ "$BATCH" != undefined ] && [ -n "$SA" ] && [ -n "$SC" ] && echo yes)" yes
T1="Notice $S"; T2="Everyone $S"

echo "--- posting rules ---"
check "a student can't post" "$(rq "$SA" POST /announcements "{\"title\":\"Nope nope\",\"body\":\"x\"}" | json 'd.error.code')" forbidden
check "a title that's too short is refused" "$(rq "$AT" POST /announcements '{"title":"x","body":"hello"}' | json 'd.error.code')" validation_error
check "a teacher can't post to everyone" "$(rq "$TT" POST /announcements '{"title":"To all","body":"hello"}' | json 'd.error.code')" forbidden
check "an unassigned teacher can't post to the batch" "$(rq "$TT" POST /announcements "{\"batchId\":\"$BATCH\",\"title\":\"Sneaky post\",\"body\":\"hello\"}" | json 'd.error.code')" not_found
FID=$(rq "$AT" GET "/faculty?q=teacher@demo.test" | json 'd.items[0].id')
rq "$AT" POST "/batches/$BATCH/teachers" "{\"facultyId\":\"$FID\"}" >/dev/null
POST1=$(rq "$TT" POST /announcements "{\"batchId\":\"$BATCH\",\"title\":\"$T1\",\"body\":\"Bring your calculators.\",\"sendEmail\":true}")
ID1=$(echo "$POST1" | json 'd.id')
check "an assigned teacher posts to their batch" "$([ "$ID1" != undefined ] && [ "$ID1" != PARSE-ERROR ] && echo yes)" yes
check "the post emailed the 2 students in the batch" "$(echo "$POST1" | json 'd.emailed')" 2
POST2=$(rq "$AT" POST /announcements "{\"title\":\"$T2\",\"body\":\"The office is closed on Friday.\"}")
ID2=$(echo "$POST2" | json 'd.id')
check "an admin posts to everyone (no email)" "$(echo "$POST2" | json 'd.emailed')" 0

echo "--- emails queued ---"
check "the batch post was queued for student A" "$(sql "select count(*) from email_outbox where to_email='commsa$S@demo.test' and subject like '%$T1%'")" 1
check "...and for student R in the same batch" "$(sql "select count(*) from email_outbox where to_email='commsr$S@demo.test' and subject like '%$T1%'")" 1
check "...but not for student C outside it" "$(sql "select count(*) from email_outbox where to_email='commsc$S@demo.test' and subject like '%$T1%'")" 0
check "the no-email post queued nothing" "$(sql "select count(*) from email_outbox where subject like '%$T2%'")" 0

echo "--- the student feed ---"
FA=$(rq "$SA" GET /me/announcements)
check "student A sees the batch post" "$(echo "$FA" | json "d.items.some(i=>i.title==='$T1')")" true
check "...and the post for everyone" "$(echo "$FA" | json "d.items.some(i=>i.title==='$T2')")" true
check "...as unread" "$(echo "$FA" | json "d.items.find(i=>i.title==='$T1').read")" false
FC=$(rq "$SC" GET /me/announcements)
check "student C sees the post for everyone" "$(echo "$FC" | json "d.items.some(i=>i.title==='$T2')")" true
check "...but not the batch post" "$(echo "$FC" | json "d.items.some(i=>i.title==='$T1')")" false
check "a student can't read a post that isn't theirs" "$(rq "$SC" POST "/me/announcements/$ID1/read" | json 'd.error.code')" not_found
check "student A marks one post read" "$(rq "$SA" POST "/me/announcements/$ID1/read" | json 'd.ok')" true
check "marking it again is harmless" "$(rq "$SA" POST "/me/announcements/$ID1/read" | json 'd.ok')" true
check "the post now shows as read" "$(rq "$SA" GET /me/announcements | json "d.items.find(i=>i.title==='$T1').read")" true
check "read-all clears the rest" "$(rq "$SA" POST /me/announcements/read-all | json 'd.ok')" true
check "the unread count is then zero" "$(rq "$SA" GET /me/announcements | json 'd.unread')" 0
check "student C still has unread posts" "$(rq "$SC" GET /me/announcements | json 'd.unread>=1')" true

echo "--- staff list and deletion ---"
check "staff see how many have read the batch post" "$(rq "$TT" GET /announcements | json "d.find(a=>a.id==='$ID1').readCount")" 1
check "...out of the 2 students in the batch" "$(rq "$TT" GET /announcements | json "d.find(a=>a.id==='$ID1').audienceSize")" 2
check "the teacher sees the post for everyone" "$(rq "$TT" GET /announcements | json "d.some(a=>a.id==='$ID2')")" true
check "another institute sees none of these" "$(rq "$OTHER" GET /announcements | json "d.some(a=>a.id==='$ID1'||a.id==='$ID2')")" false
check "a teacher can't delete an admin's post" "$(rq "$TT" DELETE "/announcements/$ID2" | json 'd.error.code')" not_found
check "a student can't delete posts" "$(rq "$SA" DELETE "/announcements/$ID1" | json 'd.error.code')" forbidden
check "a teacher deletes their own post" "$(rq "$TT" DELETE "/announcements/$ID1" | json 'd.ok')" true
check "the deleted post leaves the student's feed" "$(rq "$SA" GET /me/announcements | json "d.items.some(i=>i.title==='$T1')")" false
check "an admin deletes the other" "$(rq "$AT" DELETE "/announcements/$ID2" | json 'd.ok')" true

echo "--- fee reminders ---"
TZN=$(grep -E '^APP_TIMEZONE=' .env 2>/dev/null | cut -d= -f2- || true); TZN=${TZN:-Asia/Kolkata}
# Tomorrow's date in the institute's timezone, which is what the reminder job compares against
DUE=$(node -pe 'new Intl.DateTimeFormat("en-CA",{timeZone:process.argv[1]}).format(new Date(Date.now()+86400e3))' "$TZN")
INV=$(rq "$AT" POST /invoices "{\"studentId\":\"$RSID\",\"amountPaise\":150000,\"dueOn\":\"$DUE\"}" | json 'd.id')
PINV=$(rq "$AT" POST /invoices "{\"studentId\":\"$PSID\",\"amountPaise\":50000,\"dueOn\":\"$DUE\"}" | json 'd.id')
rq "$AT" POST "/invoices/$PINV/payments" '{"amountPaise":50000,"method":"cash"}' >/dev/null
check "invoices were created" "$([ "$INV" != undefined ] && [ "$PINV" != undefined ] && echo yes)" yes
worker fee-reminders
check "an unpaid invoice due tomorrow is reminded once" "$(sql "select count(*) from email_outbox where to_email='commsr$S@demo.test' and subject like 'Fee reminder%'")" 1
check "the reminder says what is owed" "$(sql "select count(*) from email_outbox where to_email='commsr$S@demo.test' and subject like '%1,500.00%'")" 1
check "a paid invoice is not reminded" "$(sql "select count(*) from email_outbox where to_email='commsp$S@demo.test' and subject like 'Fee%'")" 0
worker fee-reminders
check "running again doesn't send a second reminder" "$(sql "select count(*) from email_outbox where to_email='commsr$S@demo.test' and subject like 'Fee%'")" 1

echo "--- class reminders ---"
SOON=$(node -pe 'new Date(Date.now()+10*60e3).toISOString()')
CLS=$(rq "$AT" POST /live-classes "{\"batchId\":\"$BATCH\",\"title\":\"Soon $S\",\"scheduledAt\":\"$SOON\",\"durationMinutes\":30}" | json 'd.id')
LATER=$(node -pe 'new Date(Date.now()+3*3600e3).toISOString()')
CLS2=$(rq "$AT" POST /live-classes "{\"batchId\":\"$BATCH\",\"title\":\"Later $S\",\"scheduledAt\":\"$LATER\",\"durationMinutes\":30}" | json 'd.id')
check "two classes were scheduled" "$([ "$CLS" != undefined ] && [ "$CLS2" != undefined ] && echo yes)" yes
worker class-reminders
check "a class starting in 10 minutes is announced to the batch" "$(sql "select count(*) from email_outbox where to_email='commsa$S@demo.test' and subject = 'Class starts soon: Soon $S'")" 1
check "...including every student in it" "$(sql "select count(*) from email_outbox where to_email='commsr$S@demo.test' and subject = 'Class starts soon: Soon $S'")" 1
check "a class 3 hours away is not announced yet" "$(sql "select count(*) from email_outbox where subject = 'Class starts soon: Later $S'")" 0
check "students outside the batch aren't emailed" "$(sql "select count(*) from email_outbox where to_email='commsc$S@demo.test' and subject like 'Class starts soon%'")" 0
worker class-reminders
check "running again doesn't announce it twice" "$(sql "select count(*) from email_outbox where to_email='commsa$S@demo.test' and subject = 'Class starts soon: Soon $S'")" 1

echo "--- web ---"
JT=$(mktemp); JA=$(mktemp); JS=$(mktemp)
curl -s -c "$JT" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"teacher@demo.test","password":"demo1234"}' >/dev/null
curl -s -c "$JA" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"admin@demo.test","password":"demo1234"}' >/dev/null
curl -s -c "$JS" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d "{\"tenant\":\"demo-academy\",\"email\":\"commsa$S@demo.test\",\"password\":\"$(echo "$A" | json 'd.temporaryPassword')\"}" >/dev/null
rq "$AT" POST /announcements "{\"title\":\"Web check $S\",\"body\":\"Visible on the page.\"}" >/dev/null
check "the staff announcements page renders for a teacher" "$(has "$JT" /staff/announcements 'Post an announcement')" yes
check "...and for an admin" "$(has "$JA" /staff/announcements 'Post an announcement')" yes
check "the admin page offers 'Everyone'" "$(has "$JA" /staff/announcements 'Everyone (all students)')" yes
check "the teacher's page doesn't offer 'Everyone'" "$(has "$JT" /staff/announcements 'Everyone (all students)')" no
check "the student's feed shows the new post" "$(has "$JS" /student/announcements "Web check $S")" yes
check "students are kept out of the staff page" "$(where -b "$JS" "$WEB/staff/announcements")" /student
rm -f "$JT" "$JA" "$JS"

check "audit chain is intact" "$(rq "$AT" GET /audit/verify | json 'd.ok')" true
echo; echo "$pass passed, $fail failed"; [ "$fail" -eq 0 ]
