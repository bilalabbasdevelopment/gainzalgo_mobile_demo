// Firebase config for Android push. It is not committed: EAS builds get it from the GOOGLE_SERVICES_JSON file
// variable (`eas env:create --type file`), and local builds read ./google-services.json when it is there.
const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config }) => {
  const local = path.join(__dirname, 'google-services.json');
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? (fs.existsSync(local) ? './google-services.json' : undefined);
  if (!googleServicesFile) return config;
  return { ...config, android: { ...config.android, googleServicesFile } };
};
