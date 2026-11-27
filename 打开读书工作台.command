#!/bin/zsh
cd "$(dirname "$0")" || exit 1
if ! /usr/bin/curl --silent --fail http://127.0.0.1:8792/api/state > /dev/null; then
  /usr/bin/python3 install_service.py || exit 1
  for attempt in {1..15}; do
    if /usr/bin/curl --silent --fail http://127.0.0.1:8792/api/state > /dev/null; then
      break
    fi
    /bin/sleep 0.2
  done
fi
/usr/bin/open 'http://127.0.0.1:8792'
