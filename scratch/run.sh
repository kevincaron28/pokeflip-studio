set -u
git worktree add -q ../before origin/main; git worktree add -q ../after origin/claude/french-details
python scratch/shots.py ../before before; python scratch/shots.py ../after after
python tests/accessibility-browser.py || true
