import os
from datetime import date, datetime, timezone

import firebase_admin
import functions_framework
import hashlib
from firebase_admin import auth, firestore
from flask import jsonify, request
from google.cloud.firestore_v1.base_query import FieldFilter


PROJECT_ID = os.getenv(
    "GOOGLE_CLOUD_PROJECT",
    "buddiez-and-bandz"
)

if not firebase_admin._apps:
    firebase_admin.initialize_app(
        options={"projectId": PROJECT_ID}
    )

db = firestore.client()


# ---------------------------------------------------------
# General helpers
# ---------------------------------------------------------

def make_json_safe(value):
    """Convert Firestore values into JSON-safe values."""

    if isinstance(value, (datetime, date)):
        return value.isoformat()

    if isinstance(value, list):
        return [make_json_safe(item) for item in value]

    if isinstance(value, dict):
        return {
            key: make_json_safe(item)
            for key, item in value.items()
        }

    return value


def get_document(collection_name, document_id):
    """Retrieve one Firestore document by its document ID."""

    document = (
        db.collection(collection_name)
        .document(str(document_id))
        .get()
    )

    return document if document.exists else None


def resolve_interest_names(interest_ids):
    """
    Convert user interest document IDs such as 'rock'
    into readable names such as 'Rock'.
    """

    if not isinstance(interest_ids, list):
        return []

    interests = []

    for interest_id in interest_ids:
        document = get_document("interests", interest_id)

        if document:
            interest_data = document.to_dict() or {}
            interests.append(
                interest_data.get("name", str(interest_id).title())
            )
        else:
            # Provide a reasonable fallback if an interest document
            # is missing.
            interests.append(
                str(interest_id).replace("_", " ").title()
            )

    return interests

class AuthenticationError(Exception):
    pass


def get_authenticated_user(request):
    authorization = request.headers.get("Authorization", "")

    if not authorization.startswith("Bearer "):
        raise AuthenticationError(
            "Missing authentication token."
        )

    id_token = authorization.removeprefix("Bearer ").strip()

    if not id_token:
        raise AuthenticationError(
            "Missing authentication token."
        )

    try:
        return auth.verify_id_token(id_token)

    except Exception as error:
        raise AuthenticationError(
            "Invalid or expired authentication token."
        ) from error

# ---------------------------------------------------------
# Profiles
# ---------------------------------------------------------

def map_profile_document(document):
    """Map a Firestore user document to the frontend profile format."""

    user = document.to_dict() or {}

    first_name = user.get("first_name", "")
    last_name = user.get("last_name", "")

    combined_name = " ".join(
        name for name in [first_name, last_name] if name
    )

    profile = {
        "user_id": document.id,
        "display_name": (
            user.get("display_name")
            or combined_name
            or "Profile unavailable"
        ),
        "first_name": first_name,
        "last_name": last_name,
        "bio": user.get("bio", ""),
        "location": user.get("location", ""),
        "role": user.get("role", "user"),
        "is_active": user.get("is_active", False),
        "profile_photo_url": (
            user.get("profile_photo_url")
            or user.get("photo_url")
            or ""
        ),
        "date_of_birth": user.get("date_of_birth"),
        "interests": resolve_interest_names(
            user.get(
                "interest_ids",
                user.get("interests", [])
            )
        )
    }

    # Email and authentication information are intentionally
    # not returned by the public profiles API.
    return make_json_safe(profile)


def retrieve_profiles_api():
    documents = (
        db.collection("users")
        .where(
            filter=FieldFilter("is_active", "==", True)
        )
        .stream()
    )

    profiles = [
        map_profile_document(document)
        for document in documents
    ]

    profiles.sort(
        key=lambda profile: profile.get("display_name", "").lower()
    )

    return profiles


def retrieve_profile_api(user_id):
    document = get_document("users", user_id)

    if not document:
        return None

    user = document.to_dict() or {}

    if not user.get("is_active", False):
        return None

    return map_profile_document(document)

def create_profile_api(user_id, email, profile_data):
    """
    Create the Firestore profile associated with an authenticated
    Firebase user.
    """

    first_name = str(
        profile_data.get("first_name", "")
    ).strip()

    last_name = str(
        profile_data.get("last_name", "")
    ).strip()

    location = str(
        profile_data.get("location", "")
    ).strip()

    date_of_birth = str(
        profile_data.get("date_of_birth", "")
    ).strip()

    profile_photo_url = str(
        profile_data.get(
            "profile_photo_url",
            ""
        )
    ).strip()

    if not first_name or not last_name:
        raise ValueError(
            "First name and last name are required."
        )

    document_reference = (
        db.collection("users")
        .document(user_id)
    )

    existing_document = document_reference.get()

    if existing_document.exists:
        return retrieve_profile_api(user_id), False

    document_reference.set({
        "email": email,
        "first_name": first_name,
        "last_name": last_name,
        "date_of_birth": date_of_birth,
        "location": location,
        "bio": "",
        "profile_photo_url": profile_photo_url,
        "interest_ids": [],
        "role": "user",
        "is_active": True,
        "created_at": firestore.SERVER_TIMESTAMP
    })

    return retrieve_profile_api(user_id), True

def update_profile_api(
    user_id,
    profile_data
):
    profile_reference = (
        db.collection("users")
        .document(user_id)
    )

    profile_snapshot = (
        profile_reference.get()
    )

    if not profile_snapshot.exists:
        return None

    updates = {}

    if "display_name" in profile_data:
        display_name = str(
            profile_data.get(
                "display_name",
                ""
            )
        ).strip()

        if not display_name:
            raise ValueError(
                "Display name is required."
            )

        if len(display_name) > 100:
            raise ValueError(
                "Display name cannot exceed "
                "100 characters."
            )

        updates["display_name"] = (
            display_name
        )

        name_parts = display_name.split(
            maxsplit=1
        )

        updates["first_name"] = name_parts[0]
        updates["last_name"] = (
            name_parts[1]
            if len(name_parts) > 1
            else ""
        )

    if "date_of_birth" in profile_data:
        date_of_birth = str(
            profile_data.get(
                "date_of_birth",
                ""
            )
        ).strip()

        try:
            parsed_birth_date = (
                date.fromisoformat(
                    date_of_birth
                )
            )
        except ValueError as error:
            raise ValueError(
                "Date of birth must be a "
                "valid date."
            ) from error

        if parsed_birth_date >= date.today():
            raise ValueError(
                "Date of birth must be "
                "in the past."
            )

        updates["date_of_birth"] = (
            date_of_birth
        )

    if "location" in profile_data:
        location = str(
            profile_data.get(
                "location",
                ""
            )
        ).strip()

        if not location:
            raise ValueError(
                "Location is required."
            )

        if len(location) > 255:
            raise ValueError(
                "Location cannot exceed "
                "255 characters."
            )

        updates["location"] = location

    if "bio" in profile_data:
        bio = str(
            profile_data.get(
                "bio",
                ""
            )
        ).strip()

        if len(bio) > 1000:
            raise ValueError(
                "Bio cannot exceed "
                "1,000 characters."
            )

        updates["bio"] = bio

    if "interests" in profile_data:
        interests = profile_data.get(
            "interests"
        )

        if not isinstance(
            interests,
            list
        ):
            raise ValueError(
                "Interests must be a list."
            )

        cleaned_interest_ids = []

        for interest in interests:
            interest_id = (
                str(interest)
                .strip()
                .lower()
                .replace(" ", "_")
            )

            if (
                interest_id
                and interest_id
                not in cleaned_interest_ids
            ):
                cleaned_interest_ids.append(
                    interest_id
                )

        if len(cleaned_interest_ids) > 20:
            raise ValueError(
                "No more than 20 interests "
                "may be selected."
            )

        updates["interest_ids"] = (
            cleaned_interest_ids
        )

    if "profile_photo_url" in profile_data:
        profile_photo_url = str(
            profile_data.get(
                "profile_photo_url",
                ""
            )
        ).strip()

        if len(profile_photo_url) > 2000:
            raise ValueError(
                "Profile photo URL is too long."
            )

        updates["profile_photo_url"] = (
            profile_photo_url
        )

    if not updates:
        raise ValueError(
            "No editable profile fields "
            "were provided."
        )

    updates["updated_at"] = (
        datetime.now(
            timezone.utc
        ).isoformat()
    )

    profile_reference.update(updates)

    return retrieve_profile_api(user_id)

def update_user_role_api(
    user_id,
    role
):
    user_ref = (
        db
        .collection("users")
        .document(user_id)
    )

    snapshot = user_ref.get()

    if not snapshot.exists:
        return None

    user_ref.update({
        "role": role,
        "updated_at": (
            firestore.SERVER_TIMESTAMP
        )
    })

    updated_snapshot = user_ref.get()
    profile = updated_snapshot.to_dict()

    profile["user_id"] = (
        updated_snapshot.id
    )

    return profile

# ---------------------------------------------------------
# Events
# ---------------------------------------------------------

def build_event_location(event):
    if event.get("location"):
        return event["location"]

    location_parts = [
        event.get("venue"),
        event.get("city"),
        event.get("state")
    ]

    return ", ".join(
        part for part in location_parts if part
    )


def map_event_document(document):
    """Map Tim's Firestore event fields to frontend event fields."""

    event = document.to_dict() or {}
    event_date = make_json_safe(
        event.get("date") or event.get("start_time")
    )

    created_by = (
        event.get("created_by")
        or event.get("created_by_user_id")
    )

    organizer = (
        retrieve_profile_api(created_by)
        if created_by
        else None
    )

    mapped_event = {
        "event_id": event.get("event_id", document.id),
        "document_id": document.id,
        "title": (
            event.get("event_name")
            or event.get("title")
            or "Untitled event"
        ),
        "description": event.get("description", ""),
        "category": event.get("category", "Event"),
        "date": event_date,
        "start_time": event_date,
        "end_time": make_json_safe(event.get("end_time")),
        "location": build_event_location(event),
        "venue": event.get("venue", ""),
        "city": event.get("city", ""),
        "state": event.get("state", ""),
        "image_url": event.get("image_url", ""),
        "created_by_user_id": created_by,
        "organizer_name": (
            organizer.get("display_name")
            if organizer
            else ""
        ),
        "is_active": event.get("is_active", False),
        "status": event.get(
            "status",
            "scheduled" if event.get("is_active") else "inactive"
        ),
        "created_at": make_json_safe(event.get("created_at"))
    }

    return mapped_event

def parse_optional_event_datetime(value):
    if not value:
        return None

    try:
        parsed_datetime = (
            datetime.fromisoformat(
                str(value).replace(
                    "Z",
                    "+00:00"
                )
            )
        )

    except (TypeError, ValueError):
        return None

    if parsed_datetime.tzinfo is None:
        parsed_datetime = (
            parsed_datetime.replace(
                tzinfo=timezone.utc
            )
        )

    return parsed_datetime.astimezone(
        timezone.utc
    )


def retrieve_events_api():
    documents = (
        db.collection("events")
        .where(
            filter=FieldFilter(
                "is_active",
                "==",
                True
            )
        )
        .stream()
    )

    now = datetime.now(timezone.utc)
    upcoming_events = []

    for document in documents:
        event = map_event_document(
            document
        )

        start_value = (
            event.get("start_time")
            or event.get("date")
        )

        # Prefer end_time when determining whether
        # an event has completely finished.
        expiration_value = (
            event.get("end_time")
            or start_value
        )

        start_datetime = (
            parse_optional_event_datetime(
                start_value
            )
        )

        expiration_datetime = (
            parse_optional_event_datetime(
                expiration_value
            )
        )

        # Do not display events with invalid dates.
        if (
            start_datetime is None
            or expiration_datetime is None
        ):
            continue

        # Do not display events that have ended.
        if expiration_datetime < now:
            continue

        upcoming_events.append({
            "event": event,
            "start_datetime":
                start_datetime
        })

    # Closest upcoming event appears first.
    upcoming_events.sort(
        key=lambda item:
            item["start_datetime"]
    )

    return [
        item["event"]
        for item in upcoming_events
    ]


def retrieve_event_api(event_id):
    document = get_document("events", event_id)

    if not document:
        return None

    event = document.to_dict() or {}

    if not event.get("is_active", False):
        return None

    return map_event_document(document)

ALLOWED_EVENT_STATUSES = {
    "scheduled",
    "completed",
    "cancelled"
}


def require_organizer(user_id):
    """
    Require the authenticated user to have an active
    organizer profile.
    """

    document = get_document("users", user_id)

    if not document:
        raise PermissionError(
            "Profile not found for authenticated user."
        )

    profile = document.to_dict() or {}

    if not profile.get("is_active", False):
        raise PermissionError(
            "The authenticated profile is inactive."
        )

    role = str(
        profile.get("role", "user")
    ).strip().lower()

    if role != "organizer":
        raise PermissionError(
            "Organizer access is required."
        )

    return profile


def parse_event_datetime(value, field_name):
    """
    Validate an ISO-formatted date and convert it to a
    comparable UTC datetime.
    """

    try:
        parsed_value = datetime.fromisoformat(
            str(value).replace("Z", "+00:00")
        )

    except (TypeError, ValueError) as error:
        raise ValueError(
            f"{field_name} must be a valid date and time."
        ) from error

    if parsed_value.tzinfo is None:
        parsed_value = parsed_value.replace(
            tzinfo=timezone.utc
        )

    return parsed_value.astimezone(timezone.utc)


def validate_event_data(event_data):
    """
    Validate frontend event data and map it to the fields
    stored in Firestore.
    """

    title = str(
        event_data.get(
            "title",
            event_data.get("event_name", "")
        )
    ).strip()

    description = str(
        event_data.get("description", "")
    ).strip()

    category = str(
        event_data.get("category", "Event")
    ).strip() or "Event"

    start_time = str(
        event_data.get(
            "start_time",
            event_data.get("date", "")
        )
    ).strip()

    end_time = str(
        event_data.get("end_time", "")
    ).strip()

    location = str(
        event_data.get("location", "")
    ).strip()

    image_url = str(
        event_data.get("image_url", "")
    ).strip()

    if not title:
        raise ValueError("Event title is required.")

    if not start_time:
        raise ValueError(
            "Event start time is required."
        )

    if not location:
        raise ValueError(
            "Event location is required."
        )

    parsed_start_time = parse_event_datetime(
        start_time,
        "start_time"
    )

    if end_time:
        parsed_end_time = parse_event_datetime(
            end_time,
            "end_time"
        )

        if parsed_end_time <= parsed_start_time:
            raise ValueError(
                "Event end time must be later than "
                "the start time."
            )

    return {
        "event_name": title,
        "description": description,
        "category": category,
        "date": start_time,
        "end_time": end_time or None,
        "location": location,
        "image_url": image_url
    }


def create_event_api(
    authenticated_user_id,
    event_data
):
    require_organizer(authenticated_user_id)

    validated_data = validate_event_data(
        event_data
    )

    document_reference = (
        db.collection("events")
        .document()
    )

    event_id = document_reference.id

    document_reference.set({
        **validated_data,
        "event_id": event_id,
        "created_by": authenticated_user_id,
        "is_active": True,
        "status": "scheduled",
        "created_at": firestore.SERVER_TIMESTAMP,
        "updated_at": firestore.SERVER_TIMESTAMP
    })

    saved_document = document_reference.get()

    return map_event_document(saved_document)


def update_event_api(
    event_id,
    authenticated_user_id,
    event_data
):
    require_organizer(authenticated_user_id)

    document_reference = (
        db.collection("events")
        .document(str(event_id))
    )

    document = document_reference.get()

    if not document.exists:
        return None

    existing_event = document.to_dict() or {}

    creator_id = (
        existing_event.get("created_by")
        or existing_event.get(
            "created_by_user_id"
        )
    )

    if creator_id != authenticated_user_id:
        raise PermissionError(
            "You can only edit events you created."
        )

    if not existing_event.get("is_active", False):
        raise ValueError(
            "Cancelled events cannot be edited."
        )

    validated_data = validate_event_data(
        event_data
    )

    document_reference.update({
        **validated_data,
        "updated_at": firestore.SERVER_TIMESTAMP
    })

    updated_document = document_reference.get()

    return map_event_document(updated_document)


def delete_event_api(
    event_id,
    authenticated_user_id
):
    require_organizer(authenticated_user_id)

    document_reference = (
        db.collection("events")
        .document(str(event_id))
    )

    document = document_reference.get()

    if not document.exists:
        return None

    existing_event = document.to_dict() or {}

    creator_id = (
        existing_event.get("created_by")
        or existing_event.get(
            "created_by_user_id"
        )
    )

    if creator_id != authenticated_user_id:
        raise PermissionError(
            "You can only cancel events you created."
        )

    document_reference.update({
        "is_active": False,
        "status": "cancelled",
        "updated_at": firestore.SERVER_TIMESTAMP
    })

    cancelled_document = document_reference.get()
    cancelled_event = map_event_document(
        cancelled_document
    )

    cancelled_event["message"] = (
        "Event cancelled successfully"
    )

    return cancelled_event

# ---------------------------------------------------------
# Interests
# ---------------------------------------------------------

def retrieve_interests_api():
    documents = db.collection("interests").stream()

    interests = []

    for document in documents:
        interest = document.to_dict() or {}

        interests.append({
            "interest_id": document.id,
            "name": interest.get(
                "name",
                document.id.replace("_", " ").title()
            )
        })

    interests.sort(
        key=lambda interest: interest["name"].lower()
    )

    return interests


# ---------------------------------------------------------
# Connections
# ---------------------------------------------------------

def map_connection_document(document, current_user_id=None):
    connection = document.to_dict() or {}

    requester_id = connection.get(
        "requester_user_id"
    )

    recipient_id = connection.get(
        "recipient_user_id"
    )

    mapped_connection = {
        "connection_id": connection.get(
            "connection_id",
            document.id
        ),
        "document_id": document.id,
        "requester_user_id": requester_id,
        "recipient_user_id": recipient_id,
        "status": connection.get(
            "status",
            "pending"
        ),
        "created_at": make_json_safe(
            connection.get("created_at")
        ),
        "updated_at": make_json_safe(
            connection.get("updated_at")
        )
    }

    if current_user_id:
        if requester_id == current_user_id:
            other_user_id = recipient_id
        else:
            other_user_id = requester_id

        mapped_connection["other_user_id"] = (
            other_user_id
        )

        mapped_connection["other_user"] = (
            retrieve_profile_api(other_user_id)
            if other_user_id
            else None
        )

    return mapped_connection

def retrieve_connections_api(user_id=None):
    if not user_id:
        documents = list(
            db.collection("connections").stream()
        )
    else:
        requested_documents = (
            db.collection("connections")
            .where(
                filter=FieldFilter(
                    "requester_user_id",
                    "==",
                    user_id
                )
            )
            .stream()
        )

        received_documents = (
            db.collection("connections")
            .where(
                filter=FieldFilter(
                    "recipient_user_id",
                    "==",
                    user_id
                )
            )
            .stream()
        )

        # Combine both query results without duplicating documents.
        documents_by_id = {}

        for document in requested_documents:
            documents_by_id[document.id] = document

        for document in received_documents:
            documents_by_id[document.id] = document

        documents = list(documents_by_id.values())

    connections = [
        map_connection_document(document, user_id)
        for document in documents
    ]

    connections.sort(
        key=lambda connection: connection.get("created_at") or "",
        reverse=True
    )

    return connections

def build_connection_document_id(
    first_user_id,
    second_user_id
):
    """
    Produce one deterministic document ID for two users.

    This prevents A -> B and B -> A from becoming
    separate connection records.
    """

    user_ids = sorted([
        str(first_user_id),
        str(second_user_id)
    ])

    pair_value = (
        f"{user_ids[0]}::{user_ids[1]}"
    )

    return hashlib.sha256(
        pair_value.encode("utf-8")
    ).hexdigest()


def create_connection_api(
    requester_user_id,
    recipient_user_id
):
    if requester_user_id == recipient_user_id:
        raise ValueError(
            "You cannot connect with yourself."
        )

    document_id = build_connection_document_id(
        requester_user_id,
        recipient_user_id
    )

    document_reference = (
        db.collection("connections")
        .document(document_id)
    )

    existing_document = document_reference.get()

    if existing_document.exists:
        existing_data = (
            existing_document.to_dict()
            or {}
        )

        existing_status = existing_data.get(
            "status",
            "pending"
        )

        if existing_status in {
            "pending",
            "accepted"
        }:
            return (
                map_connection_document(
                    existing_document,
                    requester_user_id
                ),
                False
            )

    document_reference.set({
        "connection_id": document_id,
        "requester_user_id": requester_user_id,
        "recipient_user_id": recipient_user_id,
        "status": "pending",
        "created_at": firestore.SERVER_TIMESTAMP,
        "updated_at": firestore.SERVER_TIMESTAMP
    })

    saved_document = document_reference.get()

    return (
        map_connection_document(
            saved_document,
            requester_user_id
        ),
        True
    )


ALLOWED_CONNECTION_RESPONSE_STATUSES = {
    "accepted",
    "declined"
}


def update_connection_api(
    connection_id,
    authenticated_user_id,
    status
):
    """
    Accept or decline a pending connection request.

    Only the recipient of the request may change its status.
    """

    normalized_status = str(status).strip().lower()

    if (
        normalized_status
        not in ALLOWED_CONNECTION_RESPONSE_STATUSES
    ):
        raise ValueError(
            "Connection status must be accepted or declined."
        )

    document_reference = (
        db.collection("connections")
        .document(str(connection_id))
    )

    document = document_reference.get()

    if not document.exists:
        return None

    connection_data = document.to_dict() or {}

    recipient_user_id = connection_data.get(
        "recipient_user_id"
    )

    if recipient_user_id != authenticated_user_id:
        raise PermissionError(
            "Only the recipient can accept or decline "
            "this connection request."
        )

    current_status = connection_data.get(
        "status",
        "pending"
    )

    # Returning the existing result makes repeated clicks safe.
    if current_status == normalized_status:
        return map_connection_document(
            document,
            authenticated_user_id
        )

    if current_status != "pending":
        raise ValueError(
            "Only pending connection requests can be updated."
        )

    document_reference.update({
        "status": normalized_status,
        "updated_at": firestore.SERVER_TIMESTAMP
    })

    updated_document = document_reference.get()

    return map_connection_document(
        updated_document,
        authenticated_user_id
    )
# ---------------------------------------------------------
# Event invitations
# ---------------------------------------------------------

def map_invitation_document(document):
    invitation = document.to_dict() or {}

    event_id = invitation.get("event_id")
    sender_id = invitation.get("sender_user_id")

    return {
        "invitation_id": invitation.get(
            "invitation_id",
            document.id
        ),
        "document_id": document.id,
        "event_id": event_id,
        "sender_user_id": sender_id,
        "recipient_user_id": invitation.get(
            "recipient_user_id"
        ),
        "status": invitation.get("status", "pending"),
        "created_at": make_json_safe(
            invitation.get("created_at")
        ),
        "sender": (
            retrieve_profile_api(sender_id)
            if sender_id
            else None
        ),
        "event": (
            retrieve_event_api(event_id)
            if event_id
            else None
        )
    }


def retrieve_invitations_api(user_id=None):
    collection = db.collection("event_invitations")

    if user_id:
        documents = (
            collection
            .where(
                filter=FieldFilter(
                    "recipient_user_id",
                    "==",
                    user_id
                )
            )
            .stream()
        )
    else:
        documents = collection.stream()

    invitations = [
        map_invitation_document(document)
        for document in documents
    ]

    invitations.sort(
        key=lambda invitation: invitation.get("created_at") or "",
        reverse=True
    )

    return invitations

ALLOWED_INVITATION_RESPONSE_STATUSES = {
    "accepted",
    "declined"
}


def build_invitation_document_id(
    event_id,
    sender_user_id,
    recipient_user_id
):
    invitation_value = (
        f"{event_id}::"
        f"{sender_user_id}::"
        f"{recipient_user_id}"
    )

    return hashlib.sha256(
        invitation_value.encode("utf-8")
    ).hexdigest()


def create_event_invitation_api(
    sender_user_id,
    event_id,
    recipient_user_id
):
    if sender_user_id == recipient_user_id:
        raise ValueError(
            "You cannot invite yourself."
        )

    event = retrieve_event_api(event_id)

    if not event:
        raise ValueError(
            "Event not found."
        )

    sender_profile = retrieve_profile_api(
        sender_user_id
    )

    if not sender_profile:
        raise ValueError(
            "Sender profile not found."
        )

    recipient_profile = retrieve_profile_api(
        recipient_user_id
    )

    if not recipient_profile:
        raise ValueError(
            "Recipient profile not found."
        )

    connection_id = build_connection_document_id(
        sender_user_id,
        recipient_user_id
    )

    connection_document = (
        db.collection("connections")
        .document(connection_id)
        .get()
    )

    if not connection_document.exists:
        raise PermissionError(
            "You may only invite accepted connections."
        )

    connection_data = (
        connection_document.to_dict()
        or {}
    )

    connection_status = str(
        connection_data.get(
            "status",
            ""
        )
    ).strip().lower()

    if connection_status != "accepted":
        raise PermissionError(
            "You may only invite accepted connections."
        )

    attendee_id = (
        f"{event_id}_{recipient_user_id}"
    )

    attendee_document = (
        db.collection("event_attendees")
        .document(attendee_id)
        .get()
    )

    if attendee_document.exists:
        raise ValueError(
            "This connection has already RSVP'd "
            "to the event."
        )

    invitation_id = (
        build_invitation_document_id(
            event_id,
            sender_user_id,
            recipient_user_id
        )
    )

    invitation_reference = (
        db.collection("event_invitations")
        .document(invitation_id)
    )

    existing_document = (
        invitation_reference.get()
    )

    if existing_document.exists:
        existing_invitation = (
            existing_document.to_dict()
            or {}
        )

        existing_status = str(
            existing_invitation.get(
                "status",
                "pending"
            )
        ).strip().lower()

        if existing_status == "declined":
            raise ValueError(
                "This invitation was already declined."
            )

        return (
            map_invitation_document(
                existing_document
            ),
            False
        )

    invitation_reference.set({
        "invitation_id": invitation_id,
        "event_id": event_id,
        "sender_user_id": sender_user_id,
        "recipient_user_id":
            recipient_user_id,
        "status": "pending",
        "created_at":
            firestore.SERVER_TIMESTAMP,
        "updated_at":
            firestore.SERVER_TIMESTAMP
    })

    saved_document = (
        invitation_reference.get()
    )

    return (
        map_invitation_document(
            saved_document
        ),
        True
    )


def update_event_invitation_api(
    invitation_id,
    authenticated_user_id,
    status
):
    normalized_status = str(
        status
    ).strip().lower()

    if (
        normalized_status
        not in ALLOWED_INVITATION_RESPONSE_STATUSES
    ):
        raise ValueError(
            "Invitation status must be "
            "accepted or declined."
        )

    invitation_reference = (
        db.collection("event_invitations")
        .document(str(invitation_id))
    )

    invitation_document = (
        invitation_reference.get()
    )

    if not invitation_document.exists:
        return None

    invitation_data = (
        invitation_document.to_dict()
        or {}
    )

    recipient_user_id = (
        invitation_data.get(
            "recipient_user_id"
        )
    )

    if (
        recipient_user_id
        != authenticated_user_id
    ):
        raise PermissionError(
            "Only the invitation recipient "
            "may respond."
        )

    current_status = str(
        invitation_data.get(
            "status",
            "pending"
        )
    ).strip().lower()

    if current_status == normalized_status:
        return map_invitation_document(
            invitation_document
        )

    if current_status != "pending":
        raise ValueError(
            "Only pending invitations "
            "may be updated."
        )

    event_id = invitation_data.get(
        "event_id"
    )

    if normalized_status == "accepted":
        if not retrieve_event_api(event_id):
            raise ValueError(
                "The event is no longer available."
            )

        save_user_rsvp_api(
            event_id,
            authenticated_user_id,
            {
                "status": "going"
            }
        )

    invitation_reference.update({
        "status": normalized_status,
        "updated_at":
            firestore.SERVER_TIMESTAMP
    })

    updated_document = (
        invitation_reference.get()
    )

    return map_invitation_document(
        updated_document
    )


# ---------------------------------------------------------
# Event attendees and RSVPs
# ---------------------------------------------------------
def map_attendee_document(document):
    attendee = document.to_dict() or {}
    user_id = attendee.get("user_id")

    return {
        "attendee_id": document.id,
        "event_id": attendee.get("event_id"),
        "user_id": user_id,
        "status": attendee.get(
            "attendance_status",
            attendee.get("status", "going")
        ),
        "joined_at": make_json_safe(
            attendee.get("joined_at")
        ),
        "updated_at": make_json_safe(
            attendee.get("updated_at")
        ),
        "profile": (
            retrieve_profile_api(user_id)
            if user_id
            else None
        )
    }


def retrieve_attendees_api(event_id=None):
    collection = db.collection("event_attendees")

    if event_id:
        documents = (
            collection
            .where(
                filter=FieldFilter(
                    "event_id",
                    "==",
                    event_id
                )
            )
            .stream()
        )
    else:
        documents = collection.stream()

    attendees = [
        map_attendee_document(document)
        for document in documents
    ]

    attendees.sort(
        key=lambda attendee: attendee.get("joined_at") or "",
        reverse=True
    )

    return attendees

ALLOWED_RSVP_STATUSES = {
    "going",
    "interested"
}


def get_rsvp_reference(event_id, user_id):
    document_id = f"{event_id}_{user_id}"

    return (
        db.collection("event_attendees")
        .document(document_id)
    )


def retrieve_user_rsvp_api(event_id, user_id):
    document = get_rsvp_reference(
        event_id,
        user_id
    ).get()

    if not document.exists:
        return {
            "event_id": event_id,
            "user_id": user_id,
            "status": None
        }

    return map_attendee_document(document)

def retrieve_user_rsvps_api(user_id):
    """
    Retrieve every RSVP belonging to the authenticated
    user with one Firestore query.
    """

    documents = (
        db.collection("event_attendees")
        .where(
            filter=FieldFilter(
                "user_id",
                "==",
                user_id
            )
        )
        .stream()
    )

    rsvps = []

    for document in documents:
        attendee = document.to_dict() or {}

        event_id = attendee.get("event_id")

        if not event_id:
            continue

        rsvps.append({
            "event_id": event_id,
            "status": attendee.get(
                "attendance_status",
                attendee.get("status", "going")
            )
        })

    return rsvps


def save_user_rsvp_api(event_id, user_id, rsvp_data):
    status = str(
        rsvp_data.get("status", "going")
    ).strip().lower()

    if status not in ALLOWED_RSVP_STATUSES:
        raise ValueError(
            "RSVP status must be going or interested."
        )

    document_reference = get_rsvp_reference(
        event_id,
        user_id
    )

    existing_document = document_reference.get()
    was_created = not existing_document.exists

    attendance_data = {
        "event_id": event_id,
        "user_id": user_id,
        "attendance_status": status,
        "updated_at": firestore.SERVER_TIMESTAMP
    }

    if was_created:
        attendance_data["joined_at"] = (
            firestore.SERVER_TIMESTAMP
        )

    document_reference.set(
        attendance_data,
        merge=True
    )

    saved_document = document_reference.get()

    return (
        map_attendee_document(saved_document),
        was_created
    )


def delete_user_rsvp_api(event_id, user_id):
    document_reference = get_rsvp_reference(
        event_id,
        user_id
    )

    document_reference.delete()

    return {
        "event_id": event_id,
        "user_id": user_id,
        "status": None,
        "message": "RSVP cancelled"
    }


# ---------------------------------------------------------
# HTTP routes
# ---------------------------------------------------------

@functions_framework.http
def api(request):
    path_parts = [
        part
        for part in request.path.strip("/").split("/")
        if part
    ]

    try:
        # Every API request must contain a valid Firebase ID token.
        authenticated_user = get_authenticated_user(request)
        authenticated_user_id = authenticated_user["uid"]

        # -----------------------------------------------------
        # POST /api/profiles
        # -----------------------------------------------------

        if (
            request.method == "POST"
            and path_parts == ["api", "profiles"]
        ):
            profile_data = request.get_json(silent=True)

            if not isinstance(profile_data, dict):
                return jsonify({
                    "error": "A JSON request body is required"
                }), 400

            try:
                profile, was_created = create_profile_api(
                    authenticated_user_id,
                    authenticated_user.get("email", ""),
                    profile_data
                )
            except ValueError as error:
                return jsonify({
                    "error": str(error)
                }), 400

            status_code = 201 if was_created else 200
            return jsonify(profile), status_code

        # -----------------------------------------------------
        # PUT /api/profiles
        # -----------------------------------------------------

        if (
            request.method == "PUT"
            and path_parts == ["api", "profiles"]
        ):
            profile_data = request.get_json(
                silent=True
            )

            if not isinstance(profile_data, dict):
                return jsonify({
                    "error": (
                        "A JSON request body is required"
                    )
                }), 400

            try:
                updated_profile = update_profile_api(
                    authenticated_user_id,
                    profile_data
                )
            except ValueError as error:
                return jsonify({
                    "error": str(error)
                }), 400

            if not updated_profile:
                return jsonify({
                    "error": (
                        "Profile not found for "
                        "authenticated user"
                    )
                }), 404

            return jsonify(updated_profile), 200

        # -----------------------------------------------------
        # POST /api/events
        # -----------------------------------------------------

        if (
            request.method == "POST"
            and path_parts == ["api", "events"]
        ):
            event_data = request.get_json(
                silent=True
            )

            if not isinstance(event_data, dict):
                return jsonify({
                    "error": (
                        "A JSON request body is required"
                    )
                }), 400

            try:
                event = create_event_api(
                    authenticated_user_id,
                    event_data
                )

            except PermissionError as error:
                return jsonify({
                    "error": str(error)
                }), 403

            except ValueError as error:
                return jsonify({
                    "error": str(error)
                }), 400

            return jsonify(event), 201

        # -----------------------------------------------------
        # PUT /api/events/{event_id}
        # -----------------------------------------------------

        if (
            request.method == "PUT"
            and len(path_parts) == 3
            and path_parts[:2] == ["api", "events"]
        ):
            event_id = path_parts[2]

            event_data = request.get_json(
                silent=True
            )

            if not isinstance(event_data, dict):
                return jsonify({
                    "error": (
                        "A JSON request body is required"
                    )
                }), 400

            try:
                event = update_event_api(
                    event_id,
                    authenticated_user_id,
                    event_data
                )

            except PermissionError as error:
                return jsonify({
                    "error": str(error)
                }), 403

            except ValueError as error:
                return jsonify({
                    "error": str(error)
                }), 400

            if not event:
                return jsonify({
                    "error": "Event not found"
                }), 404

            return jsonify(event), 200

        # -----------------------------------------------------
        # DELETE /api/events/{event_id}
        # -----------------------------------------------------

        if (
            request.method == "DELETE"
            and len(path_parts) == 3
            and path_parts[:2] == ["api", "events"]
        ):
            event_id = path_parts[2]

            try:
                event = delete_event_api(
                    event_id,
                    authenticated_user_id
                )

            except PermissionError as error:
                return jsonify({
                    "error": str(error)
                }), 403

            if not event:
                return jsonify({
                    "error": "Event not found"
                }), 404

            return jsonify(event), 200

        # -----------------------------------------------------
        # POST /api/connections
        # -----------------------------------------------------

        if (
            request.method == "POST"
            and path_parts == ["api", "connections"]
        ):
            request_data = request.get_json(silent=True)

            if not isinstance(request_data, dict):
                return jsonify({
                    "error": "A JSON request body is required"
                }), 400

            recipient_user_id = str(
                request_data.get("recipient_user_id", "")
            ).strip()

            if not recipient_user_id:
                return jsonify({
                    "error": "recipient_user_id is required"
                }), 400

            if authenticated_user_id == recipient_user_id:
                return jsonify({
                    "error": "You cannot connect with yourself."
                }), 400

            requester_profile = retrieve_profile_api(
                authenticated_user_id
            )

            if not requester_profile:
                return jsonify({
                    "error": (
                        "Profile not found for authenticated user"
                    )
                }), 404

            recipient_profile = retrieve_profile_api(
                recipient_user_id
            )

            if not recipient_profile:
                return jsonify({
                    "error": "Recipient profile not found"
                }), 404

            try:
                connection, was_created = create_connection_api(
                    authenticated_user_id,
                    recipient_user_id
                )
            except ValueError as error:
                return jsonify({
                    "error": str(error)
                }), 400

            status_code = 201 if was_created else 200
            return jsonify(connection), status_code

        # -----------------------------------------------------
        # PUT /api/connections/{connection_id}
        # -----------------------------------------------------

        if (
            request.method == "PUT"
            and len(path_parts) == 3
            and path_parts[:2] == ["api", "connections"]
        ):
            connection_id = path_parts[2]

            request_data = request.get_json(
                silent=True
            )

            if not isinstance(request_data, dict):
                return jsonify({
                    "error": "A JSON request body is required"
                }), 400

            status = str(
                request_data.get("status", "")
            ).strip().lower()

            try:
                connection = update_connection_api(
                    connection_id,
                    authenticated_user_id,
                    status
                )

            except PermissionError as error:
                return jsonify({
                    "error": str(error)
                }), 403

            except ValueError as error:
                return jsonify({
                    "error": str(error)
                }), 400

            if not connection:
                return jsonify({
                    "error": "Connection request not found"
                }), 404

            return jsonify(connection), 200

        # -----------------------------------------------------
        # GET, PUT, DELETE /api/events/{event_id}/rsvp
        # -----------------------------------------------------

        if (
            len(path_parts) == 4
            and path_parts[0] == "api"
            and path_parts[1] == "events"
            and path_parts[3] == "rsvp"
        ):
            event_id = path_parts[2]

            event = retrieve_event_api(event_id)

            if not event:
                return jsonify({
                    "error": "Event not found"
                }), 404

            if request.method == "GET":
                return jsonify(
                    retrieve_user_rsvp_api(
                        event_id,
                        authenticated_user_id
                    )
                )

            if request.method == "PUT":
                if not retrieve_profile_api(
                    authenticated_user_id
                ):
                    return jsonify({
                        "error": (
                            "Profile not found for "
                            "authenticated user"
                        )
                    }), 404

                rsvp_data = (
                    request.get_json(silent=True)
                    or {}
                )

                if not isinstance(rsvp_data, dict):
                    return jsonify({
                        "error": (
                            "A JSON request body is required"
                        )
                    }), 400

                try:
                    rsvp, was_created = save_user_rsvp_api(
                        event_id,
                        authenticated_user_id,
                        rsvp_data
                    )
                except ValueError as error:
                    return jsonify({
                        "error": str(error)
                    }), 400

                status_code = (
                    201 if was_created else 200
                )

                return jsonify(rsvp), status_code

            if request.method == "DELETE":
                return jsonify(
                    delete_user_rsvp_api(
                        event_id,
                        authenticated_user_id
                    )
                )

            return jsonify({
                "error": "Method not allowed",
                "method": request.method
            }), 405

        # -----------------------------------------------------
        # PATCH /api/admin/users/{user_id}/role
        # -----------------------------------------------------

        if (
            request.method == "PATCH"
            and len(path_parts) == 5
            and path_parts[:3] == [
                "api",
                "admin",
                "users"
            ]
            and path_parts[4] == "role"
        ):
            target_user_id = path_parts[3]

            request_data = request.get_json(
                silent=True
            )

            if not isinstance(request_data, dict):
                return jsonify({
                    "error": (
                        "A JSON request body is required"
                    )
                }), 400

            requested_role = str(
                request_data.get("role", "")
            ).strip().lower()

            allowed_roles = {
                "user",
                "organizer"
            }

            if requested_role not in allowed_roles:
                return jsonify({
                    "error": (
                        "role must be user or organizer"
                    )
                }), 400

            # Authorization must be checked here—not only
            # in the browser.
            admin_profile = retrieve_profile_api(
                authenticated_user_id
            )

            if not admin_profile:
                return jsonify({
                    "error": (
                        "Authenticated profile not found"
                    )
                }), 404

            current_role = str(
                admin_profile.get("role", "user")
            ).strip().lower()

            if current_role != "admin":
                return jsonify({
                    "error": (
                        "Administrator permission required"
                    )
                }), 403

            target_profile = retrieve_profile_api(
                target_user_id
            )

            if not target_profile:
                return jsonify({
                    "error": "User profile not found"
                }), 404

            # Do not allow this endpoint to modify another
            # administrator account.
            target_current_role = str(
                target_profile.get("role", "user")
            ).strip().lower()

            if target_current_role == "admin":
                return jsonify({
                    "error": (
                        "Administrator roles cannot be "
                        "modified through this endpoint"
                    )
                }), 403

            updated_profile = update_user_role_api(
                target_user_id,
                requested_role
            )

            return jsonify(updated_profile), 200

        # -----------------------------------------------------
        # POST /api/event_invitations
        # -----------------------------------------------------

        if (
            request.method == "POST"
            and path_parts == [
                "api",
                "event_invitations"
            ]
        ):
            invitation_data = request.get_json(
                silent=True
            )

            if not isinstance(invitation_data, dict):
                return jsonify({
                    "error": (
                        "A JSON request body is required"
                    )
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
                    "error": (
                        "recipient_user_id is required"
                    )
                }), 400

            try:
                invitation, was_created = (
                    create_event_invitation_api(
                        authenticated_user_id,
                        event_id,
                        recipient_user_id
                    )
                )

            except PermissionError as error:
                return jsonify({
                    "error": str(error)
                }), 403

            except ValueError as error:
                return jsonify({
                    "error": str(error)
                }), 400

            status_code = (
                201 if was_created else 200
            )

            return jsonify(invitation), status_code


        # -----------------------------------------------------
        # PUT /api/event_invitations/{invitation_id}
        # -----------------------------------------------------

        if (
            request.method == "PUT"
            and len(path_parts) == 3
            and path_parts[:2] == [
                "api",
                "event_invitations"
            ]
        ):
            invitation_id = path_parts[2]

            invitation_data = request.get_json(
                silent=True
            )

            if not isinstance(invitation_data, dict):
                return jsonify({
                    "error": (
                        "A JSON request body is required"
                    )
                }), 400

            status = str(
                invitation_data.get(
                    "status",
                    ""
                )
            ).strip().lower()

            try:
                invitation = (
                    update_event_invitation_api(
                        invitation_id,
                        authenticated_user_id,
                        status
                    )
                )

            except PermissionError as error:
                return jsonify({
                    "error": str(error)
                }), 403

            except ValueError as error:
                return jsonify({
                    "error": str(error)
                }), 400

            if not invitation:
                return jsonify({
                    "error": "Invitation not found"
                }), 404

            return jsonify(invitation), 200

        # All remaining routes are GET-only.
        if request.method != "GET":
            return jsonify({
                "error": "Method not allowed",
                "method": request.method
            }), 405

        # -----------------------------------------------------
        # GET /api/rsvps
        #
        # Retrieve all RSVP statuses for the authenticated user.
        # -----------------------------------------------------

        if path_parts == ["api", "rsvps"]:
            return jsonify({
                "rsvps": retrieve_user_rsvps_api(
                    authenticated_user_id
                )
            })

        # -----------------------------------------------------
        # GET /api/dashboard
        # -----------------------------------------------------

        if path_parts == ["api", "dashboard"]:
            profile = retrieve_profile_api(
                authenticated_user_id
            )

            if not profile:
                return jsonify({
                    "error": (
                        "Profile not found for authenticated user"
                    ),
                    "user_id": authenticated_user_id
                }), 404

            return jsonify({
                "profile": profile,
                "events": retrieve_events_api()
            })

        # -----------------------------------------------------
        # GET /api/profiles
        # -----------------------------------------------------

        if path_parts == ["api", "profiles"]:
            return jsonify(
                retrieve_profiles_api()
            )

        # -----------------------------------------------------
        # GET /api/profiles/{user_id}
        # -----------------------------------------------------

        if (
            len(path_parts) == 3
            and path_parts[:2] == ["api", "profiles"]
        ):
            profile = retrieve_profile_api(
                path_parts[2]
            )

            if not profile:
                return jsonify({
                    "error": "Profile not found"
                }), 404

            return jsonify(profile)

        

        # -----------------------------------------------------
        # GET /api/events
        # -----------------------------------------------------

        if path_parts == ["api", "events"]:
            return jsonify(
                retrieve_events_api()
            )

        # -----------------------------------------------------
        # GET /api/events/{event_id}/attendees
        # -----------------------------------------------------

        if (
            len(path_parts) == 4
            and path_parts[0] == "api"
            and path_parts[1] == "events"
            and path_parts[3] == "attendees"
        ):
            event_id = path_parts[2]

            if not retrieve_event_api(event_id):
                return jsonify({
                    "error": "Event not found"
                }), 404

            return jsonify(
                retrieve_attendees_api(event_id)
            )

        # -----------------------------------------------------
        # GET /api/events/{event_id}
        # -----------------------------------------------------

        if (
            len(path_parts) == 3
            and path_parts[:2] == ["api", "events"]
        ):
            event = retrieve_event_api(
                path_parts[2]
            )

            if not event:
                return jsonify({
                    "error": "Event not found"
                }), 404

            return jsonify(event)

        # -----------------------------------------------------
        # GET /api/interests
        # -----------------------------------------------------

        if path_parts == ["api", "interests"]:
            return jsonify(
                retrieve_interests_api()
            )

        # -----------------------------------------------------
        # GET /api/connections
        #
        # Return only the authenticated user's connections.
        # -----------------------------------------------------

        if path_parts == ["api", "connections"]:
            return jsonify(
                retrieve_connections_api(
                    authenticated_user_id
                )
            )

        # -----------------------------------------------------
        # GET /api/users/{user_id}/connections
        # -----------------------------------------------------

        if (
            len(path_parts) == 4
            and path_parts[0] == "api"
            and path_parts[1] == "users"
            and path_parts[3] == "connections"
        ):
            requested_user_id = path_parts[2]

            if requested_user_id != authenticated_user_id:
                return jsonify({
                    "error": (
                        "You cannot view another user's "
                        "connections."
                    )
                }), 403

            return jsonify(
                retrieve_connections_api(
                    authenticated_user_id
                )
            )

        # -----------------------------------------------------
        # GET /api/event_invitations
        #
        # Return only invitations received by the current user.
        # -----------------------------------------------------

        if path_parts == ["api", "event_invitations"]:
            return jsonify(
                retrieve_invitations_api(
                    authenticated_user_id
                )
            )

        # -----------------------------------------------------
        # GET /api/users/{user_id}/invitations
        # -----------------------------------------------------

        if (
            len(path_parts) == 4
            and path_parts[0] == "api"
            and path_parts[1] == "users"
            and path_parts[3] == "invitations"
        ):
            requested_user_id = path_parts[2]

            if requested_user_id != authenticated_user_id:
                return jsonify({
                    "error": (
                        "You cannot view another user's "
                        "invitations."
                    )
                }), 403

            return jsonify(
                retrieve_invitations_api(
                    authenticated_user_id
                )
            )

        # -----------------------------------------------------
        # GET /api/event_attendees
        # -----------------------------------------------------

        if path_parts == ["api", "event_attendees"]:
            return jsonify(
                retrieve_attendees_api()
            )

        return jsonify({
            "error": "Endpoint not found",
            "method": request.method,
            "path": request.path
        }), 404

    except AuthenticationError as error:
        return jsonify({
            "error": "Authentication required",
            "details": str(error)
        }), 401

    except Exception as error:
        return jsonify({
            "error": "Unable to process request",
            "details": str(error)
        }), 500
