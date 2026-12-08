#!/usr/bin/env bash
# Usage: bash scripts/smoke-learning.sh   (API and web running). Uses ~8 logins, so wait a minute after other scripts.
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
has() { local html; html=$(curl -s -b "$1" "$WEB$2"); if grep -q -- "$3" <<<"$html"; then echo yes; else echo no; fi; }
login() { curl -s -X POST "$API/auth/login" -H 'content-type: application/json' \
  -d "{\"tenant\":\"$1\",\"email\":\"$2\",\"password\":\"${3:-demo1234}\"}" | json 'd.accessToken'; }
rq() { # body-safe rq: token method path [body...]
  local t=$1 m=$2 p=$3; shift 3
  if [ $# -gt 0 ]; then curl -s -X "$m" "$API$p" -H "authorization: Bearer $t" -H 'content-type: application/json' --data-binary "$*"
  else curl -s -X "$m" "$API$p" -H "authorization: Bearer $t"; fi
}
sql() { docker compose -f infra/docker-compose.yml exec -T postgres psql -U shiksha -d shiksha -tAc "$1" | tr -d ' \r\n'; }
up() { curl -s -X POST "$API/files" -H "authorization: Bearer $1" -F "file=@$2"; }
hdr() { curl -s -D - -o /dev/null "$@" | tr -d '\r'; }
sc() { awk 'NR==1{print $2}' <<<"$H"; }
hv() { awk -v k="$(tr 'A-Z' 'a-z' <<<"$1")" -F': ' 'tolower($1)==k {print $2; exit}' <<<"$H"; }

TMP=$(mktemp -d)
printf 'study notes %s\n' "$S" > "$TMP/notes.txt"
head -c 1000 /dev/urandom > "$TMP/lecture.mp4"
printf '<script>alert(1)</script>' > "$TMP/evil.html"
: > "$TMP/empty.txt"
printf 'my answer file %s\n' "$S" > "$TMP/answer.txt"
JWT=$(grep -E '^JWT_ACCESS_SECRET=' .env | cut -d= -f2-)

AT=$(login demo-academy admin@demo.test); TT=$(login demo-academy teacher@demo.test)
OTHER=$(login other-academy admin@other.test)
TENANT=$(rq "$AT" GET /auth/me | json 'd.tenantId')
COURSE=$(rq "$AT" GET /courses | json 'd[0].id')
BATCH=$(rq "$AT" POST /batches "{\"courseId\":\"$COURSE\",\"name\":\"Learn Test $S\",\"capacity\":10}" | json 'd.id')
mkstu() { rq "$AT" POST /students "{\"name\":\"$1 $S\",\"email\":\"$2$S@demo.test\",\"rollNo\":\"$3-$S\"$4}"; }
A=$(mkstu LearnA learna LA ",\"batchId\":\"$BATCH\""); B=$(mkstu LearnB learnb LB ",\"batchId\":\"$BATCH\""); C=$(mkstu LearnC learnc LC "")
SA=$(login demo-academy "learna$S@demo.test" "$(echo "$A" | json 'd.temporaryPassword')")
SB=$(login demo-academy "learnb$S@demo.test" "$(echo "$B" | json 'd.temporaryPassword')")
SC=$(login demo-academy "learnc$S@demo.test" "$(echo "$C" | json 'd.temporaryPassword')")
ASID=$(echo "$A" | json 'd.student.id'); BSID=$(echo "$B" | json 'd.student.id')

echo "--- uploads ---"
check "an anonymous upload is refused" "$(code -X POST "$API/files" -F "file=@$TMP/notes.txt")" 401
check "an html file is refused" "$(up "$AT" "$TMP/evil.html" | json 'd.error.code')" bad_request
check "an empty file is refused" "$(up "$AT" "$TMP/empty.txt" | json 'd.error.code')" bad_request
ADMINFILE=$(up "$AT" "$TMP/notes.txt" | json 'd.id')
check "admin uploads a text file" "$([ "$ADMINFILE" != undefined ] && echo yes)" yes
UV=$(up "$TT" "$TMP/lecture.mp4")
check "the uploaded video reports its size" "$(echo "$UV" | json 'd.size')" 1000
check "...and a video type" "$(echo "$UV" | json 'd.mime')" video/mp4
VFILE=$(echo "$UV" | json 'd.id')
TNOTES=$(up "$TT" "$TMP/notes.txt" | json 'd.id')

echo "--- content access and scope ---"
check "an unassigned teacher can't see the batch's content" "$(rq "$TT" GET "/batches/$BATCH/content" | json 'd.error.code')" not_found
FID=$(rq "$AT" GET "/faculty?q=teacher@demo.test" | json 'd.items[0].id')
rq "$AT" POST "/batches/$BATCH/teachers" "{\"facultyId\":\"$FID\"}" >/dev/null
check "once assigned, the teacher sees it" "$(rq "$TT" GET "/batches/$BATCH/content" | json 'd.chapters.length')" 0
check "a student can't create a chapter" "$(rq "$SA" POST "/batches/$BATCH/chapters" '{"title":"Nope nope"}' | json 'd.error.code')" forbidden
check "a one-letter chapter title is refused" "$(rq "$TT" POST "/batches/$BATCH/chapters" '{"title":"x"}' | json 'd.error.code')" validation_error
CH=$(rq "$TT" POST "/batches/$BATCH/chapters" '{"title":"Chapter 1: Motion"}' | json 'd.id')
check "the teacher creates a chapter" "$([ "$CH" != undefined ] && echo yes)" yes

echo "--- lessons ---"
lesson() { rq "$TT" POST "/chapters/$CH/lessons" "$1"; }
check "a file uploaded by someone else can't be attached" "$(lesson "{\"title\":\"Stolen\",\"kind\":\"document\",\"fileId\":\"$ADMINFILE\"}" | json 'd.error.code')" not_found
check "a video lesson needs a video file" "$(lesson "{\"title\":\"Not video\",\"kind\":\"video\",\"fileId\":\"$TNOTES\"}" | json 'd.error.code')" bad_request
check "a javascript: link is refused" "$(lesson '{"title":"Evil link","kind":"link","url":"javascript:alert(1)"}' | json 'd.error.code')" validation_error
check "a document lesson needs a file" "$(lesson '{"title":"No file","kind":"document"}' | json 'd.error.code')" validation_error
DOC=$(lesson "{\"title\":\"Notes $S\",\"kind\":\"document\",\"fileId\":\"$TNOTES\"}" | json 'd.id')
VID=$(lesson "{\"title\":\"Lecture $S\",\"kind\":\"video\",\"fileId\":\"$VFILE\",\"durationSeconds\":100}" | json 'd.id')
LNK=$(lesson '{"title":"Reference","kind":"link","url":"https://example.com/physics"}' | json 'd.id')
check "document, video and link lessons are created" "$([ "$DOC" != undefined ] && [ "$VID" != undefined ] && [ "$LNK" != undefined ] && echo yes)" yes
check "an enrolled student sees the chapter and 3 lessons" "$(rq "$SA" GET "/batches/$BATCH/content" | json 'd.chapters[0].lessons.length')" 3
check "a student outside the batch can't see it" "$(rq "$SC" GET "/batches/$BATCH/content" | json 'd.error.code')" not_found
check "another institute can't see it" "$(rq "$OTHER" GET "/batches/$BATCH/content" | json 'd.error.code')" not_found
check "the student lists their own batch" "$(rq "$SA" GET /me/batches | json "d.some(b=>b.id==='$BATCH')")" true
check "a student outside the batch can't open a lesson" "$(rq "$SC" GET "/lessons/$VID" | json 'd.error.code')" not_found

echo "--- signed links and streaming ---"
LV=$(rq "$SA" GET "/lessons/$VID")
VURL=$(echo "$LV" | json 'd.file.url')
check "the lesson comes with a signed link" "$(echo "$LV" | json 'd.file.url.includes("sig=")')" true
check "the whole file downloads" "$(curl -s -o /dev/null -w '%{size_download}' "$VURL")" 1000
H=$(hdr -H "Range: bytes=0-99" "$VURL")
check "a range request is answered with 206" "$(sc)" 206
check "...with exactly 100 bytes" "$(hv content-length)" 100
check "...and the right Content-Range" "$(hv content-range)" "bytes 0-99/1000"
check "the server advertises byte ranges" "$(hv accept-ranges)" bytes
H=$(hdr -H "Range: bytes=-100" "$VURL")
check "a suffix range returns the last 100 bytes" "$(hv content-range)" "bytes 900-999/1000"
H=$(hdr -H "Range: bytes=5000-" "$VURL")
check "a range past the end is a 416" "$(sc)" 416
H=$(hdr "$VURL")
check "videos open inline" "$(hv content-disposition | cut -c1-6)" inline
check "files are served with nosniff" "$(hv x-content-type-options)" nosniff
DURL=$(rq "$SA" GET "/lessons/$DOC" | json 'd.file.url')
H=$(hdr "$DURL")
check "a text file downloads as an attachment" "$(hv content-disposition | cut -c1-10)" attachment
LAST=${VURL: -1}; REPL=$([ "$LAST" = "q" ] && echo z || echo q)
check "a tampered signature is refused" "$(code "${VURL%?}$REPL")" 403
VFID=$(echo "$LV" | json 'd.file.id')
forge() { node -e 'const c=require("crypto"); const [jwt,t,f,exp]=process.argv.slice(1); const secret=c.createHmac("sha256",jwt).update("file-urls").digest("hex"); process.stdout.write(c.createHmac("sha256",secret).update("file|"+t+"|"+f+"|"+exp).digest("base64url"))' "$JWT" "$TENANT" "$VFID" "$1"; }
OLD=$(( $(date +%s) - 60 )); NEW=$(( $(date +%s) + 300 ))
check "an expired link is refused" "$(code "$API/files/$TENANT/$VFID?exp=$OLD&sig=$(forge "$OLD")")" 403
check "an independently signed link works" "$(code "$API/files/$TENANT/$VFID?exp=$NEW&sig=$(forge "$NEW")")" 200
check "a link can't be used for another tenant's path" "$(code "$API/files/00000000-0000-4000-8000-000000000000/$VFID?exp=$NEW&sig=$(forge "$NEW")")" 403

echo "--- watch progress ---"
prog() { rq "$SA" PUT "/lessons/$VID/progress" "$1"; }
check "a teacher can't report watch progress" "$(rq "$TT" PUT "/lessons/$VID/progress" '{"positionSeconds":5,"durationSeconds":100}' | json 'd.error.code')" forbidden
P=$(prog '{"positionSeconds":30,"durationSeconds":100}')
check "30 of 100 seconds is 30%" "$(echo "$P" | json 'd.percent')" 30
check "...not yet complete" "$(echo "$P" | json 'd.completed')" false
check "skipping back doesn't lower the percentage" "$(prog '{"positionSeconds":10,"durationSeconds":100}' | json 'd.percent')" 30
check "reaching 95 seconds completes the lesson" "$(prog '{"positionSeconds":95,"durationSeconds":100}' | json 'd.completed')" true
check "the saved position comes back for resuming" "$(rq "$SA" GET "/lessons/$VID" | json 'd.progress.positionSeconds')" 95
check "marking a link done works" "$(rq "$SA" PUT "/lessons/$LNK/progress" '{"completed":true}' | json 'd.percent')" 100
check "a student outside the batch can't report progress" "$(rq "$SC" PUT "/lessons/$VID/progress" '{"positionSeconds":5,"durationSeconds":100}' | json 'd.error.code')" not_found
check "the content list shows the student's progress" "$(rq "$SA" GET "/batches/$BATCH/content" | json "d.chapters[0].lessons.find(l=>l.id==='$VID').progress.completed")" true
PR=$(rq "$TT" GET "/lessons/$VID/progress")
check "staff see that student A finished" "$(echo "$PR" | json "d.find(r=>r.studentId==='$ASID').completed")" true
check "...and that student B hasn't started" "$(echo "$PR" | json "d.find(r=>r.studentId==='$BSID').percent")" 0
check "a student can't read the progress table" "$(rq "$SA" GET "/lessons/$VID/progress" | json 'd.error.code')" forbidden
check "a student can't delete a lesson" "$(rq "$SA" DELETE "/lessons/$DOC" | json 'd.error.code')" forbidden
check "the teacher deletes a lesson" "$(rq "$TT" DELETE "/lessons/$DOC" | json 'd.ok')" true
CH2=$(rq "$TT" POST "/batches/$BATCH/chapters" '{"title":"Chapter 2: Forces"}' | json 'd.id')
check "the teacher deletes a chapter" "$(rq "$TT" DELETE "/chapters/$CH2" | json 'd.ok')" true

echo "--- assignments ---"
FUT=$(node -pe 'new Date(Date.now()+86400e3).toISOString()'); PAST=$(node -pe 'new Date(Date.now()-86400e3).toISOString()')
mkasg() { rq "$TT" POST /assignments "{\"batchId\":\"$BATCH\",\"title\":\"$1 $S\",\"dueAt\":\"$2\",\"maxMarks\":50,\"allowLate\":$3$4}"; }
A1=$(mkasg "Problem set" "$FUT" false ",\"attachmentFileId\":\"$TNOTES\"" | json 'd.id')
check "the teacher creates an assignment with an attachment" "$([ "$A1" != undefined ] && echo yes)" yes
check "a student can't create an assignment" "$(rq "$SA" POST /assignments "{\"batchId\":\"$BATCH\",\"title\":\"Nope nope\",\"dueAt\":\"$FUT\"}" | json 'd.error.code')" forbidden
check "an attachment owned by someone else is refused" "$(mkasg "Stolen" "$FUT" false ",\"attachmentFileId\":\"$ADMINFILE\"" | json 'd.error.code')" not_found
check "the student sees it as to do" "$(rq "$SA" GET /me/assignments | json "d.find(a=>a.id==='$A1').state")" open
check "the student can download the attachment" "$(code "$(rq "$SA" GET "/me/assignments/$A1" | json 'd.attachment.url')")" 200
check "a student outside the batch can't see it" "$(rq "$SC" GET "/me/assignments/$A1" | json 'd.error.code')" not_found
check "another institute can't see it" "$(rq "$OTHER" GET "/assignments/$A1" | json 'd.error.code')" not_found
check "an empty submission is refused" "$(rq "$SA" PUT "/me/assignments/$A1/submission" '{}' | json 'd.error.code')" bad_request
check "a text submission is accepted, on time" "$(rq "$SA" PUT "/me/assignments/$A1/submission" '{"textAnswer":"first try"}' | json 'd.late')" false
check "resubmitting replaces the answer" "$(rq "$SA" PUT "/me/assignments/$A1/submission" '{"textAnswer":"second try"}' | json 'd.ok')" true
check "...and the new answer is what's stored" "$(rq "$SA" GET "/me/assignments/$A1" | json 'd.submission.textAnswer')" "second try"
check "someone else's file can't be attached to a submission" "$(rq "$SA" PUT "/me/assignments/$A1/submission" "{\"fileId\":\"$TNOTES\"}" | json 'd.error.code')" not_found
# fresh student for the file and grading flow, run one step at a time
subrow() { sql "select coalesce(file_id::text,'-') || '|' || coalesce(text_answer,'-') || '|' || coalesce(score::text,'-') from submissions where assignment_id='$A1' and student_id='$ASID'"; }
SFILE=$(up "$SA" "$TMP/answer.txt" | json 'd.id')
check "the student's answer file uploaded" "$([ -n "$SFILE" ] && [ "$SFILE" != undefined ] && [ "$SFILE" != PARSE-ERROR ] && echo yes)" yes
rq "$SA" PUT "/me/assignments/$A1/submission" "{\"textAnswer\":\"with file\",\"fileId\":\"$SFILE\"}" >/dev/null
check "a file submission stores the file" "$(subrow | cut -d'|' -f1)" "$SFILE"
rq "$SA" PUT "/me/assignments/$A1/submission" '{"textAnswer":"edited","keepFile":true}' >/dev/null
check "keeping the file on a later edit works" "$(subrow | cut -d'|' -f1)" "$SFILE"
check "...and the new text is stored" "$(subrow | cut -d'|' -f2)" edited
D=$(rq "$TT" GET "/assignments/$A1")
check "staff see A submitted and B not" "$(echo "$D" | json "[d.roster.find(r=>r.studentId==='$ASID').submitted, d.roster.find(r=>r.studentId==='$BSID').submitted].join()")" true,false
check "staff can download the submitted file" "$(code "$(echo "$D" | json "d.roster.find(r=>r.studentId==='$ASID').file.url")")" 200
check "the staff list shows 1 submitted" "$(rq "$TT" GET /assignments | json "d.find(a=>a.id==='$A1').submitted")" 1
echo "--- grading ---"
check "a student can't grade" "$(rq "$SA" POST "/assignments/$A1/grade" "{\"studentId\":\"$ASID\",\"score\":10}" | json 'd.error.code')" forbidden
check "a score above the maximum is refused" "$(rq "$TT" POST "/assignments/$A1/grade" "{\"studentId\":\"$ASID\",\"score\":60}" | json 'd.error.code')" bad_request
check "a negative score is refused" "$(rq "$TT" POST "/assignments/$A1/grade" "{\"studentId\":\"$ASID\",\"score\":-1}" | json 'd.error.code')" bad_request
check "grading a student who didn't submit is refused" "$(rq "$TT" POST "/assignments/$A1/grade" "{\"studentId\":\"$BSID\",\"score\":10}" | json 'd.error.code')" not_found
GR=$(rq "$TT" POST "/assignments/$A1/grade" "{\"studentId\":\"$ASID\",\"score\":42.5,\"feedback\":\"Good work\"}")
echo "  debug: grade raw -> $GR | row now: $(subrow)"
check "the teacher grades 42.5 with feedback" "$(echo "$GR" | json 'd.score')" 42.5
check "the grade is stored" "$(subrow | cut -d'|' -f3)" 42.5
MY=$(rq "$SA" GET "/me/assignments/$A1")
check "the student sees the grade" "$(echo "$MY" | json 'd.submission.score')" 42.5
check "...and the feedback" "$(echo "$MY" | json 'd.submission.feedback')" "Good work"
check "...and the state is graded" "$(echo "$MY" | json 'd.state')" graded
check "a graded submission can't be changed" "$(rq "$SA" PUT "/me/assignments/$A1/submission" '{"textAnswer":"sneaky edit"}' | json 'd.error.code')" conflict
check "an assignment with submissions can't be deleted" "$(rq "$TT" DELETE "/assignments/$A1" | json 'd.error.code')" conflict

echo "--- deadlines ---"
A2=$(mkasg "Closed set" "$PAST" false "" | json 'd.id')
A3=$(mkasg "Late set" "$PAST" true "" | json 'd.id')
check "an overdue assignment shows as overdue" "$(rq "$SB" GET /me/assignments | json "d.find(a=>a.id==='$A2').state")" overdue
check "it can't be submitted once the deadline passes" "$(rq "$SB" PUT "/me/assignments/$A2/submission" '{"textAnswer":"too late"}' | json 'd.error.code')" conflict
check "an assignment that allows late work accepts it, flagged late" "$(rq "$SB" PUT "/me/assignments/$A3/submission" '{"textAnswer":"late but ok"}' | json 'd.late')" true
check "an assignment with no submissions can be deleted" "$(rq "$TT" DELETE "/assignments/$A2" | json 'd.ok')" true

echo "--- web ---"
JT=$(mktemp); JS=$(mktemp)
curl -s -c "$JT" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d '{"tenant":"demo-academy","email":"teacher@demo.test","password":"demo1234"}' >/dev/null
curl -s -c "$JS" -X POST "$WEB/api/auth/login" -H 'content-type: application/json' -d "{\"tenant\":\"demo-academy\",\"email\":\"learna$S@demo.test\",\"password\":\"$(echo "$A" | json 'd.temporaryPassword')\"}" >/dev/null
check "the staff content list renders" "$(has "$JT" /staff/content 'Course content')" yes
check "the staff batch content page shows the chapter" "$(has "$JT" "/staff/content/$BATCH" 'Chapter 1: Motion')" yes
check "...and the add-lesson form" "$(has "$JT" "/staff/content/$BATCH" 'Add a lesson')" yes
check "an unknown batch is a 404" "$(code -b "$JT" "$WEB/staff/content/00000000-0000-4000-8000-000000000000")" 404
check "the staff assignment list renders" "$(has "$JT" /staff/assignments "Problem set $S")" yes
check "the grading page shows the submission" "$(has "$JT" "/staff/assignments/$A1" 'Update grade')" yes
check "the lesson page shows student progress to staff" "$(has "$JT" "/learn/$VID" 'Student progress')" yes
check "the student's learn page renders" "$(has "$JS" "/student/content/$BATCH" "Lecture $S")" yes
check "the lesson page shows a video player" "$(has "$JS" "/learn/$VID" '<video')" yes
check "the student's assignment list renders" "$(has "$JS" /student/assignments "Problem set $S")" yes
check "the student's assignment page shows the grade" "$(has "$JS" "/student/assignments/$A1" 'Your grade')" yes
check "students are kept out of staff content pages" "$(where -b "$JS" "$WEB/staff/content")" /student
check "an anonymous upload through the web is a JSON 401" "$(curl -s -X POST "$WEB/api/upload" -F "file=@$TMP/notes.txt" | json 'd.error.code')" unauthorized
check "a signed-in student can upload through the web" "$(curl -s -b "$JS" -X POST "$WEB/api/upload" -F "file=@$TMP/answer.txt" | json 'd.name')" answer.txt
check "...but not an html file" "$(curl -s -b "$JS" -X POST "$WEB/api/upload" -F "file=@$TMP/evil.html" | json 'd.error.code')" bad_request
check "the session ping answers for a signed-in user" "$(curl -s -b "$JS" "$WEB/api/ping" | json 'd.ok')" true
check "the progress route is a JSON 401 when signed out" "$(curl -s -X POST "$WEB/api/lesson-progress/$VID" -H 'content-type: application/json' -d '{}' | json 'd.error.code')" unauthorized
check "a student's progress goes through the web route" "$(curl -s -b "$JS" -X POST "$WEB/api/lesson-progress/$VID" -H 'content-type: application/json' -d '{"positionSeconds":96,"durationSeconds":100}' | json 'd.completed')" true
rm -f "$JT" "$JS"; rm -rf "$TMP"

check "audit chain is intact" "$(rq "$AT" GET /audit/verify | json 'd.ok')" true
echo; echo "$pass passed, $fail failed"; [ "$fail" -eq 0 ]
