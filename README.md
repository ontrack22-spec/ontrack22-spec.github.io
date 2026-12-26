# Ontrack

Offline-first Arabic car maintenance tracker.

- App: https://ontrack22-spec.github.io/
- Privacy policy: https://ontrack22-spec.github.io/privacy.html
- Vehicle data is stored in IndexedDB on the device, not in GitHub.
- Google Drive backup is optional and requires authorization for this website origin.

## Maintenance research links

Catalog links with `?ai=maintenance-batch` select all catalog models; a `make` query parameter narrows that batch to one exact catalog make. The hash opens the corresponding catalog view. A batch always includes all models in its scope, regardless of the on-screen search filter. Existing model-level links still work. Use `car-models.js` for the model list and `maintenance-schedules/index.json` for current references and coverage. These links are read-only: they do not include user vehicles or start a search on their own.
