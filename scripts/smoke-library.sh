#!/usr/bin/env bash
# Usage: bash scripts/smoke-library.sh   (API and web running, plus pnpm infra:up). About 7 logins.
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

AT=$(login demo-academy admin@demo.test); TT=$(login demo-academy teacher@demo.test)
OTHER=$(login other-academy admin@other.test)
mkstu() { rq "$AT" POST /students "{\"name\":\"$1 $S\",\"email\":\"$2$S@demo.test\",\"rollNo\":\"$3-$S\"}"; }
A=$(mkstu LibA liba LA); B=$(mkstu LibB libb LB); C=$(mkstu LibC libc LC)
ASID=$(echo "$A" | json 'd.student.id'); BSID=$(echo "$B" | json 'd.student.id'); CSID=$(echo "$C" | json 'd.student.id')
SA=$(login demo-academy "liba$S@demo.test" "$(echo "$A" | json 'd.temporaryPassword')")
mkbook() { rq "$AT" POST /books "{\"title\":\"$1 $S\",\"author\":\"Test Author\",\"category\":\"LibTest\",\"copies\":$2$3}"; }

echo "--- catalogue ---"
BK=$(mkbook "Physics Vol" 2 ",\"isbn\":\"ISBN-$S\"" | json 'd.id')
check "admin adds a book with 2 copies" "$([ "$BK" != undefined ] && [ "$BK" != PARSE-ERROR ] && echo yes)" yes
check "a duplicate ISBN is refused" "$(mkbook "Another" 1 ",\"isbn\":\"ISBN-$S\"" | json 'd.error.code')" conflict
check "zero copies is refused" "$(mkbook "Zero" 0 "" | json 'd.error.code')" validation_error
check "a student can't add books" "$(rq "$SA" POST /books "{\"title\":\"Nope\",\"author\":\"x\",\"copies\":1}" | json 'd.error.code')" forbidden
check "a student can search the catalogue" "$(rq "$SA" GET "/books?q=Physics+Vol+$S" | json 'd.items[0].available')" 2
check "a teacher can search it too" "$(rq "$TT" GET "/books?q=Physics+Vol+$S" | json 'd.total')" 1
check "search matches the category" "$(rq "$TT" GET "/books?q=LibTest" | json 'd.total>=1')" true
check "another institute can't see the book" "$(rq "$OTHER" GET "/books?q=Physics+Vol+$S" | json 'd.total')" 0

echo "--- issuing ---"
issue() { rq "$AT" POST "/books/$1/issue" "{\"studentId\":\"$2\"}"; }
L1=$(issue "$BK" "$ASID")
check "a book is issued to student A" "$(echo "$L1" | json 'Boolean(d.id)')" true
DAYS=$(echo "$L1" | json '(Date.parse(d.dueOn+"T00:00:00Z")-Date.now())/864e5')
check "the due date is about 14 days away" "$(node -pe "$DAYS > 12.5 && $DAYS < 15.5")" true
check "the same student can't take a second copy" "$(issue "$BK" "$ASID" | json 'd.error.code')" conflict
L2=$(issue "$BK" "$BSID")
check "the second copy goes to student B" "$(echo "$L2" | json 'Boolean(d.id)')" true
check "availability drops to zero" "$(rq "$SA" GET "/books?q=Physics+Vol+$S" | json 'd.items[0].available')" 0
check "a third student can't borrow it" "$(issue "$BK" "$CSID" | json 'd.error.message.includes("available")')" true
check "copies can't drop below what is out" "$(rq "$AT" PATCH "/books/$BK" '{"copies":1}' | json 'd.error.code')" conflict
check "a student can't issue books" "$(rq "$SA" POST "/books/$BK/issue" "{\"studentId\":\"$CSID\"}" | json 'd.error.code')" forbidden
check "an unknown student is refused" "$(issue "$BK" 00000000-0000-4000-8000-000000000000 | json 'd.error.code')" not_found

echo "--- loan limit and overdue block ---"
B2=$(mkbook "Chemistry" 1 "" | json 'd.id'); B3=$(mkbook "Biology" 1 "" | json 'd.id'); B4=$(mkbook "Maths" 1 "" | json 'd.id')
LOAN2=$(issue "$B2" "$ASID" | json 'd.id')
check "student A takes a second book" "$([ "$LOAN2" != undefined ] && echo yes)" yes
check "...and a third" "$(issue "$B3" "$ASID" | json 'Boolean(d.id)')" true
check "a fourth is refused: 3 books is the limit" "$(issue "$B4" "$ASID" | json 'd.error.message.includes("3 books")')" true
sql "update book_loans set due_on = current_date - 5 where id = '$LOAN2'" >/dev/null
check "an overdue book blocks new loans" "$(issue "$B4" "$ASID" | json 'd.error.message.includes("overdue")')" true

echo "--- the student's view ---"
ML=$(rq "$SA" GET /me/loans)
check "student A sees 3 books on loan" "$(echo "$ML" | json 'd.filter(l=>!l.returnedAt).length')" 3
check "the overdue one is flagged" "$(echo "$ML" | json "d.find(l=>l.id==='$LOAN2').overdue")" true
check "...with a fine building up" "$(echo "$ML" | json "d.find(l=>l.id==='$LOAN2').finePaise>=1000")" true
check "a student can't use the loans list" "$(rq "$SA" GET /loans | json 'd.error.code')" forbidden

echo "--- returning and fines ---"
R=$(rq "$AT" POST "/loans/$LOAN2/return")
check "returning the overdue book works" "$(echo "$R" | json 'd.ok')" true
check "it was at least 5 days late" "$(echo "$R" | json 'd.overdueDays>=5')" true
check "the fine is ₹2 a day (200 paise)" "$(echo "$R" | json 'd.finePaise===d.overdueDays*200')" true
check "returning twice is refused" "$(rq "$AT" POST "/loans/$LOAN2/return" | json 'd.error.code')" conflict
check "the loan shows under unpaid fines" "$(rq "$AT" GET "/loans?status=fines&q=LA-$S" | json "d.items.some(l=>l.id==='$LOAN2')")" true
check "the fine is collected" "$(rq "$AT" POST "/loans/$LOAN2/collect-fine" | json 'd.ok')" true
check "collecting twice is refused" "$(rq "$AT" POST "/loans/$LOAN2/collect-fine" | json 'd.error.code')" conflict
check "it leaves the unpaid-fines list" "$(rq "$AT" GET "/loans?status=fines&q=LA-$S" | json "d.items.some(l=>l.id==='$LOAN2')")" false
check "student A can borrow again once nothing is overdue" "$(issue "$B4" "$ASID" | json 'Boolean(d.id)')" true
RB=$(rq "$AT" POST "/loans/$(echo "$L1" | json 'd.id')/return")
check "a book returned on time has no fine" "$(echo "$RB" | json 'd.finePaise')" 0
check "so there's nothing to collect" "$(rq "$AT" POST "/loans/$(echo "$L1" | json 'd.id')/collect-fine" | json 'd.error.code')" conflict
check "the freed copy is available again" "$(rq "$SA" GET "/books?q=Physics+Vol+$S" | json 'd.items[0].available')" 1
check "the open-loans filter lists the 2 books still out" "$(rq "$AT" GET "/loans?status=open&q=LA-$S" | json 'd.total')" 2
check "the returned filter lists the two returns" "$(rq "$AT" GET "/loans?status=returned&q=LA-$S" | json 'd.total')" 2

echo "--- deleting ---"
check "a book with loan history can't be deleted" "$(rq "$AT" DELETE "/books/$BK" | json 'd.error.code')" conflict
B5=$(mkbook "Never issued" 1 "" | json 'd.id')
check "a book with no loans can be deleted" "$(rq "$AT" DELETE "/books/$B5" | json 'd.ok')" true
check "another institute can't touch our loans" "$(rq "$OTHER" GET /loans | json "d.items.some(l=>l.id==='$LOAN2')")" false

echo "--- web ---"
JA=$(mktemp); JT=$(mktemp); JS=$(mktemp)
curl -s -c "$JA" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"admin@demo.test","password":"demo1234"}' >/dev/null
curl -s -c "$JT" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"teacher@demo.test","password":"demo1234"}' >/dev/null
curl -s -c "$JS" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d "{\"tenant\":\"demo-academy\",\"email\":\"liba$S@demo.test\",\"password\":\"$(echo "$A" | json 'd.temporaryPassword')\"}" >/dev/null
check "the admin library page renders" "$(has "$JA" "/admin/library?q=Physics+Vol+$S" 'Add a book')" yes
check "...and lists the book" "$(has "$JA" "/admin/library?q=Physics+Vol+$S" "Physics Vol $S")" yes
check "the loans page renders" "$(has "$JA" "/admin/library/loans?q=LA-$S" "Chemistry $S")" yes
check "the unpaid-fines filter renders" "$(has "$JA" '/admin/library/loans?status=fines' 'Loans')" yes
check "the student's library page lists books" "$(has "$JS" "/library?q=Physics+Vol+$S" "Physics Vol $S")" yes
check "...and shows their own loans" "$(has "$JS" /library 'My books')" yes
check "a teacher can browse the library" "$(has "$JT" /library 'Library')" yes
check "teachers are kept out of library management" "$(where -b "$JT" "$WEB/admin/library")" /teacher
check "students are kept out of library management" "$(where -b "$JS" "$WEB/admin/library")" /student
rm -f "$JA" "$JT" "$JS"

check "audit chain is intact" "$(rq "$AT" GET /audit/verify | json 'd.ok')" true
echo; echo "$pass passed, $fail failed"; [ "$fail" -eq 0 ]
