# Screagle Connect

Screagle Connect is a responsive web and mobile application designed to help members of the University of Southern Indiana community discover campus events, meet people with shared interests, and form connections.

The application uses a shared HTML, CSS, and JavaScript frontend for both the browser and the Capacitor mobile application.

## Main Features

- Firebase account registration, login, session persistence, and logout
- User profiles with biographies, interests, locations, and profile photos
- Event discovery, searching, pagination, and chronological filtering
- Event creation and management for organizers
- Event images and default-image fallbacks
- Event RSVPs and attendee lists
- Connection requests and accepted connections
- Event invitations between connected users
- Role-based access for users, organizers, and administrators
- Administrative account-role management
- Responsive desktop and mobile navigation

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

### Firebase Services

- Firebase Authentication
- Cloud Firestore
- Cloud Storage for Firebase
- Firebase Admin SDK

### Development Tools

- Git and GitHub
- Node.js and npm
- Android Studio for Android builds
- Xcode on macOS for iOS builds
- Google Cloud CLI

## Application Architecture

The application consists of two deployed Python services:

1. The Flask web service serves the frontend files from `www` and proxies API requests.
2. The Cloud Functions data API verifies Firebase ID tokens, applies authorization rules, and reads or updates Firebase services.

Protected API requests follow this process:

1. The user signs in through Firebase Authentication.
2. Firebase creates an authenticated session for the user.
3. JavaScript retrieves the current user's Firebase ID token.
4. The token is added to the request as an `Authorization: Bearer` header.
5. The Flask web service forwards the request to the data API.
6. The data API verifies the token with the Firebase Admin SDK.
7. The API applies user, organizer, administrator, and ownership rules before accessing Firestore.

Passwords are managed by Firebase Authentication and are not stored in Firestore.

## Account Roles

### User

Users can:

- Manage their profile
- Browse and search events
- RSVP to events
- View event attendees
- Search for other users
- Send and respond to connection requests
- Invite accepted connections to events
- Respond to event invitations

### Organizer

Organizers receive all standard user functionality and can also:

- Create events
- Upload event images
- Manage events they created

### Administrator

Administrators can:

- Access the administrative account-management page
- View registered profiles
- Change eligible accounts between the `user` and `organizer` roles

Authorization is enforced by the backend. Hiding a navigation button does not replace the server-side permission checks.

## Firestore Collections

The application uses the following Cloud Firestore collections:

- `users` — application profiles, interests, account status, and roles
- `events` — event information, dates, locations, images, status, and creator IDs
- `interests` — selectable profile interests
- `connections` — pending, accepted, or declined relationships between users
- `event_invitations` — invitations sent between connected users
- `event_attendees` — RSVP and attendance relationships between users and events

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

Access to the project's Firebase and Google Cloud resources is required for backend development and deployment.

## Local Development

The web service and data API must both be running for complete local testing.

### 1. Start the Data API

Open PowerShell in the `data-api` directory:

```powershell
cd data-api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt