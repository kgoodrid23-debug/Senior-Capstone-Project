import {
  authenticatedFetch,
  waitForAuthenticatedUser
} from "./firebase-auth.js";

import {
  setEventImage
} from "./event-image.js";

import {
  setProfileImage
} from "./profile-image.js";


document.addEventListener(
  "DOMContentLoaded",
  loadEventDescription
);


async function loadEventDescription() {
  const params = new URLSearchParams(
    window.location.search
  );

  const eventId = params.get("id");

  if (!eventId) {
    const title =
      document.getElementById("eventTitle");

    if (title) {
      title.textContent = "Event not found";
    }

    return;
  }

  await Promise.all([
    loadEventDetails(eventId),
    loadEventAttendees(eventId)
  ]);
}


// ---------------------------------------------------------
// API URL
// ---------------------------------------------------------

function getApiUrl(path) {
  const config =
    window.APP_CONFIG || {};

  const capacitorReportsNative =
    typeof window.Capacitor?.isNativePlatform ===
      "function" &&
    window.Capacitor.isNativePlatform();

  const looksLikeCapacitor =
    window.location.hostname === "localhost" &&
    !window.location.port &&
    ["capacitor:", "https:"].includes(
      window.location.protocol
    );

  const isNative =
    capacitorReportsNative ||
    looksLikeCapacitor;

  const configuredBase = isNative
    ? config.NATIVE_API_BASE_URL
    : config.WEB_API_BASE_URL;

  const baseUrl = String(
    configuredBase || ""
  ).replace(/\/+$/, "");

  const normalizedPath =
    path.startsWith("/")
      ? path
      : `/${path}`;

  return `${baseUrl}${normalizedPath}`;
}


// ---------------------------------------------------------
// Event details
// ---------------------------------------------------------

async function loadEventDetails(eventId) {
  try {
    const response =
      await authenticatedFetch(
        getApiUrl(
          `/api/events/${encodeURIComponent(
            eventId
          )}`
        ),
        {
          headers: {
            Accept: "application/json"
          }
        }
      );

    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status}`
      );
    }

    const data = await response.json();

    const event =
      data.event || data;

    const eventTitle =
      event.title ||
      event.event_name ||
      "Untitled Event";

    setText(
      "eventTitle",
      eventTitle
    );

    setText(
      "eventDate",
      formatEventDate(
        event.start_time ||
        event.date
      )
    );

    setText(
      "eventLocation",
      event.location ||
      "Location unavailable"
    );

    setText(
      "eventCategory",
      event.category ||
      "Event"
    );

    setText(
      "eventDescription",
      event.description ||
      "No description available."
    );

    const image =
      document.getElementById(
        "eventImage"
      );

    setEventImage(
      image,
      event.image_url,
      eventTitle
    );
  } catch (error) {
    console.error(
      "Unable to load event details:",
      error
    );

    setText(
      "eventTitle",
      "Unable to load event"
    );

    setText(
      "eventDescription",
      "Event information is currently unavailable."
    );
  }
}


// ---------------------------------------------------------
// Accepted connections
// ---------------------------------------------------------

async function getAcceptedConnectionIds() {
  try {
    const user =
      await waitForAuthenticatedUser();

    const response =
      await authenticatedFetch(
        getApiUrl(
          `/api/users/${encodeURIComponent(
            user.uid
          )}/connections`
        ),
        {
          headers: {
            Accept: "application/json"
          }
        }
      );

    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status}`
      );
    }

    const data = await response.json();

    const connections =
      Array.isArray(data)
        ? data
        : data.connections || [];

    const acceptedIds = new Set();

    connections.forEach((connection) => {
      const status = String(
        connection.status || ""
      ).trim().toLowerCase();

      if (status !== "accepted") {
        return;
      }

      const requesterId = String(
        connection.requester_user_id || ""
      );

      const recipientId = String(
        connection.recipient_user_id || ""
      );

      const currentUserId =
        String(user.uid);

      const otherUserId =
        requesterId === currentUserId
          ? recipientId
          : recipientId === currentUserId
            ? requesterId
            : null;

      if (otherUserId) {
        acceptedIds.add(
          String(otherUserId)
        );
      }
    });

    return acceptedIds;
  } catch (error) {
    console.error(
      "Unable to load connections:",
      error
    );

    return new Set();
  }
}


// ---------------------------------------------------------
// Event attendees
// ---------------------------------------------------------

async function loadEventAttendees(eventId) {
  const attendeesList =
    document.getElementById(
      "attendeesList"
    );

  if (!attendeesList) return;

  try {
    const [
      attendeesResponse,
      profilesResponse,
      acceptedConnectionIds
    ] = await Promise.all([
      authenticatedFetch(
        getApiUrl(
          `/api/events/${encodeURIComponent(
            eventId
          )}/attendees`
        ),
        {
          headers: {
            Accept: "application/json"
          }
        }
      ),

      authenticatedFetch(
        getApiUrl("/api/profiles"),
        {
          headers: {
            Accept: "application/json"
          }
        }
      ),

      getAcceptedConnectionIds()
    ]);

    if (!attendeesResponse.ok) {
      throw new Error(
        `Attendees HTTP ${attendeesResponse.status}`
      );
    }

    if (!profilesResponse.ok) {
      throw new Error(
        `Profiles HTTP ${profilesResponse.status}`
      );
    }

    const attendeeData =
      await attendeesResponse.json();

    const profileData =
      await profilesResponse.json();

    console.log(
      "Event attendees:",
      attendeeData
    );

    const attendees =
      Array.isArray(attendeeData)
        ? attendeeData
        : attendeeData.attendees || [];

    const profiles =
      Array.isArray(profileData)
        ? profileData
        : profileData.profiles || [];

    const profilesById = new Map();

    profiles.forEach((profile) => {
      const profileId = String(
        profile.user_id || ""
      );

      if (profileId) {
        profilesById.set(
          profileId,
          profile
        );
      }
    });

    attendeesList.replaceChildren();

    if (!attendees.length) {
      attendeesList.textContent =
        "No attendees yet.";

      return;
    }

    attendees.forEach((attendee) => {
      const attendeeUserId = String(
        attendee.user_id || ""
      );

      const profile =
        profilesById.get(
          attendeeUserId
        ) ||
        attendee.profile ||
        attendee;

      const card =
        document.createElement("div");

      card.className =
        "event-attendee-card";

      const avatar =
        document.createElement("img");

      avatar.className =
        "event-attendee-avatar";

      setProfileImage(
        avatar,
        profile.profile_photo_url,
        profile.display_name ||
          "Attendee"
      );

      const info =
        document.createElement("div");

      info.className =
        "event-attendee-info";

      const name =
        document.createElement("h3");

      name.textContent =
        profile.display_name ||
        getProfileName(profile) ||
        "Unknown User";

      const location =
        document.createElement("p");

      location.textContent =
        profile.location || "";

      info.append(
        name,
        location
      );

      if (
        attendeeUserId &&
        acceptedConnectionIds.has(
          attendeeUserId
        )
      ) {
        const connectionBadge =
          document.createElement("span");

        connectionBadge.className =
          "event-connection-badge";

        connectionBadge.textContent =
          "Connected ✓";

        info.appendChild(
          connectionBadge
        );
      }

      card.append(
        avatar,
        info
      );

      attendeesList.appendChild(
        card
      );
    });
  } catch (error) {
    console.error(
      "Unable to load attendees:",
      error
    );

    attendeesList.textContent =
      "Unable to load attendees.";
  }
}


// ---------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------

function setText(elementId, value) {
  const element =
    document.getElementById(
      elementId
    );

  if (element) {
    element.textContent = value;
  }
}


function getProfileName(profile) {
  const firstName = String(
    profile.first_name || ""
  ).trim();

  const lastName = String(
    profile.last_name || ""
  ).trim();

  return [
    firstName,
    lastName
  ].filter(Boolean).join(" ");
}


function formatEventDate(value) {
  if (!value) {
    return "Date unavailable";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone: "America/Chicago",
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short"
    }
  ).format(date);
}