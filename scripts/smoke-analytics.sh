#!/usr/bin/env bash
# Usage: bash scripts/smoke-analytics.sh   (API and web running). About 6 logins, so wait a minute after other scripts.
set -euo pipefail
cd "$(dirname "$0")/.."
API=${API_URL:-http://localhost:4000}
WEB=${WEB_URL:-http://localhost:3000}
S=$(date +%s)
pass=0; fail=0
json() { node -pe "try { const d=JSON.parse(require('fs').readFileSync(0,'utf8')); $1 } catch(e) { 'PARSE-ERROR' }"; }
check() { if [ "$2" = "$3" ]; then echo "✔ $1"; pass=$((pass+1)); else echo "✘ $1 (got: $2, want: $3)"; fail=$((fail+1)); fi; }
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
has() { local html; html=$(curl -s -b "$1" "$WEB$2"); if grep -q -- "$3" <<<"$html"; then echo yes; else echo no; fi; }
login() { curl -s -X POST "$API/auth/login" -H 'content-type: application/json' \
  -d "{\"tenant\":\"$1\",\"email\":\"$2\",\"password\":\"${3:-demo1234}\"}" | json 'd.accessToken'; }
rq() { # token method path [body...]
  local t=$1 m=$2 p=$3; shift 3
  if [ $# -gt 0 ]; then curl -s -X "$m" "$API$p" -H "authorization: Bearer $t" -H 'content-type: application/json' --data-binary "$*"
  else curl -s -X "$m" "$API$p" -H "authorization: Bearer $t"; fi
}

TZN=$(grep -E '^APP_TIMEZONE=' .env 2>/dev/null | cut -d= -f2- || true); TZN=${TZN:-Asia/Kolkata}
CUR=$(node -pe 'const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:process.argv[1],year:"numeric",month:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value])); p.year+"-"+p.month' "$TZN")

AT=$(login demo-academy admin@demo.test); TT=$(login demo-academy teacher@demo.test)
COURSE=$(rq "$AT" GET /courses | json 'd[0].id')
BATCH=$(rq "$AT" POST /batches "{\"courseId\":\"$COURSE\",\"name\":\"Analytics $S\",\"capacity\":10}" | json 'd.id')
mkstu() { rq "$AT" POST /students "{\"name\":\"$1 $S\",\"email\":\"$2$S@demo.test\",\"rollNo\":\"$3-$S\",\"batchId\":\"$BATCH\"}"; }
A=$(mkstu AnA ana NA); B=$(mkstu AnB anb NB)
ASID=$(echo "$A" | json 'd.student.id'); BSID=$(echo "$B" | json 'd.student.id')
SA=$(login demo-academy "ana$S@demo.test" "$(echo "$A" | json 'd.temporaryPassword')")
SB=$(login demo-academy "anb$S@demo.test" "$(echo "$B" | json 'd.temporaryPassword')")
check "test data created" "$([ "$BATCH" != undefined ] && [ -n "$SA" ] && [ -n "$SB" ] && echo yes)" yes

Q=$(rq "$AT" POST /questions "{\"subject\":\"Stats\",\"body\":\"Stats Q $S\",\"options\":[{\"id\":\"a\",\"text\":\"A\"},{\"id\":\"b\",\"text\":\"B\"}],\"correct\":[\"a\"]}" | json 'd.id')
EX=$(rq "$AT" POST /exams "{\"title\":\"Stats Exam $S\",\"batchId\":\"$BATCH\",\"durationMinutes\":20,\"questionIds\":[\"$Q\"]}" | json 'd.id')
rq "$AT" POST "/exams/$EX/publish" >/dev/null
take() {
  local sess now
  sess=$(rq "$1" POST "/exams/$EX/start" | json 'd.session.id'); now=$(node -pe 'Date.now()')
  rq "$1" POST "/exam-sessions/$sess/answers" "{\"answers\":[{\"questionId\":\"$Q\",\"response\":\"$2\",\"markedForReview\":false,\"clientSeq\":1,\"clientTs\":$now}]}" >/dev/null
  rq "$1" POST "/exam-sessions/$sess/submit" | json 'd.total'
}
check "A scores 4 (100%)" "$(take "$SA" a)" 4
check "B scores -1 (-25%)" "$(take "$SB" b)" -1
TODAY=$(date +%F)
rq "$AT" PUT /attendance "{\"batchId\":\"$BATCH\",\"date\":\"$TODAY\",\"records\":[{\"studentId\":\"$ASID\",\"status\":\"present\"},{\"studentId\":\"$BSID\",\"status\":\"absent\"}]}" >/dev/null

echo "--- academics overview ---"
OV=$(rq "$AT" GET /analytics/academics)
ROW() { echo "$OV" | json "JSON.stringify(d.batches.find(b=>b.id==='$BATCH')||{})"; }
check "the batch appears with its 2 students" "$(ROW | json 'd.students')" 2
check "attendance is 50% (A present, B absent)" "$(ROW | json 'd.attendancePercentage')" 50
check "exam average is 37.5% (100 and -25)" "$(ROW | json 'd.examAverage')" 37.5
check "the thresholds are reported" "$(echo "$OV" | json '[d.thresholds.attendance,d.thresholds.exam].join()')" 75,40
check "a student can't see analytics" "$(rq "$SA" GET /analytics/academics | json 'd.error.code')" forbidden

echo "--- batch detail and who needs attention ---"
BD=$(rq "$AT" GET "/analytics/batches/$BATCH")
check "the batch detail lists both students" "$(echo "$BD" | json 'd.students.length')" 2
check "B needs attention" "$(echo "$BD" | json "d.students.find(s=>s.studentId==='$BSID').attention")" true
check "A doesn't" "$(echo "$BD" | json "d.students.find(s=>s.studentId==='$ASID').attention")" false
check "students needing attention are listed first" "$(echo "$BD" | json 'd.students[0].studentId')" "$BSID"
check "A's numbers: 100% attendance, 100 exam" "$(echo "$BD" | json "(s=>s.attendance+'/'+s.exam)(d.students.find(s=>s.studentId==='$ASID'))")" 100/100
check "B's numbers: 0% attendance, -25 exam" "$(echo "$BD" | json "(s=>s.attendance+'/'+s.exam)(d.students.find(s=>s.studentId==='$BSID'))")" 0/-25

echo "--- teacher scope ---"
check "an unassigned teacher can't see the batch's analytics" "$(rq "$TT" GET "/analytics/batches/$BATCH" | json 'd.error.code')" not_found
check "...nor see the batch in the overview" "$(rq "$TT" GET /analytics/academics | json "d.batches.some(b=>b.id==='$BATCH')")" false
FID=$(rq "$AT" GET "/faculty?q=teacher@demo.test" | json 'd.items[0].id')
rq "$AT" POST "/batches/$BATCH/teachers" "{\"facultyId\":\"$FID\"}" >/dev/null
check "once assigned, they can" "$(rq "$TT" GET "/analytics/batches/$BATCH" | json 'd.students.length')" 2
check "...and see it in the overview" "$(rq "$TT" GET /analytics/academics | json "d.batches.some(b=>b.id==='$BATCH')")" true
check "a teacher can't see revenue" "$(rq "$TT" GET /analytics/revenue | json 'd.error.code')" forbidden

echo "--- revenue ---"
DUEY=$(node -pe 'new Date(Date.now()-86400e3).toISOString().slice(0,10)')
INV_A=$(rq "$AT" POST /invoices "{\"studentId\":\"$ASID\",\"amountPaise\":100000}" | json 'd.id')
rq "$AT" POST "/invoices/$INV_A/payments" '{"amountPaise":40000,"method":"cash"}' >/dev/null
rq "$AT" POST /invoices "{\"studentId\":\"$BSID\",\"amountPaise\":50000,\"dueOn\":\"$DUEY\"}" >/dev/null
RV=$(rq "$AT" GET /analytics/revenue)
check "revenue covers 12 months" "$(echo "$RV" | json 'd.months.length')" 12
check "the last month is the current month" "$(echo "$RV" | json 'd.months[11].month')" "$CUR"
check "this month's invoicing includes our 150,000 paise" "$(echo "$RV" | json 'd.months[11].invoicedPaise>=150000')" true
check "this month's collections include our 40,000" "$(echo "$RV" | json 'd.months[11].collectedPaise>=40000')" true
check "outstanding includes 60,000 + 50,000" "$(echo "$RV" | json 'd.outstandingPaise>=110000')" true
check "overdue includes the 50,000 past its due date" "$(echo "$RV" | json 'd.overduePaise>=50000')" true
check "the totals add up across the months" "$(echo "$RV" | json 'd.invoicedPaise===d.months.reduce((s,m)=>s+m.invoicedPaise,0)')" true

echo "--- web ---"
JA=$(mktemp); JT=$(mktemp)
curl -s -c "$JA" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"admin@demo.test","password":"demo1234"}' >/dev/null
curl -s -c "$JT" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"teacher@demo.test","password":"demo1234"}' >/dev/null
check "the analytics page renders for an admin" "$(has "$JA" /staff/analytics "Analytics $S")" yes
check "...and offers revenue" "$(has "$JA" /staff/analytics 'Revenue')" yes
check "the teacher's analytics page renders" "$(has "$JT" /staff/analytics "Analytics $S")" yes
check "the batch page lists who needs attention" "$(has "$JA" "/staff/analytics/batches/$BATCH" 'Needs attention')" yes
check "the student page shows their exam" "$(has "$JA" "/staff/analytics/students/$BSID" "Stats Exam $S")" yes
check "the revenue page renders for an admin" "$(has "$JA" /staff/analytics/revenue 'Month by month')" yes
check "a teacher gets a 404 for revenue" "$(code -b "$JT" "$WEB/staff/analytics/revenue")" 404
check "an unknown batch is a 404" "$(code -b "$JA" "$WEB/staff/analytics/batches/00000000-0000-4000-8000-000000000000")" 404
rm -f "$JA" "$JT"

check "audit chain is intact" "$(rq "$AT" GET /audit/verify | json 'd.ok')" true
echo; echo "$pass passed, $fail failed"; [ "$fail" -eq 0 ]
