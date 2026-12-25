#!/bin/sh
set -eu
umask 077
exec python3 -B "$(dirname "$0")/setup_ml.py" ce371a9a9a8c5847791ee2afcd09a68ce74db46bf9635ebba540a8f62bb479d2
