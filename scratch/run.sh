python tests/accessibility-browser.py || true
git fetch -q origin; git worktree add -q ../before origin/main; git worktree add -q ../after origin/claude/french-details; (cd ../after && git -c user.name=x -c user.email=x@x merge -q origin/claude/accessibility-check -m m)
python scratch/shots.py ../before before; python scratch/shots.py ../after after
cd ../after && npm run check | grep -E "^# (pass|fail)" && for t in accessibility set-completion trade sealed-trend collection routes; do python tests/$t-browser.py; done
