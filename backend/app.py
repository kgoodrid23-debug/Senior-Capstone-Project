from pathlib import Path

from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "www"

# Load DATA_API_BASE_URL before importing the controllers.
load_dotenv(BASE_DIR / ".env")


import requests
from flask import Flask, jsonify, request, send_file

from controllers.data_api_controller import (
    create_connection,
    create_profile,
    delete_event_rsvp,
    retrieve_attendees,
    retrieve_connections,
    retrieve_dashboard,
    retrieve_event_rsvp,
    retrieve_events,
    retrieve_interests,
    retrieve_invitations,
    retrieve_profiles,
    update_connection,
    save_event_rsvp,
    create_event,
    delete_event,
    update_event,
    update_profile,
    update_user_role,
    retrieve_user_rsvps,
    create_event_invitation,
    update_event_invitation
)


app = Flask(
    __name__,
    static_folder=str(FRONTEND_DIR),
    static_url_path=""
)


# ---------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------

def get_authorization_header():
    """
    Read the Firebase ID token sent by authenticatedFetch().

    The header is forwarded through the controller to the
    deployed data API, where main.py verifies the token.
    """
    return request.headers.get(
        "Authorization",
        ""
    )


def return_data_api_response(controller_call):
    """
    Run a controller function and preserve the status code
    returned by the deployed Firestore data API.
    """

    try:
        payload, status_code = controller_call()

        return jsonify(payload), status_code

    except requests.RequestException as error:
        return jsonify({
            "error": "Data API unavailable",
            "details": str(error)
        }), 502

    except RuntimeError as error:
        return jsonify({
            "error": str(error)
        }), 500


# ---------------------------------------------------------
# Frontend
# ---------------------------------------------------------

@app.get("/")
def home():
    return send_file(
        FRONTEND_DIR / "login.html"
    )


# ---------------------------------------------------------
# Dashboard
# ---------------------------------------------------------

@app.get("/api/dashboard")
def dashboard():
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_dashboard(
            authorization=authorization
        )
    )


# ---------------------------------------------------------
# Profiles
# ---------------------------------------------------------

@app.get("/api/profiles")
def profiles():
    authorization = get_authorization_header()

    authorization = request.headers.get("Authorization", "")
    return return_data_api_response(
        lambda: retrieve_profiles(
            authorization=authorization
        )
    )



@app.get("/api/profiles/<user_id>")
def profile_by_id(user_id):
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_profiles(
            user_id=user_id,
            authorization=authorization
        )
    )


@app.post("/api/profiles")
def create_profile_route():
    authorization = get_authorization_header()

    profile_data = request.get_json(
        silent=True
    )

    if not isinstance(profile_data, dict):
        return jsonify({
            "error": "A JSON request body is required"
        }), 400

    return return_data_api_response(
        lambda: create_profile(
            profile_data,
            authorization
        )
    )

@app.put("/api/profiles")
def update_profile_route():
    authorization = (
        get_authorization_header()
    )

    profile_data = request.get_json(
        silent=True
    )

    if not isinstance(
        profile_data,
        dict
    ):
        return jsonify({
            "error": (
                "A JSON request body is required"
            )
        }), 400

    return return_data_api_response(
        lambda: update_profile(
            profile_data,
            authorization
        )
    )

# ---------------------------------------------------------
# Administration
# ---------------------------------------------------------

@app.patch("/api/admin/users/<user_id>/role")
def update_user_role_route(user_id):
    authorization = get_authorization_header()

    request_data = request.get_json(silent=True)

    if not isinstance(request_data, dict):
        return jsonify({
            "error": "A JSON request body is required"
        }), 400

    role = str(
        request_data.get("role", "")
    ).strip().lower()

    if role not in {
        "user",
        "organizer"
    }:
        return jsonify({
            "error": (
                "role must be user or organizer"
            )
        }), 400

    return return_data_api_response(
        lambda: update_user_role(
            user_id,
            role,
            authorization
        )
    )

# ---------------------------------------------------------
# Events
# ---------------------------------------------------------

@app.get("/api/events")
def events():
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_events(
            authorization=authorization
        )
    )


@app.post("/api/events")
def create_event_route():
    authorization = get_authorization_header()

    event_data = request.get_json(
        silent=True
    )

    if not isinstance(event_data, dict):
        return jsonify({
            "error": "A JSON request body is required"
        }), 400

    return return_data_api_response(
        lambda: create_event(
            event_data,
            authorization
        )
    )


@app.get("/api/events/<event_id>")
def event_by_id(event_id):
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_events(
            event_id=event_id,
            authorization=authorization
        )
    )


@app.put("/api/events/<event_id>")
def update_event_route(event_id):
    authorization = get_authorization_header()

    event_data = request.get_json(
        silent=True
    )

    if not isinstance(event_data, dict):
        return jsonify({
            "error": "A JSON request body is required"
        }), 400

    return return_data_api_response(
        lambda: update_event(
            event_id,
            event_data,
            authorization
        )
    )


@app.delete("/api/events/<event_id>")
def delete_event_route(event_id):
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: delete_event(
            event_id,
            authorization
        )
    )

@app.get("/api/events/<event_id>/attendees")
def event_attendees(event_id):
    authorization = get_authorization_header()


    return return_data_api_response(
        lambda: retrieve_attendees(
            event_id=event_id,
            authorization=authorization
        )
    )

@app.put("/api/connections/<connection_id>")
def update_connection_route(connection_id):
    authorization = get_authorization_header()

    connection_data = request.get_json(
        silent=True
    )

    if not isinstance(connection_data, dict):
        return jsonify({
            "error": "A JSON request body is required"
        }), 400

    status = str(
        connection_data.get("status", "")
    ).strip().lower()

    if status not in {"accepted", "declined"}:
        return jsonify({
            "error": (
                "status must be accepted or declined"
            )
        }), 400

    return return_data_api_response(
        lambda: update_connection(
            connection_id,
            status,
            authorization
        )
    )

# ---------------------------------------------------------
# Interests
# ---------------------------------------------------------

@app.get("/api/interests")
def interests():
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_interests(
            authorization=authorization
        )
    )


# ---------------------------------------------------------
# Connections
# ---------------------------------------------------------

@app.get("/api/connections")
def connections():
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_connections(
            authorization=authorization
        )
    )


@app.post("/api/connections")
def create_connection_route():
    authorization = get_authorization_header()

    connection_data = request.get_json(
        silent=True
    )

    if not isinstance(connection_data, dict):
        return jsonify({
            "error": "A JSON request body is required"
        }), 400

    recipient_user_id = str(
        connection_data.get(
            "recipient_user_id",
            ""
        )
    ).strip()

    if not recipient_user_id:
        return jsonify({
            "error": "recipient_user_id is required"
        }), 400

    return return_data_api_response(
        lambda: create_connection(
            recipient_user_id,
            authorization
        )
    )


@app.get("/api/users/<user_id>/connections")
def user_connections(user_id):
    authorization = get_authorization_header()

    authorization = request.headers.get("Authorization", "")
    return return_data_api_response(
        lambda: retrieve_connections(
            user_id=user_id,
            authorization=authorization
        )
    )

# ---------------------------------------------------------
# Invitations
# ---------------------------------------------------------

@app.get("/api/event_invitations")
def event_invitations():
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_invitations(
            authorization=authorization
        )
    )


@app.post("/api/event_invitations")
def create_event_invitation_route():
    authorization = get_authorization_header()

    invitation_data = request.get_json(
        silent=True
    )

    if not isinstance(invitation_data, dict):
        return jsonify({
            "error": "A JSON request body is required"
        }), 400

    event_id = str(
        invitation_data.get(
            "event_id",
            ""
        )
    ).strip()

    recipient_user_id = str(
        invitation_data.get(
            "recipient_user_id",
            ""
        )
    ).strip()

    if not event_id:
        return jsonify({
            "error": "event_id is required"
        }), 400

    if not recipient_user_id:
        return jsonify({
            "error": "recipient_user_id is required"
        }), 400

    return return_data_api_response(
        lambda: create_event_invitation(
            event_id,
            recipient_user_id,
            authorization
        )
    )


@app.put(
    "/api/event_invitations/<invitation_id>"
)
def update_event_invitation_route(
    invitation_id
):
    authorization = get_authorization_header()

    invitation_data = request.get_json(
        silent=True
    )

    if not isinstance(invitation_data, dict):
        return jsonify({
            "error": "A JSON request body is required"
        }), 400

    status = str(
        invitation_data.get(
            "status",
            ""
        )
    ).strip().lower()

    if status not in {
        "accepted",
        "declined"
    }:
        return jsonify({
            "error": (
                "status must be accepted or declined"
            )
        }), 400

    return return_data_api_response(
        lambda: update_event_invitation(
            invitation_id,
            status,
            authorization
        )
    )


@app.get("/api/users/<user_id>/invitations")
def user_invitations(user_id):
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_invitations(
            user_id=user_id,
            authorization=authorization
        )
    )


# ---------------------------------------------------------
# Attendance records
# ---------------------------------------------------------

@app.get("/api/event_attendees")
def all_event_attendees():
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_attendees(
            authorization=authorization
        )
    )


# ---------------------------------------------------------
# RSVP
# ---------------------------------------------------------

@app.get("/api/rsvps")
def user_rsvps():
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_user_rsvps(
            authorization=authorization
        )
    )

@app.get("/api/events/<event_id>/rsvp")
def event_rsvp(event_id):
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: retrieve_event_rsvp(
            event_id,
            authorization
        )
    )


@app.put("/api/events/<event_id>/rsvp")
def save_rsvp(event_id):
    authorization = get_authorization_header()

    rsvp_data = (
        request.get_json(silent=True)
        or {}
    )

    if not isinstance(rsvp_data, dict):
        return jsonify({
            "error": "A JSON request body is required"
        }), 400

    status = rsvp_data.get(
        "status",
        "going"
    )

    return return_data_api_response(
        lambda: save_event_rsvp(
            event_id,
            status,
            authorization
        )
    )


@app.delete("/api/events/<event_id>/rsvp")
def cancel_rsvp(event_id):
    authorization = get_authorization_header()

    return return_data_api_response(
        lambda: delete_event_rsvp(
            event_id,
            authorization
        )
    )


if __name__ == "__main__":
    app.run(
        debug=True,
        host="0.0.0.0",
        port=5000
    )