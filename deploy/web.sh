#!/usr/bin/env bash
# Publishes the board, with team sharing on, to clancys-service-board.web.app.
# Run in Google Cloud Shell. Stops without publishing if the rules tests fail.
set -euo pipefail
cd "$(dirname "$0")/.."
P=clancys-service-board
npm ci --silent
npm i --no-save --silent @firebase/rules-unit-testing
rm -rf site-web && cp -r docs site-web && rm -f site-web/_headers site-web/.nojekyll
# A Firebase web config is public by design. Access is controlled by firestore.rules.
cat > site-web/config.js <<'CFG'
window.CLANCY_FIREBASE = { apiKey: "AIzaSyAmlF3sZT8PD-_AkDYim0pa2XJGWIQeIXo", authDomain: "clancys-service-board.firebaseapp.com", projectId: "clancys-service-board", appId: "1:247705661620:web:35e2228518ec287bdca7e1" };
CFG
cat > firebase.web.json <<'CFG'
{ "firestore": { "rules": "firestore.rules" },
  "hosting": { "public": "site-web",
    "headers": [ { "source": "**", "headers": [ { "key": "Cache-Control", "value": "no-cache" } ] } ] },
  "emulators": { "firestore": { "port": 8080 } } }
CFG
firebase emulators:exec --config firebase.web.json --only firestore --project demo-clancys "node --test test/rules.test.mjs"
firebase deploy --config firebase.web.json --only firestore:rules,hosting --project "$P"
echo "PUBLISHED https://$P.web.app"
