#!/bin/bash
# bash sweep.sh name '{json params}' ...  -> res_<name>.json
cd "$(dirname "$0")"
while [ $# -gt 1 ]; do
  n=$1; p=$2; shift 2
  echo -n "$n: "; node run.mjs clicks.json res_$n.json "$p"
done
