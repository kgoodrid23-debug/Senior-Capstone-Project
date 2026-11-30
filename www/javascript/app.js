
import {
  authenticatedFetch
} from "./firebase-auth.js";

import {
  setProfileBackground
} from "./profile-image.js";

import {
  setEventBackground
} from "./event-image.js";

document.addEventListener(
  "DOMContentLoaded",
  loadDashboard
);


async function loadDashboard() {
  const eventsGrid = document.getElementById("eventsGrid");
  const profileName = document.getElementById("profileName");
  const profileStatus = document.getElementById("profileStatus");
  const profileLocation = document.getElementById("profileLocation");
  const profileInterests = document.getElementById(
    "profileInterests"
  );
  const profileImage = document.getElementById("profileImage");

  try {
    const [
      dashboardResponse,
      rsvpsResponse
    ] = await Promise.all([
      authenticatedFetch(
        getApiUrl("/api/dashboard"),
        {
          headers: {
            Accept: "application/json"
          }
        }
      ),
      authenticatedFetch(
        getApiUrl("/api/rsvps"),
        {
          headers: {
            Accept: "application/json"
          }
        }
      )
    ]);

    if (!dashboardResponse.ok) {
      throw new Error(
        `Dashboard HTTP ${dashboardResponse.status}`
      );
    }

    if (!rsvpsResponse.ok) {
      throw new Error(
        `RSVP HTTP ${rsvpsResponse.status}`
      );
    }

    const data =
      await dashboardResponse.json();

    const rsvpData =
      await rsvpsResponse.json();

    const rsvpByEventId = new Map(
      (Array.isArray(rsvpData.rsvps)
        ? rsvpData.rsvps
        : []
      ).map((rsvp) => [
        String(rsvp.event_id),
        rsvp.status || null
      ])
    );

    const adminPageButton =
      document.getElementById(
        "adminPageButton"
      );

    if (adminPageButton) {
      const role = String(
        data.profile?.role || ""
      ).trim().toLowerCase();

      adminPageButton.hidden =
        role !== "admin";
    }

    const createEventBtn = document.getElementById("createEventBtn");
    if (createEventBtn) {
      createEventBtn.hidden = data.profile?.role !== "organizer";
    }

    renderProfile(
      data.profile,
      profileName,
      profileStatus,
      profileLocation,
      profileInterests,
      profileImage
    );

    renderEvents(data.events, eventsGrid, rsvpByEventId);
  } catch (error) {
    console.error("Dashboard load failed:", error);

    const fallbackData = window.dashboardData || {
      profile: {},
      events: []
    };

    renderProfile(
      fallbackData.profile,
      profileName,
      profileStatus,
      profileLocation,
      profileInterests,
      profileImage
    );

    renderEvents(fallbackData.events, eventsGrid);
  }
}


function getApiBaseUrl() {
  const config = window.APP_CONFIG || {};

  const capacitorReportsNative =
    typeof window.Capacitor?.isNativePlatform === "function" &&
    window.Capacitor.isNativePlatform();

  const looksLikeCapacitor =
    window.location.hostname === "localhost" &&
    !window.location.port &&
    ["capacitor:", "https:"].includes(
      window.location.protocol
    );

  const isNative =
    capacitorReportsNative || looksLikeCapacitor;

  const configuredBase = isNative
    ? config.NATIVE_API_BASE_URL
    : config.WEB_API_BASE_URL;

  return String(configuredBase || "").replace(
    /\/+$/,
    ""
  );
}


function getApiUrl(path) {
  const baseUrl = getApiBaseUrl();

  const normalizedPath = path.startsWith("/")
    ? path
    : `/${path}`;

  return `${baseUrl}${normalizedPath}`;
}

function formatEventDateCentral(value) {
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

function renderProfile(
  profile,
  profileNameEl,
  profileStatusEl,
  profileLocationEl,
  profileInterestsEl,
  profileImageEl
) {
  if (!profile) return;

  if (profileNameEl) {
    profileNameEl.textContent =
      profile.display_name ||
      "Profile unavailable";
  }

  if (profileStatusEl) {
    profileStatusEl.textContent =
      profile.bio || "";
  }

  if (profileLocationEl) {
    profileLocationEl.textContent =
      profile.location || "";
  }

  if (profileImageEl) {
    setProfileBackground(
  profileImageEl,
  profile.profile_photo_url,
  profile.display_name || "User"
    );
  }

  if (profileInterestsEl) {
    profileInterestsEl.replaceChildren();

    const interests =
      Array.isArray(profile.interests)
        ? profile.interests
        : [];

    interests.forEach((interest) => {
      const chip =
        document.createElement("span");

      chip.className = "chip";
      chip.textContent = String(interest);

      profileInterestsEl.appendChild(chip);
    });
  }
}

function renderEvents(events, eventsGridEl, rsvpByEventId = new Map()) {
  if (!eventsGridEl) return;

  eventsGridEl.replaceChildren();

  if (!Array.isArray(events) || events.length === 0) {
    const message = document.createElement("p");

    message.textContent =
      "Unable to load event data right now.";

    eventsGridEl.appendChild(message);
    return;
  }

  events.forEach((event) => {
  // Ignore malformed or missing event records.
  if (
    !event ||
    typeof event !== "object" ||
    Array.isArray(event)
  ) {
    console.warn(
      "Skipping invalid event:",
      event
    );

    return;
  }

  const card = document.createElement("article");

  card.className =
    "event-card home-event-card";

  const eventId =
    event.document_id ||
    event.event_id;

  if (eventId) {
    card.dataset.eventId =
      String(eventId);

    card.tabIndex = 0;
    card.setAttribute("role", "link");
  }

  const image =
    document.createElement("div");

  image.className = "event-image";

  setEventBackground(
    image,
    event.image_url,
    event.title ||
      event.event_name ||
      "Event"
  );

  // Continue with the rest of your existing card code...

    const body = document.createElement("div");
    body.className = "event-body";

    const copy = document.createElement("div");

    const title = document.createElement("div");
    title.className = "event-title";
    title.textContent =
      event.title || event.event_name || "Untitled event";

    const meta = document.createElement("div");
    meta.className = "event-meta";

    meta.append(
      createMetaLine(
        "🗓",
        formatEventDateCentral(event.date) ||
        formatEventDateCentral(event.start_time) ||
        "Date unavailable"
      ),
      createMetaLine(
        "📍",
        event.location ||
        "Location unavailable"
      )
    );

    const rsvpButton =
      document.createElement("button");

    rsvpButton.className = "rsvp-btn";
    rsvpButton.type = "button";
    rsvpButton.textContent = "RSVP";

    if (eventId) {
      const normalizedEventId =
        String(eventId);

      updateRsvpButton(
        rsvpButton,
        rsvpByEventId.get(
          normalizedEventId
        ) || null
      );

      rsvpButton.addEventListener(
        "click",
        async (clickEvent) => {
          clickEvent.stopPropagation();

          await toggleRsvp(
            rsvpButton,
            normalizedEventId
          );
        }
      );
    } else {
      rsvpButton.disabled = true;
      rsvpButton.textContent =
        "Unavailable";
    }

    copy.append(title, meta);
    body.append(copy, rsvpButton);
    card.append(image, body);

     eventsGridEl.appendChild(card);
  });
}


async function configureRsvpButton(
  button,
  eventId
) {
  button.disabled = true;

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

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const rsvp = await response.json();

    updateRsvpButton(
      button,
      rsvp.status
    );
  } catch (error) {
    console.error(
      "Unable to load RSVP status:",
      error
    );

    updateRsvpButton(button, null);
  } finally {
    button.disabled = false;
  }

  button.addEventListener("click", async () => {
    await toggleRsvp(button, eventId);
  });
}


async function toggleRsvp(button, eventId) {
  const currentStatus =
    button.dataset.rsvpStatus || "";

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

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
        `HTTP ${response.status}`
      );
    }

    updateRsvpButton(
      button,
      result.status
    );
  } catch (error) {
    console.error(
      "Unable to update RSVP:",
      error
    );

    alert("Unable to update your RSVP.");
  } finally {
    button.disabled = false;
  }
}


function updateRsvpButton(button, status) {
  button.dataset.rsvpStatus = status || "";

  if (status === "going") {
    button.textContent = "Going ✓";
  } else if (status === "interested") {
    button.textContent = "Interested";
  } else {
    button.textContent = "RSVP";
  }
}


function createMetaLine(icon, text) {
  const line = document.createElement("span");
  const iconEl = document.createElement("span");
  const textEl = document.createElement("span");

  iconEl.setAttribute("aria-hidden", "true");
  iconEl.textContent = icon;
  textEl.textContent = text;

  line.append(iconEl, textEl);

  return line;
}
