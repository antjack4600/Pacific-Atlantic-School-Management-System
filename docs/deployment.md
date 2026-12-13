# Deploying the PASMS website + enrollment API

The website is static; the enrollment/login/summary API is a small Node service.
Both are packaged so only the deployable output is served.

## Website (static)

```bash
node scripts/build-website.mjs      # -> dist/website + dist/app (shared modules)
firebase emulators:start --only hosting   # local check on http://127.0.0.1:5050
firebase deploy --only hosting      # production (needs `firebase login`)
```

`dist/` is generated and gitignored. `firebase.json` serves `dist` as the
Hosting public directory. Any static host works too (Netlify, when credits are
available) as long as the `dist/` tree is served from its root.

### GitHub Pages (alternative, reachable from restricted networks)

```bash
scripts/deploy-pages.sh      # builds dist and force-pushes to antjack4600/pasms-website (public output repo)
```

The site is served at `https://antjack4600.github.io/pasms-website/website/`.
Set `PAGES_REPO` to use another output repo. Note: Firebase Hosting can be
blocked on some networks; GitHub Pages was verified reachable.

### Exposing the local API for a demo

```bash
node app/enrollment-server.mjs --port 8787 --data enrollment-local.json &
ssh -R 80:localhost:8787 nokey@localhost.run     # prints a public https URL
PASMS_ENROLL_ENDPOINT=https://<assigned>.lhr.life/v1/schools/enroll scripts/deploy-pages.sh
```

The tunnel URL is temporary: when the SSH tunnel stops, the deployed page's
endpoint stops working. Use a hosted API for anything long-lived.

## Enrollment API

Local:

```bash
node app/enrollment-server.mjs --port 8787 --data enrollment-local.json
```

Container:

```bash
docker build -f Dockerfile.enrollment -t pasms-enrollment .
docker run -p 8787:8787 -v pasms-data:/data pasms-enrollment
```

With the Firebase Auth emulator (school login works locally):

```bash
firebase emulators:start --only auth,firestore
node app/enrollment-server.mjs --port 8787 --data enrollment-local.json --emulator
```

## Pointing the website at the API

Edit `website/enroll-config.js` (and `website/auth-config.js` for login):

```js
window.PASMS_ENROLL_ENDPOINT = 'https://your-api.example/v1/schools/enroll';
window.PASMS_API_BASE = 'https://your-api.example';
window.PASMS_AUTH_URL = 'https://identitytoolkit.googleapis.com/v1';
window.PASMS_AUTH_API_KEY = '<your web api key, set locally, never committed>';
```

Without an API endpoint the enrollment page still analyzes spreadsheets and
prepares the request; it just cannot create accounts.

## Real (production) login

The API verifies real Firebase id tokens when it runs with a service account:

```bash
node app/enrollment-server.mjs --port 8787 --data /path/enrollment-local.json \
  --service-account /path/to/service-account.json
```

The website needs the project's Web API key at runtime (a public client key, never committed): set it in your local copy of `website/auth-config.js` or in the browser console before the module loads:

```js
window.PASMS_AUTH_API_KEY = '<web api key>';
```

Without `--service-account` (and without `--emulator`) the server only stores enrollment requests.

## Production notes

- The API stores JSON data (mode 600) with salted password hashes only; put the
  data volume on persistent storage.
- School login needs the real Firebase Auth Web API key; the repo never stores it.
- Never commit credentials: `Web API Key.odt`, service accounts and tokens stay local.
