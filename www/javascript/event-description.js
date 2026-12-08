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
  const params =
    new URLSearchParams(window.location.search);

  const eventId = params.get("id");

  if (!eventId) {
    document.getElementById("eventTitle").textContent =
      "Event not found";

    return;
  }

  await Promise.all([
    loadEventDetails(eventId),
    loadEventAttendees(eventId),
    loadInviteConnections(eventId),
    configureEventRsvpButton(eventId)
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

// ---------------------------------------------------------
// Accepted connections
// ---------------------------------------------------------

let acceptedConnectionsPromise = null;


async function getAcceptedConnections() {
  if (acceptedConnectionsPromise) {
    return acceptedConnectionsPromise;
  }

  acceptedConnectionsPromise = (
    async () => {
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
          `Connections HTTP ${response.status}`
        );
      }

      const data = await response.json();

      const connections =
        Array.isArray(data)
          ? data
          : data.connections || [];

      return connections
        .filter((connection) => {
          return String(
            connection.status || ""
          ).trim().toLowerCase() ===
            "accepted";
        })
        .map((connection) => {
          const requesterId = String(
            connection.requester_user_id || ""
          );

          const recipientId = String(
            connection.recipient_user_id || ""
          );

          const currentUserId =
            String(user.uid);

          const otherUserId =
            String(
              connection.other_user_id ||
              (
                requesterId === currentUserId
                  ? recipientId
                  : recipientId === currentUserId
                    ? requesterId
                    : ""
              )
            );

          return {
            user_id: otherUserId,
            profile:
              connection.other_user || {}
          };
        })
        .filter((connection) => {
          return Boolean(connection.user_id);
        });
    }
  )();

  try {
    return await acceptedConnectionsPromise;
  } catch (error) {
    acceptedConnectionsPromise = null;
    throw error;
  }
}


async function getAcceptedConnectionIds() {
  try {
    const connections =
      await getAcceptedConnections();

    return new Set(
      connections.map(
        connection =>
          String(connection.user_id)
      )
    );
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
// Event invitations
// ---------------------------------------------------------

async function loadInviteConnections(eventId) {
  const connectionsList =
    document.getElementById(
      "inviteConnectionsList"
    );

  if (!connectionsList) return;

  try {
    const connections =
      await getAcceptedConnections();

    connectionsList.replaceChildren();

    if (!connections.length) {
      const message =
        document.createElement("p");

      message.textContent =
        "You do not have any accepted connections to invite yet.";

      connectionsList.appendChild(message);
      return;
    }

    connections.forEach((connection) => {
      connectionsList.appendChild(
        createInviteConnectionCard(
          connection,
          eventId
        )
      );
    });
  } catch (error) {
    console.error(
      "Unable to load invite connections:",
      error
    );

    connectionsList.replaceChildren();

    const message =
      document.createElement("p");

    message.textContent =
      "Unable to load your connections.";

    connectionsList.appendChild(message);
  }
}


function createInviteConnectionCard(
  connection,
  eventId
) {
  const profile =
    connection.profile || {};

  const displayName =
    profile.display_name ||
    getProfileName(profile) ||
    "Connection";

  const card =
    document.createElement("div");

  card.className =
    "invite-connection-card";

  const avatar =
    document.createElement("img");

  avatar.className =
    "invite-connection-avatar";

  setProfileImage(
    avatar,
    profile.profile_photo_url,
    displayName
  );

  const info =
    document.createElement("div");

  info.className =
    "invite-connection-info";

  const name =
    document.createElement("strong");

  name.textContent = displayName;

  const location =
    document.createElement("span");

  location.textContent =
    profile.location || "";

  info.append(name, location);

  const inviteButton =
    document.createElement("button");

  inviteButton.type = "button";
  inviteButton.className =
    "invite-connection-button";

  inviteButton.textContent = "Invite";

  inviteButton.addEventListener(
    "click",
    async () => {
      await sendEventInvitation(
        eventId,
        connection.user_id,
        inviteButton,
        displayName
      );
    }
  );

  card.append(
    avatar,
    info,
    inviteButton
  );

  return card;
}


async function sendEventInvitation(
  eventId,
  recipientUserId,
  button,
  displayName
) {
  const statusElement =
    document.getElementById(
      "invitationStatus"
    );

  button.disabled = true;
  button.textContent = "Sending...";

  if (statusElement) {
    statusElement.textContent = "";
    statusElement.classList.remove("error");
  }

  try {
    const response =
      await authenticatedFetch(
        getApiUrl(
          "/api/event_invitations"
        ),
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type":
              "application/json"
          },
          body: JSON.stringify({
            event_id: eventId,
            recipient_user_id:
              recipientUserId
          })
        }
      );

    const result =
      await response.json().catch(
        () => ({})
      );

    if (!response.ok) {
      throw new Error(
        result.error ||
        `HTTP ${response.status}`
      );
    }

    button.textContent = "Invited ✓";
    button.disabled = true;

    if (statusElement) {
      statusElement.textContent =
        `${displayName} was invited successfully.`;
    }
  } catch (error) {
    console.error(
      "Unable to send event invitation:",
      error
    );

    button.disabled = false;
    button.textContent = "Invite";

    if (statusElement) {
      statusElement.textContent =
        error.message ||
        "Unable to send the invitation.";

      statusElement.classList.add(
        "error"
      );
    }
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
async function configureEventRsvpButton(eventId) {
  const button =
    document.getElementById("rsvpButton");

  if (!button) return;

  button.disabled = true;

  // Using onclick prevents duplicate listeners.
  button.onclick = async () => {
    await toggleEventRsvp(
      button,
      eventId
    );
  };

  try {
    const response = await authenticatedFetch(
      getApiUrl(
        `/api/events/${encodeURIComponent(eventId)}/rsvp`
      ),
      {
        headers: {
          Accept: "application/json"
        }
      }
    );

    const result =
      await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.error ||
        `HTTP ${response.status}`
      );
    }

    updateEventRsvpButton(
      button,
      result.status
    );
  } catch (error) {
    console.error(
      "Unable to load RSVP status:",
      error
    );

    updateEventRsvpButton(button, null);
  } finally {
    button.disabled = false;
  }
}


async function toggleEventRsvp(
  button,
  eventId
) {
  const currentStatus = String(
    button.dataset.rsvpStatus || ""
  ).toLowerCase();

  const isAlreadyRsvped =
    currentStatus === "going" ||
    currentStatus === "interested";

  button.disabled = true;

  try {
    const requestOptions = isAlreadyRsvped
      ? {
          method: "DELETE",
          headers: {
            Accept: "application/json"
          }
        }
      : {
          method: "PUT",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            status: "going"
          })
        };

    const response = await authenticatedFetch(
      getApiUrl(
        `/api/events/${encodeURIComponent(eventId)}/rsvp`
      ),
      requestOptions
    );

    const result =
      await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.error ||
        `HTTP ${response.status}`
      );
    }

    updateEventRsvpButton(
      button,
      result.status
    );

    // Immediately refresh the attendee list.
    await loadEventAttendees(eventId);
  } catch (error) {
    console.error(
      "Unable to update RSVP:",
      error
    );

    alert(
      error.message ||
      "Unable to update your RSVP."
    );
  } finally {
    button.disabled = false;
  }
}


function updateEventRsvpButton(
  button,
  status
) {
  const normalizedStatus = String(
    status || ""
  ).toLowerCase();

  button.dataset.rsvpStatus =
    normalizedStatus;

  if (normalizedStatus === "going") {
    button.textContent = "Going ✓";
    button.setAttribute(
      "aria-pressed",
      "true"
    );
  } else if (
    normalizedStatus === "interested"
  ) {
    button.textContent = "Interested";
    button.setAttribute(
      "aria-pressed",
      "true"
    );
  } else {
    button.textContent = "Join Event";
    button.setAttribute(
      "aria-pressed",
      "false"
    );
  }
}