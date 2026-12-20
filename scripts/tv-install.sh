#!/bin/sh
# Runs ON THE TV (rooted, via ssh -tt) to install an IPK that was already uploaded.
# Usage: sh tv-install.sh <app-id> <path-to-ipk>
# luna-send prints nothing without a terminal, which is why deploy.js uses ssh -tt.
ID="$1"
IPK="$2"
LOG=/tmp/spincast-install.$$.log

luna-send -i luna://com.webos.appInstallService/dev/install \
  "{\"id\":\"$ID\",\"ipkUrl\":\"$IPK\",\"subscribe\":true}" > "$LOG" 2>&1 &
PID=$!

rc=2
i=0
while [ $i -lt 90 ]; do
  if grep -q '"state":"installed"' "$LOG"; then rc=0; break; fi
  if grep -qE '"state":"install failed"|"returnValue":false' "$LOG"; then rc=1; break; fi
  sleep 1
  i=$((i + 1))
done
kill $PID 2>/dev/null

grep -oE '"state":"[^"]*"' "$LOG" | uniq | sed 's/"state":"\(.*\)"/  \1/'
if [ $rc -eq 2 ]; then echo "  timed out waiting for the install to finish"; fi
if [ $rc -ne 0 ]; then tail -c 800 "$LOG"; echo; fi

# Each install resets the app's luna permissions to "public". Add tv.management,
# which webOS 10 requires before it lets the app hold off the TV screensaver
# (tvpower /power2). Then have luna reread the permission files.
if [ $rc -eq 0 ]; then
  PERMS="/var/luna-service2-dev/client-permissions.d/$ID.app.json"
  if [ -f "$PERMS" ] && ! grep -q tv.management "$PERMS"; then
    echo "{\"$ID-*\":[\"public\",\"tv.management\"]}" > "$PERMS"
    ls-control scan-services > /dev/null 2>&1
    echo "  granted tv.management (screensaver control)"
  fi
fi

rm -f "$LOG" "$IPK"
exit $rc
