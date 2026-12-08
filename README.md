# Screagle Connect

Screagle Connect is a responsive web and mobile application designed to help members of the University of Southern Indiana community discover campus events, meet people with shared interests, and build connections.

The project was originally developed under the name **Buddiez & Bandz**. Some Google Cloud resource names may still use the original project name.

## Features

- Account registration, login, session persistence, and logout
- Protected pages that require authentication
- User profiles with names, biographies, locations, interests, and profile photos
- Default profile and event images
- Event browsing and event-detail pages
- Event searching, pagination, and upcoming-event filtering
- Event creation and management for organizers
- Event image uploads
- Event RSVPs and attendee lists
- People searching and connection requests
- Accepted connections displayed on user profiles
- Event invitations between connected users
- Invitation acceptance and rejection
- User, organizer, and administrator roles
- Administrative role management
- Responsive desktop and mobile navigation
- Capacitor-based mobile application

## Technology Stack

### Frontend

- HTML5
- CSS3
- Modular JavaScript
- Capacitor

### Web Service

- Python 3.12
- Flask
- Google Cloud Run

### Data API

- Python
- Functions Framework
- Google Cloud Functions Gen2
- Firebase Admin SDK

### Firebase Services

- Firebase Authentication
- Cloud Firestore
- Cloud Storage for Firebase

### Development Tools

- Git and GitHub
- Node.js and npm
- Google Cloud CLI
- Android Studio
- Xcode on macOS

## Application Architecture

Screagle Connect contains two Python services.

1. The **Flask web service** serves the frontend files from `www` and proxies API requests.
2. The **Cloud Functions data API** verifies Firebase authentication tokens, applies authorization rules, and accesses Firestore and other Firebase services.

The same HTML, CSS, JavaScript, and image assets are used by the browser application and the Capacitor mobile application.

## Authentication Flow

Firebase Authentication manages user registration, login, sessions, and passwords.

Protected API requests follow this process:

1. The user signs in through Firebase Authentication.
2. Firebase creates an authenticated session.
3. JavaScript retrieves the current user’s Firebase ID token.
4. The token is attached to the API request as an `Authorization: Bearer` header.
5. The Flask service forwards the request and token to the data API.
6. The data API verifies the token with the Firebase Admin SDK.
7. The backend uses the verified user ID and role when applying permissions.
8. The requested Firestore operation is completed only when the user is authorized.

Passwords and password hashes are not stored in Firestore.

## Account Roles

### User

A standard user can:

- Manage their profile
- Browse and search events
- View event details and attendees
- RSVP to events
- Search for other users
- Send and respond to connection requests
- View accepted connections
- Invite accepted connections to events
- Respond to event invitations

### Organizer

An organizer receives standard user functionality and can also:

- Create events
- Upload event images
- Manage events they created

### Administrator

An administrator can:

- Access the administrative account-management page
- View registered profiles
- Change eligible accounts between the `user` and `organizer` roles

Navigation links are hidden from ineligible users for usability, but the backend performs the actual authorization checks.

## Firestore Collections

The application uses the following Cloud Firestore collections:

- `users` — stores application profiles, interests, roles, and account status
- `events` — stores event details, dates, locations, images, status, and creator IDs
- `interests` — stores selectable profile interests
- `connections` — stores pending, accepted, and declined relationships between users
- `event_invitations` — stores invitations sent between connected users
- `event_attendees` — stores RSVP and attendance relationships between users and events

Firebase Authentication separately stores account credentials.

## Requirements

Install the following software as needed:

- Python 3.12
- Node.js 22 or newer
- npm
- Git
- Google Cloud CLI
- Android Studio for Android development
- macOS and Xcode for iOS development

Access to the project’s Firebase and Google Cloud resources is required for backend development and deployment.

## Local Development

The data API and Flask web service must both be running for complete local testing.

Use two separate terminal windows.

### 1. Start the Data API

Open PowerShell in the `data-api` directory:

```powershell
cd data-api
```

Create a virtual environment if one does not already exist:

```powershell
python -m venv .venv
```

Activate the virtual environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install the data API dependencies:

```powershell
pip install -r requirements.txt
```

Authenticate with Google Cloud for local Firebase access if required:

```powershell
gcloud auth application-default login
```

Start the local Functions Framework server:

```powershell
functions-framework --target=api --port=8080 --debug
```

The local data API will be available at:

```text
http://127.0.0.1:8080
```

Keep this terminal running.

### 2. Start the Flask Web Service

Open a second PowerShell terminal in the main project directory.

Create a virtual environment if one does not already exist:

```powershell
python -m venv .venv
```

Activate the virtual environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install the web-service dependencies:

```powershell
pip install -r requirements.txt
```

Configure the Flask service to use the local data API:

```powershell
$env:DATA_API_BASE_URL="http://127.0.0.1:8080"
```

Start the Flask application:

```powershell
python app.py
```

Open the application in a browser:

```text
http://127.0.0.1:5000
```

If a virtual environment already exists, it does not need to be recreated. Activate it and reinstall requirements only when dependencies have changed or are missing.

## Frontend Configuration

Frontend API addresses are configured in:

```text
www/javascript/config.js
```

A typical configuration resembles:

```javascript
window.APP_CONFIG = {
  WEB_API_BASE_URL: "",
  NATIVE_API_BASE_URL: "https://YOUR-CLOUD-RUN-WEB-URL"
};
```

For the deployed browser application, an empty `WEB_API_BASE_URL` uses the same origin as the Flask service.

For the Capacitor application, `NATIVE_API_BASE_URL` must contain the deployed HTTPS Flask web-service URL.

Do not place Firebase Admin credentials or service-account private keys in frontend files.

## Capacitor Development

Run the following commands from the main project directory.

Install the Node.js dependencies:

```powershell
npm install
```

Synchronize the current `www` files with the native projects:

```powershell
npx cap sync
```

If the project’s npm scripts are configured, the following command may also be used:

```powershell
npm run cap:sync
```

### Android

Open the native Android project:

```powershell
npx cap open android
```

Select an Android emulator or connected device in Android Studio and press **Run**.

Only add the Android platform again if the `android` directory has been intentionally removed:

```powershell
npx cap add android
```

### iOS

A Mac with Xcode is required for iOS development.

Open the native iOS project:

```bash
npx cap open ios
```

Select an iOS simulator or connected iPhone and run the application through Xcode.

Only add the iOS platform again if the `ios` directory has been intentionally removed:

```bash
npx cap add ios
```

## Normal Development Workflow

Make frontend changes inside the `www` directory.

After changing HTML, CSS, JavaScript, or frontend assets, synchronize Capacitor:

```powershell
npx cap sync
```

Then reopen or rerun the native application.

The generated native project folders may be committed so every team member uses the same native configuration.

Do not commit `node_modules`.

## Local Mobile Testing

The production mobile application should use the deployed HTTPS Flask URL.

For temporary local testing, an Android emulator can reach Flask running on the development computer through:

```text
http://10.0.2.2:5000
```

For a physical phone, use the development computer’s local-network IP address:

```text
http://192.168.1.100:5000
```

Replace the example address with the computer’s actual local IP address.

The phone and computer must be connected to the same network. Flask must listen on a network-accessible address, and the computer’s firewall must permit the connection.

Cleartext or mixed-content settings used for local HTTP testing should be removed or disabled before formal production distribution.

## Deployment

### Deploy the Data API

Run this command from the main project directory:

```powershell
gcloud functions deploy buddiez-bandz-api `
  --gen2 `
  --runtime python312 `
  --region us-central1 `
  --source data-api `
  --entry-point api `
  --trigger-http `
  --allow-unauthenticated `
  --project buddiez-and-bandz
```

Google Cloud may report that the function permits unauthenticated HTTP access. Application-level authentication is still enforced because protected endpoints verify Firebase ID tokens inside the data API.

Record the HTTPS URL returned after deployment.

### Deploy the Flask Web Service

Run this command from the directory containing `app.py`, the main `requirements.txt`, and the deployment configuration:

```powershell
gcloud run deploy buddiez-bandz-web `
  --source=. `
  --region=us-central1 `
  --allow-unauthenticated `
  --set-env-vars="DATA_API_BASE_URL=YOUR_DEPLOYED_DATA_API_URL" `
  --min-instances=0 `
  --max-instances=3 `
  --project=buddiez-and-bandz
```

Replace `YOUR_DEPLOYED_DATA_API_URL` with the HTTPS URL returned by the Cloud Functions deployment.

After deployment, update `NATIVE_API_BASE_URL` in `www/javascript/config.js` if the Cloud Run web-service URL changed.

## Important Project Files

- `www/` — shared browser and Capacitor frontend
- `www/index.html` — home dashboard
- `www/events.html` — event directory
- `www/event-description.html` — event details, attendees, RSVPs, and invitations
- `www/people.html` — people directory and connection functionality
- `www/profile.html` — profile, connections, upcoming events, and invitations
- `www/edit-profile-firebase-connected.html` — profile-editing interface
- `www/create-event.html` — organizer event-creation interface
- `www/admin.html` — administrator account-management interface
- `www/javascript/` — frontend JavaScript modules
- `www/style.css` — shared responsive styling
- `www/assets/` — application, profile, and event assets
- `app.py` — Flask web service
- `requirements.txt` — Flask web-service dependencies
- `data-api/` — Cloud Functions data API
- `data-api/main.py` — data API entry point
- `data-api/requirements.txt` — data API dependencies
- `capacitor.config.json` — Capacitor configuration
- `package.json` — npm dependencies and scripts
- `android/` — native Android project, when included
- `ios/` — native iOS project, when included

If either native project directory is not included in the repository, remove its entry from this list.

## Security Notes

Do not commit:

- Firebase service-account JSON files
- Private keys
- Passwords
- `.env` files containing secrets
- Python virtual environments
- `node_modules`
- Local cache or build-output files

The Firebase web configuration identifies the Firebase project but is not an administrator credential.

Firebase Authentication manages passwords. The application does not store passwords or password hashes in Firestore.

Protected API requests use short-lived Firebase ID tokens. The backend verifies authentication, account roles, event ownership, and relationship participation before completing protected operations.

The current release does not require users to verify ownership of the email address entered during registration. Firebase email verification is recommended before a broader production rollout.

## Project Status

The final Screagle Connect application has been deployed and tested as a browser application.

The shared frontend has also been synchronized and tested through Capacitor on a physical iPhone.

The current release is focused on the University of Southern Indiana and the Evansville area.

## Additional Documentation

More detailed information is available in the final project documentation, including:

- Functional and nonfunctional requirements
- System architecture
- Authentication and authorization
- API routes
- Interface behavior
- Firestore collection design
- Security controls
- Testing results
- Remaining limitations
- Recommended future enhancements