# Configuration

CVBuilder has no required server-side configuration.

## Port

When using Docker Compose, set the published port with:

```bash
CVBUILDER_PORT=8766 docker compose up -d
```

The container always listens on port `8080`.

## Default CV Data

Default example content is defined in `public/app.js`:

```js
const DEFAULT_CV_DATA = { ... };
```

Change that object if you want a custom starter template for your users.

## Browser Storage

Drafts are stored in `localStorage`:

- `curriculum_studio_data`
- `curriculum_studio_design`
- `curriculum_studio_migration`

Users can reset the current browser draft from the UI by restoring defaults.

## Backups

The editor can export and import JSON settings. This is the recommended way to move a CV between browsers or deployments.
