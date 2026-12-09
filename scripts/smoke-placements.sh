#!/usr/bin/env bash
# Usage: bash scripts/smoke-placements.sh   (API and web running). About 8 logins, so wait a minute after other scripts.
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
login() { curl -s -X POST "$API/auth/login" -H 'content-type: application/json' \
  -d "{\"tenant\":\"$1\",\"email\":\"$2\",\"password\":\"${3:-demo1234}\"}" | json 'd.accessToken'; }
rq() { # token method path [body...]
  local t=$1 m=$2 p=$3; shift 3
  if [ $# -gt 0 ]; then curl -s -X "$m" "$API$p" -H "authorization: Bearer $t" -H 'content-type: application/json' --data-binary "$*"
  else curl -s -X "$m" "$API$p" -H "authorization: Bearer $t"; fi
}

AT=$(login demo-academy admin@demo.test); TT=$(login demo-academy teacher@demo.test)
OTHER=$(login other-academy admin@other.test)
COURSE=$(rq "$AT" GET /courses | json 'd[0].id')
B1=$(rq "$AT" POST /batches "{\"courseId\":\"$COURSE\",\"name\":\"Place $S\",\"capacity\":10}" | json 'd.id')
B2=$(rq "$AT" POST /batches "{\"courseId\":\"$COURSE\",\"name\":\"PlaceOther $S\",\"capacity\":10}" | json 'd.id')
mkstu() { rq "$AT" POST /students "{\"name\":\"$1 $S\",\"email\":\"$2$S@demo.test\",\"rollNo\":\"$3-$S\",\"batchId\":\"$4\"}"; }
A=$(mkstu PlA pla PA "$B1"); B=$(mkstu PlB plb PB "$B1"); C=$(mkstu PlC plc PC "$B1"); D=$(mkstu PlD pld PD "$B2")
tok() { login demo-academy "$1$S@demo.test" "$(echo "$2" | json 'd.temporaryPassword')"; }
SA=$(tok pla "$A"); SB=$(tok plb "$B"); SC=$(tok plc "$C"); SD=$(tok pld "$D")
ASID=$(echo "$A" | json 'd.student.id'); BSID=$(echo "$B" | json 'd.student.id'); CSID=$(echo "$C" | json 'd.student.id')
check "test data created" "$([ "$B1" != undefined ] && [ -n "$SA" ] && [ -n "$SD" ] && echo yes)" yes

echo "--- giving students numbers: an exam and attendance ---"
Q=$(rq "$AT" POST /questions "{\"subject\":\"Place\",\"body\":\"Place Q $S\",\"options\":[{\"id\":\"a\",\"text\":\"A\"},{\"id\":\"b\",\"text\":\"B\"}],\"correct\":[\"a\"]}" | json 'd.id')
EX=$(rq "$AT" POST /exams "{\"title\":\"Place Exam $S\",\"batchId\":\"$B1\",\"durationMinutes\":20,\"questionIds\":[\"$Q\"]}" | json 'd.id')
rq "$AT" POST "/exams/$EX/publish" >/dev/null
take() { # token answer -> score
  local sess now
  sess=$(rq "$1" POST "/exams/$EX/start" | json 'd.session.id'); now=$(node -pe 'Date.now()')
  rq "$1" POST "/exam-sessions/$sess/answers" "{\"answers\":[{\"questionId\":\"$Q\",\"response\":\"$2\",\"markedForReview\":false,\"clientSeq\":1,\"clientTs\":$now}]}" >/dev/null
  rq "$1" POST "/exam-sessions/$sess/submit" | json 'd.total'
}
check "student A scores 4 (100%)" "$(take "$SA" a)" 4
check "student B scores -1 (-25%)" "$(take "$SB" b)" -1
TODAY=$(date +%F)
check "attendance is marked: A present, B absent" "$(rq "$AT" PUT /attendance "{\"batchId\":\"$B1\",\"date\":\"$TODAY\",\"records\":[{\"studentId\":\"$ASID\",\"status\":\"present\"},{\"studentId\":\"$BSID\",\"status\":\"absent\"}]}" | json 'd.saved')" 2

echo "--- posting drives ---"
FUT=$(node -pe 'new Date(Date.now()+7*86400e3).toISOString()'); PAST=$(node -pe 'new Date(Date.now()-86400e3).toISOString()')
mkdrive() { rq "$AT" POST /drives "{\"companyName\":\"$1 $S\",\"title\":\"Engineer\",\"deadlineAt\":\"$2\"$3}"; }
check "a student can't post a drive" "$(rq "$SA" POST /drives "{\"companyName\":\"Nope\",\"title\":\"x\",\"deadlineAt\":\"$FUT\"}" | json 'd.error.code')" forbidden
check "a teacher can't post a drive" "$(rq "$TT" POST /drives "{\"companyName\":\"Nope\",\"title\":\"x\",\"deadlineAt\":\"$FUT\"}" | json 'd.error.code')" forbidden
check "a minimum above 100 is refused" "$(mkdrive Bad "$FUT" ",\"minPercentage\":150" | json 'd.error.code')" validation_error
check "an unknown batch is refused" "$(mkdrive Bad "$FUT" ",\"batchIds\":[\"00000000-0000-4000-8000-000000000000\"]" | json 'd.error.code')" not_found
D1=$(mkdrive "ExamRule" "$FUT" ",\"minPercentage\":60,\"batchIds\":[\"$B1\"]" | json 'd.id')
D2=$(mkdrive "AttRule" "$FUT" ",\"minAttendance\":75,\"batchIds\":[\"$B1\"]" | json 'd.id')
D3=$(mkdrive "OtherBatch" "$FUT" ",\"batchIds\":[\"$B2\"]" | json 'd.id')
D4=$(mkdrive "PastDeadline" "$PAST" "" | json 'd.id')
D5=$(mkdrive "ToClose" "$FUT" ",\"batchIds\":[\"$B1\"]" | json 'd.id')
check "five drives were posted" "$([ "$D1" != undefined ] && [ "$D2" != undefined ] && [ "$D3" != undefined ] && [ "$D4" != undefined ] && [ "$D5" != undefined ] && echo yes)" yes

echo "--- what students see ---"
mine() { rq "$1" GET /me/drives | json "JSON.stringify((d.find(x=>x.id==='$2')||{}))"; }
LA1=$(mine "$SA" "$D1"); LB1=$(mine "$SB" "$D1"); LC1=$(mine "$SC" "$D1")
check "A is eligible for the exam-rule drive" "$(echo "$LA1" | json 'd.eligible')" true
check "B isn't, and is told why" "$(echo "$LB1" | json 'd.reasons.join(" ").includes("below the minimum")')" true
check "C isn't: no exam results yet" "$(echo "$LC1" | json 'd.reasons.join(" ").includes("no exam results")')" true
echo "  debug: A view of D2 -> $(mine "$SA" "$D2")"
echo "  debug: A report-card attendance -> $(rq "$AT" GET "/students/$ASID/report-card" | json 'JSON.stringify(d.attendance)')"
check "A is eligible for the attendance drive" "$(mine "$SA" "$D2" | json 'd.eligible')" true
check "B fails the attendance rule" "$(mine "$SB" "$D2" | json 'd.reasons.join(" ").includes("Attendance")')" true
check "C has no attendance, and is told so" "$(mine "$SC" "$D2" | json 'd.reasons.join(" ").includes("none has been recorded")')" true
check "a drive for another batch is hidden from A" "$(rq "$SA" GET /me/drives | json "d.some(x=>x.id==='$D3')")" false
check "...but visible to a student in that batch" "$(rq "$SD" GET /me/drives | json "d.some(x=>x.id==='$D3')")" true
check "the past-deadline drive shows as closed" "$(mine "$SA" "$D4" | json 'd.open')" false

echo "--- applying (strict) ---"
check "A applies to the exam-rule drive" "$(rq "$SA" POST "/me/drives/$D1/apply" | json 'd.ok')" true
check "applying twice is refused" "$(rq "$SA" POST "/me/drives/$D1/apply" | json 'd.error.message.includes("already applied")')" true
check "B is refused with not_eligible" "$(rq "$SB" POST "/me/drives/$D1/apply" | json 'd.error.code')" not_eligible
check "...and the message gives the numbers" "$(rq "$SB" POST "/me/drives/$D1/apply" | json 'd.error.message.includes("-25%")')" true
check "C is refused with not_eligible" "$(rq "$SC" POST "/me/drives/$D1/apply" | json 'd.error.code')" not_eligible
check "A applies to the attendance drive too" "$(rq "$SA" POST "/me/drives/$D2/apply" | json 'd.ok')" true
check "a past-deadline drive refuses applications" "$(rq "$SA" POST "/me/drives/$D4/apply" | json 'd.error.message.includes("closed")')" true
check "a student in another batch can't apply (404)" "$(rq "$SD" POST "/me/drives/$D1/apply" | json 'd.error.code')" not_found
check "a teacher can't use the student endpoint" "$(rq "$TT" POST "/me/drives/$D1/apply" | json 'd.error.code')" forbidden
check "A now sees their application" "$(mine "$SA" "$D1" | json 'd.application.status')" applied

echo "--- the staff view and override ---"
DET=$(rq "$AT" GET "/drives/$D1")
check "the drive lists A as an applicant" "$(echo "$DET" | json "d.applicants.some(a=>a.studentId==='$ASID')")" true
check "...with their numbers at the time" "$(echo "$DET" | json "d.applicants.find(a=>a.studentId==='$ASID').percentage")" 100
check "the drive lists its batch" "$(echo "$DET" | json 'd.batches.length')" 1
check "adding an ineligible student by hand is refused" "$(rq "$AT" POST "/drives/$D1/applications" "{\"studentId\":\"$BSID\"}" | json 'd.error.code')" not_eligible
ADD=$(rq "$AT" POST "/drives/$D1/applications" "{\"studentId\":\"$BSID\",\"override\":true}")
check "with override they are added" "$(echo "$ADD" | json 'd.overridden')" true
check "the applicant is marked as overridden" "$(rq "$AT" GET "/drives/$D1" | json "d.applicants.find(a=>a.studentId==='$BSID').overridden")" true
check "the student sees their application" "$(mine "$SB" "$D1" | json 'd.application.status')" applied
check "adding the same student again is refused" "$(rq "$AT" POST "/drives/$D1/applications" "{\"studentId\":\"$BSID\",\"override\":true}" | json 'd.error.code')" conflict
check "an eligible student is added without being marked overridden" "$(rq "$AT" POST "/drives/$D5/applications" "{\"studentId\":\"$ASID\"}" | json 'd.overridden')" false

echo "--- moving applicants along ---"
AID1=$(rq "$AT" GET "/drives/$D1" | json "d.applicants.find(a=>a.studentId==='$ASID').id")
mv() { rq "$AT" PATCH "/applications/$AID1" "{\"status\":\"$1\"}"; }
check "a student can't change statuses" "$(rq "$SA" PATCH "/applications/$AID1" '{"status":"offered"}' | json 'd.error.code')" forbidden
check "applied can't jump to offered" "$(mv offered | json 'd.error.code')" conflict
check "applied moves to shortlisted" "$(mv shortlisted | json 'd.status')" shortlisted
check "shortlisted moves to offered" "$(mv offered | json 'd.status')" offered
check "offered moves to placed" "$(mv placed | json 'd.status')" placed
check "placed is final" "$(mv rejected | json 'd.error.code')" conflict
check "the student sees they were placed" "$(mine "$SA" "$D1" | json 'd.application.status')" placed

echo "--- withdrawing ---"
check "a placed student can't withdraw" "$(rq "$SA" DELETE "/me/drives/$D1/apply" | json 'd.error.code')" conflict
check "an applied student can withdraw" "$(rq "$SB" DELETE "/me/drives/$D1/apply" | json 'd.ok')" true
check "withdrawing again finds nothing" "$(rq "$SB" DELETE "/me/drives/$D1/apply" | json 'd.error.code')" not_found

echo "--- closing and deleting ---"
check "the admin closes a drive" "$(rq "$AT" POST "/drives/$D5/close" | json 'd.ok')" true
check "closing twice is refused" "$(rq "$AT" POST "/drives/$D5/close" | json 'd.error.code')" conflict
check "the drive list shows it as closed" "$(rq "$AT" GET /drives | json "d.find(x=>x.id==='$D5').open")" false
check "reopening works" "$(rq "$AT" POST "/drives/$D5/reopen" | json 'd.ok')" true
check "a drive with applicants can't be deleted" "$(rq "$AT" DELETE "/drives/$D1" | json 'd.error.code')" conflict
check "a drive with none can be deleted" "$(rq "$AT" DELETE "/drives/$D3" | json 'd.ok')" true
check "the drive list shows the applicant and placed counts" "$(rq "$AT" GET /drives | json "(x=>x.applicants+'/'+x.placed)(d.find(x=>x.id==='$D1'))")" 1/1
check "another institute can't see our drive" "$(rq "$OTHER" GET "/drives/$D1" | json 'd.error.code')" not_found
check "...nor list it" "$(rq "$OTHER" GET /drives | json "d.some(x=>x.id==='$D1')")" false

echo "--- web ---"
JA=$(mktemp); JT=$(mktemp); JS=$(mktemp)
curl -s -c "$JA" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"admin@demo.test","password":"demo1234"}' >/dev/null
curl -s -c "$JT" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"teacher@demo.test","password":"demo1234"}' >/dev/null
curl -s -c "$JS" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d "{\"tenant\":\"demo-academy\",\"email\":\"plc$S@demo.test\",\"password\":\"$(echo "$C" | json 'd.temporaryPassword')\"}" >/dev/null
check "the admin placements page renders" "$(has "$JA" /admin/placements 'Post a drive')" yes
check "...and lists a drive" "$(has "$JA" /admin/placements "ExamRule $S")" yes
check "the drive page shows its applicant" "$(has "$JA" "/admin/placements/$D1" "PlA $S")" yes
check "...and offers the add-by-hand form" "$(has "$JA" "/admin/placements/$D1" 'Add even if not eligible')" yes
check "an unknown drive is a 404" "$(curl -s -o /dev/null -w '%{http_code}' -b "$JA" "$WEB/admin/placements/00000000-0000-4000-8000-000000000000")" 404
check "the student page shows a drive" "$(has "$JS" /student/placements "ExamRule $S")" yes
check "...and the reason student C can't apply" "$(has "$JS" /student/placements 'no exam results')" yes
check "teachers are kept out of placements" "$(where -b "$JT" "$WEB/admin/placements")" /teacher
check "students are kept out of placements admin" "$(where -b "$JS" "$WEB/admin/placements")" /student
rm -f "$JA" "$JT" "$JS"

check "audit chain is intact" "$(rq "$AT" GET /audit/verify | json 'd.ok')" true
echo; echo "$pass passed, $fail failed"; [ "$fail" -eq 0 ]
