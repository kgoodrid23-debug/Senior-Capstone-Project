import {
  authenticatedFetch,
  waitForAuthenticatedUser
} from "./firebase-auth.js";
import {
  setProfileImage
} from "./profile-image.js";
import {
  setEventBackground
} from "./event-image.js";


document.addEventListener(
  "DOMContentLoaded",
  initializeProfilePage
);

function initializeProfilePage() {
  const editProfileButton =
    document.getElementById(
      "editProfileButton"
    );

  editProfileButton?.addEventListener(
    "click",
    () => {
      window.location.href =
        "edit-profile-firebase-connected.html";
    }
  );

  loadProfilePage();
  loadProfileInvitations();
}
async function loadProfilePage() {
  const eventsGrid = document.getElementById("profileEventsGrid");

  try {
    const response = await authenticatedFetch(getDashboardUrl(), {
      headers: {
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.profile) {
      renderProfile(data.profile);
    }

    renderProfileEvents(data.events, eventsGrid);
  } catch (error) {
    console.error("Profile page load failed:", error);
    showEventsMessage(eventsGrid, "Unable to load upcoming events.");
  }

  await loadProfileConnections();
}

function getDashboardUrl() {
  const config = window.APP_CONFIG || {};

  const capacitorReportsNative =
    typeof window.Capacitor?.isNativePlatform === "function" &&
    window.Capacitor.isNativePlatform();

  const looksLikeCapacitor =
    window.location.hostname === "localhost" &&
    !window.location.port &&
    ["capacitor:", "https:"].includes(window.location.protocol);

  const isNative = capacitorReportsNative || looksLikeCapacitor;

  const configuredBase = isNative
    ? config.NATIVE_API_BASE_URL
    : config.WEB_API_BASE_URL;

  const baseUrl = String(configuredBase || "").replace(/\/+$/, "");

  return `${baseUrl}/api/dashboard`;
}

function renderProfile(profile) {
  const photoElement = document.getElementById("profilePhoto");
  const nameElement = document.getElementById("profileName");
  const locationElement = document.getElementById("profileLocation");
  const bioElement = document.getElementById("profileBio");
  const interestsElement = document.getElementById("profileInterests");

  const displayName = profile.display_name || "Profile unavailable";
  const age = calculateAge(profile.date_of_birth);

  renderProfileName(nameElement, displayName, age);

  if (locationElement) {
    locationElement.textContent = profile.location || "";
  }

  if (bioElement) {
    bioElement.textContent = profile.bio || "";
  }

    setProfileImage(
    photoElement,
    profile.profile_photo_url,
    displayName
    );


  renderInterests(interestsElement, profile.interests);
}

function renderProfileName(nameElement, displayName, age) {
  if (!nameElement) return;

  nameElement.replaceChildren();

  const nameParts = displayName.trim().split(/\s+/);
  const firstName = nameParts.shift();
  const remainingName = nameParts.join(" ");

  nameElement.appendChild(
    document.createTextNode(firstName || "Profile unavailable")
  );

  if (remainingName) {
    nameElement.appendChild(document.createElement("br"));

    const secondLine =
      age !== null
        ? `${remainingName}, ${age}`
        : remainingName;

    nameElement.appendChild(document.createTextNode(secondLine));
  } else if (age !== null) {
    nameElement.appendChild(document.createTextNode(`, ${age}`));
  }
}

function renderInterests(interestsElement, interests) {
  if (!interestsElement) return;

  interestsElement.replaceChildren();

  const interestList = Array.isArray(interests) ? interests : [];
  const colors = ["green", "purple", "blue", "pink"];

  interestList.forEach((interest, index) => {
    const tag = document.createElement("span");
    tag.className = `tag ${colors[index % colors.length]}`;

    const icon = document.createElement("span");
    icon.textContent = getInterestIcon(interest);

    tag.append(
      icon,
      document.createTextNode(` ${interest}`)
    );

    interestsElement.appendChild(tag);
  });
}

function getInterestIcon(interest) {
  const icons = {
    fitness: "🏋",
    volleyball: "🏐",
    church: "✝",
    music: "♫",
    technology: "💻",
    volunteering: "♡",
    gaming: "🎮",
    outdoors: "🌳"
  };

  return icons[String(interest).toLowerCase()] || "•";
}

function renderProfileEvents(events, eventsGrid) {
  if (!eventsGrid) return;

  eventsGrid.replaceChildren();

  const upcomingEvents = Array.isArray(events)
    ? events.slice(0, 2)
    : [];

  if (upcomingEvents.length === 0) {
    showEventsMessage(eventsGrid, "No upcoming events.");
    return;
  }

  upcomingEvents.forEach((event) => {
    eventsGrid.appendChild(createProfileEventCard(event));
  });
}

function createProfileEventCard(event) {
  const card = document.createElement("article");
  card.className = "event-card";
  card.dataset.eventId = String(event.event_id || "");

  // Make the card keyboard-accessible
  card.tabIndex = 0;
  card.setAttribute("role", "link");

  const image = document.createElement("div");
  image.className = "event-image";

  setEventBackground(
    image,
    event.image_url,
    event.title || "Event"
  );
  

  const content = document.createElement("div");
  content.className = "event-content";

  const dateBadge = createEventDateBadge(event.start_time);

  const title = document.createElement("h3");
  title.textContent = event.title || "Untitled Event";

  const date = document.createElement("p");
  date.className = "event-meta";
  date.textContent = `📅 ${formatEventDate(event.start_time)}`;

  const location = document.createElement("p");
  location.className = "event-meta";
  location.textContent =
    `📍 ${event.location || "Location unavailable"}`;

  content.append(dateBadge, title, date, location);
  card.append(image, content);

  return card;
}

function createEventDateBadge(startTime) {
  const badge = document.createElement("div");
  badge.className = "event-date-badge";

  const date = parseEventDate(startTime);

  if (!date) {
    badge.textContent = "TBD";
    return badge;
  }

  const month = date
    .toLocaleDateString("en-US", { month: "short" })
    .toUpperCase();

  badge.append(
    document.createTextNode(month),
    document.createElement("br"),
    document.createTextNode(String(date.getDate()))
  );

  return badge;
}

function formatEventDate(startTime) {
  const date = parseEventDate(startTime);

  if (!date) {
    return "Date unavailable";
  }

  return date.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function parseEventDate(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function showEventsMessage(eventsGrid, text) {
  if (!eventsGrid) return;

  eventsGrid.replaceChildren();

  const message = document.createElement("p");
  message.textContent = text;
  eventsGrid.appendChild(message);
}

function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return null;

  const dateValue = String(dateOfBirth);
  const birthDate = new Date(
    dateValue.length === 10
      ? `${dateValue}T00:00:00`
      : dateValue
  );

  if (Number.isNaN(birthDate.getTime())) {
    return null;
  }

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();

  const birthdayHasOccurred =
    today.getMonth() > birthDate.getMonth() ||
    (
      today.getMonth() === birthDate.getMonth() &&
      today.getDate() >= birthDate.getDate()
    );

  if (!birthdayHasOccurred) {
    age -= 1;
  }

  return age;
}
async function loadProfileConnections() {
  const grid = document.getElementById("profileConnectionsGrid");
  if (!grid) return;

  try {
    const user = await waitForAuthenticatedUser();
    const base = getDashboardUrl().replace(/\/api\/dashboard$/, "");
    const [connectionsResponse, profilesResponse] = await Promise.all([
      authenticatedFetch(`${base}/api/users/${encodeURIComponent(user.uid)}/connections`, {
        headers: { Accept: "application/json" }
      }),
      authenticatedFetch(`${base}/api/profiles`, {
        headers: { Accept: "application/json" }
      })
    ]);

    if (!connectionsResponse.ok || !profilesResponse.ok) {
      throw new Error("Unable to retrieve connections or profiles.");
    }

    const connections = await connectionsResponse.json();
    const profiles = await profilesResponse.json();
    const acceptedIds = new Set();

    for (const connection of Array.isArray(connections) ? connections : []) {
      if (String(connection.status).toLowerCase() !== "accepted") continue;
      const otherId = connection.requester_user_id === user.uid
        ? connection.recipient_user_id
        : connection.recipient_user_id === user.uid
          ? connection.requester_user_id
          : null;
      if (otherId) acceptedIds.add(otherId);
    }

    grid.replaceChildren();
    const matched = (Array.isArray(profiles) ? profiles : [])
      .filter(profile => acceptedIds.has(profile.user_id))
      .slice(0, 4);

    if (!matched.length) {
      showConnectionsMessage(grid, "No connections yet.");
      return;
    }

    for (const profile of matched) {
      const item = document.createElement("div");
      item.className = "connection-item";
      const img =
        document.createElement("img");

      img.className =
        "connection-profile-photo";

      setProfileImage(
        img,
        profile.profile_photo_url,
        profile.display_name || "Connection"
      );

      item.appendChild(img);

      const name = document.createElement("span");
      name.textContent = profile.display_name || "Connection";
      item.appendChild(name);
      grid.appendChild(item);
    }
  } catch (error) {
    console.error("Connections load failed:", error);
    showConnectionsMessage(grid, "Unable to load connections.");
  }
}

function showConnectionsMessage(grid, message) {
  grid.replaceChildren();
  const text = document.createElement("p");
  text.textContent = message;
  grid.appendChild(text);
}

// ---------------------------------------------------------
// Event invitations
// ---------------------------------------------------------

async function loadProfileInvitations() {
  const invitationsList =
    document.getElementById(
      "profileInvitationsList"
    );

  if (!invitationsList) return;

  try {
    const response =
      await authenticatedFetch(
        getProfileApiUrl(
          "/api/event_invitations"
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

    const invitations =
      (
        Array.isArray(data)
          ? data
          : data.invitations || []
      ).filter((invitation) => {
        return String(
          invitation.status || ""
        ).trim().toLowerCase() ===
          "pending";
      });

    renderProfileInvitations(
      invitations,
      invitationsList
    );
  } catch (error) {
    console.error(
      "Unable to load event invitations:",
      error
    );

    invitationsList.replaceChildren();

    const message =
      document.createElement("p");

    message.textContent =
      "Unable to load event invitations.";

    invitationsList.appendChild(message);
  }
}


function renderProfileInvitations(
  invitations,
  invitationsList
) {
  invitationsList.replaceChildren();

  if (!invitations.length) {
    showInvitationEmptyMessage(
      invitationsList
    );

    return;
  }

  invitations.forEach((invitation) => {
    invitationsList.appendChild(
      createInvitationCard(
        invitation,
        invitationsList
      )
    );
  });
}


function createInvitationCard(
  invitation,
  invitationsList
) {
  const sender =
    invitation.sender || {};

  const event =
    invitation.event || {};

  const senderName =
    sender.display_name ||
    getProfileDisplayName(sender) ||
    "A connection";

  const eventTitle =
    event.title ||
    event.event_name ||
    "Event";

  const card =
    document.createElement("article");

  card.className =
    "profile-invitation-card";

  card.dataset.invitationId = String(
    invitation.invitation_id ||
    invitation.document_id ||
    ""
  );

  const avatar =
    document.createElement("img");

  avatar.className =
    "profile-invitation-avatar";

  setProfileImage(
    avatar,
    sender.profile_photo_url,
    senderName
  );

  const content =
    document.createElement("div");

  content.className =
    "profile-invitation-content";

  const heading =
    document.createElement("h3");

  heading.textContent =
    `${senderName} invited you`;

  const eventLink =
    document.createElement("a");

  eventLink.className =
    "profile-invitation-event";

  eventLink.textContent = eventTitle;

  const eventId =
    invitation.event_id ||
    event.event_id ||
    event.document_id;

  if (eventId) {
    eventLink.href =
      `event-description.html?id=${encodeURIComponent(
        eventId
      )}`;
  } else {
    eventLink.removeAttribute("href");
  }

  const eventDetails =
    document.createElement("p");

  const dateText =
    formatInvitationDate(
      event.start_time ||
      event.date
    );

  const locationText =
    event.location ||
    "Location unavailable";

  eventDetails.textContent =
    `${dateText} · ${locationText}`;

  content.append(
    heading,
    eventLink,
    eventDetails
  );

  const actions =
    document.createElement("div");

  actions.className =
    "profile-invitation-actions";

  const acceptButton =
    document.createElement("button");

  acceptButton.type = "button";
  acceptButton.className =
    "invitation-accept-button";
  acceptButton.textContent = "Accept";

  const declineButton =
    document.createElement("button");

  declineButton.type = "button";
  declineButton.className =
    "invitation-decline-button";
  declineButton.textContent = "Decline";

  acceptButton.addEventListener(
    "click",
    async () => {
      await respondToEventInvitation(
        invitation,
        "accepted",
        card,
        invitationsList,
        acceptButton,
        declineButton
      );
    }
  );

  declineButton.addEventListener(
    "click",
    async () => {
      await respondToEventInvitation(
        invitation,
        "declined",
        card,
        invitationsList,
        acceptButton,
        declineButton
      );
    }
  );

  actions.append(
    acceptButton,
    declineButton
  );

  card.append(
    avatar,
    content,
    actions
  );

  return card;
}


async function respondToEventInvitation(
  invitation,
  status,
  card,
  invitationsList,
  acceptButton,
  declineButton
) {
  const statusElement =
    document.getElementById(
      "profileInvitationStatus"
    );

  const invitationId =
    invitation.invitation_id ||
    invitation.document_id;

  if (!invitationId) {
    if (statusElement) {
      statusElement.textContent =
        "This invitation is missing its ID.";
      statusElement.classList.add("error");
    }

    return;
  }

  acceptButton.disabled = true;
  declineButton.disabled = true;

  if (statusElement) {
    statusElement.textContent =
      status === "accepted"
        ? "Accepting invitation..."
        : "Declining invitation...";

    statusElement.classList.remove("error");
  }

  try {
    const response =
      await authenticatedFetch(
        getProfileApiUrl(
          `/api/event_invitations/${encodeURIComponent(
            invitationId
          )}`
        ),
        {
          method: "PUT",
          headers: {
            Accept: "application/json",
            "Content-Type":
              "application/json"
          },
          body: JSON.stringify({
            status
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

    card.remove();

    if (
      invitationsList.children.length === 0
    ) {
      showInvitationEmptyMessage(
        invitationsList
      );
    }

    if (statusElement) {
      statusElement.textContent =
        status === "accepted"
          ? "Invitation accepted. You are now going to the event."
          : "Invitation declined.";
    }
  } catch (error) {
    console.error(
      "Unable to respond to invitation:",
      error
    );

    acceptButton.disabled = false;
    declineButton.disabled = false;

    if (statusElement) {
      statusElement.textContent =
        error.message ||
        "Unable to update the invitation.";

      statusElement.classList.add("error");
    }
  }
}


function showInvitationEmptyMessage(
  invitationsList
) {
  invitationsList.replaceChildren();

  const message =
    document.createElement("p");

  message.className =
    "profile-invitations-empty";

  message.textContent =
    "You do not have any pending event invitations.";

  invitationsList.appendChild(message);
}


function getProfileDisplayName(profile) {
  return [
    profile.first_name,
    profile.last_name
  ]
    .map(value =>
      String(value || "").trim()
    )
    .filter(Boolean)
    .join(" ");
}


function formatInvitationDate(value) {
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
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short"
    }
  ).format(date);
}


function getProfileApiUrl(path) {
  const dashboardUrl =
    getDashboardUrl();

  const baseUrl =
    dashboardUrl.replace(
      /\/api\/dashboard$/,
      ""
    );

  const normalizedPath =
    path.startsWith("/")
      ? path
      : `/${path}`;

  return `${baseUrl}${normalizedPath}`;
}