# [Backstage](https://backstage.io)

This is your newly scaffolded Backstage App, Good Luck!

To start the app, run:

```sh
yarn install
yarn start
```


export POSTGRES_HOST=backstage-postgres
export POSTGRES_PORT=5432
export POSTGRES_USER=postgres
export POSTGRES_PASSWORD=postgres123
export POSTGRES_DB=backstage

docker run --rm backstage:latest cat app-config.production.yaml | grep -A 10 database

docker run --rm backstage:latest echo $POSTGRES_HOST
docker run --rm backstage:latest echo $KEYCLOAK_CLIENT_SECRET


NA5sOWHmCqnrfMEwDN5o7ZzdjRRxFOdN

curl -s -X POST \
  https://localhost/keycloak/realms/backstage/protocol/openid-connect/token \
  --insecure \
  -d "client_id=backstage-client" \
  -d "client_secret=NA5sOWHmCqnrfMEwDN5o7ZzdjRRxFOdN" \
  -d "username=backstage-admin" \
  -d "password=admin123" \
  -d "grant_type=password" | python3 -m json.tool


  curl -s -X POST \
  http://localhost:8080/keycloak/realms/backstage/protocol/openid-connect/token \
  -d "client_id=backstage-client" \
  -d "client_secret=NA5sOWHmCqnrfMEwDN5o7ZzdjRRxFOdN" \
  -d "grant_type=client_credentials" | python3 -m json.tool




curl -s -H "Authorization: Bearer ${token}" \
  http://localhost:8080/keycloak/admin/realms/backstage/groups?briefRepresentation=false \
  --insecure | python3 -m json.tool   ==> Works

# Fetch subgroups specifically for platform-common-team
curl -s -H "Authorization: Bearer ${token}" \
  "http://localhost:8080/keycloak/admin/realms/backstage/groups/b13a8d2b-1897-4b3b-a672-6320407fcecb/children" \
  | python3 -m json.tool



curl -s -H "Authorization: Bearer ${token}" \
  "http://localhost:8080/keycloak/admin/realms/backstage/groups?briefRepresentation=false&exact=false" \
  | python3 -m json.tool
=============================
yarn --cwd packages/backend add @backstage-community/plugin-catalog-backend-module-keycloak

Then register in packages/backend/src/index.ts:

backend.add(import('@backstage-community/plugin-catalog-backend-module-keycloak'));


docker run -d \
  --name backstage \
  --network backstage-network \
  -p 7007:7007 \
  -e POSTGRES_HOST=backstage-postgres \
  -e POSTGRES_PORT=5432 \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres123 \
  -e POSTGRES_DB=backstage \
  -e KEYCLOAK_CLIENT_SECRET=NA5sOWHmCqnrfMEwDN5o7ZzdjRRxFOdN \
  backstage:latest

docker logs -f backstage


TOKEN=$(curl -s -X POST \
  http://localhost:8080/keycloak/realms/backstage/protocol/openid-connect/token \
  -d "client_id=backstage-client" \
  -d "client_secret=NA5sOWHmCqnrfMEwDN5o7ZzdjRRxFOdN" \
  -d "grant_type=client_credentials" | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

# Check group attributes
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8080/keycloak/admin/realms/backstage/groups?briefRepresentation=false" \
  | python3 -m json.tool | grep -A 3 '"attributes"'


```
docker rm -f keycloak

docker run -d \
  --name keycloak \
  --network backstage-network \
  -e KC_DB=postgres \
  -e KC_DB_URL=jdbc:postgresql://backstage-postgres:5432/keycloak \
  -e KC_DB_USERNAME=postgres \
  -e KC_DB_PASSWORD=postgres123 \
  -e KC_BOOTSTRAP_ADMIN_USERNAME=admin \
  -e KC_BOOTSTRAP_ADMIN_PASSWORD=admin123 \
  -e KC_HOSTNAME=localhost \
  -e KC_HOSTNAME_PATH=/keycloak \
  -e KC_HTTP_ENABLED=true \
  -e KC_HTTP_RELATIVE_PATH=/keycloak \
  -e KC_PROXY_HEADERS=xforwarded \
  -p 8080:8080 \
  quay.io/keycloak/keycloak:latest \
  start-dev
```
