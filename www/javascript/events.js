import { authenticatedFetch } from "./firebase-auth.js";
import {
  setEventBackground
} from "./event-image.js";

const EVENTS_PER_PAGE = 9;

let loadedEvents = [];
let filteredEvents = [];
let currentEventsPage = 1;
let rsvpByEventId = new Map();

document.addEventListener(
  "DOMContentLoaded",
  initializeEventsPage
);

function initializeEventsPage() {
  const searchInput =
    document.getElementById("eventSearch");

  const previousButton =
    document.getElementById(
      "previousEventsPage"
    );

  const nextButton =
    document.getElementById(
      "nextEventsPage"
    );

  searchInput?.addEventListener(
    "input",
    () => {
      currentEventsPage = 1;
      filterAndDisplayEvents();
    }
  );

  previousButton?.addEventListener(
    "click",
    () => {
      changeEventsPage(
        currentEventsPage - 1
      );
    }
  );

  nextButton?.addEventListener(
    "click",
    () => {
      changeEventsPage(
        currentEventsPage + 1
      );
    }
  );

  loadEvents();
}


async function checkOrganizerRole() {
  const createEventBtn = document.getElementById("createEventBtn");

  console.log("Create Event button:", createEventBtn);

  if (!createEventBtn) return;

  try {
    const response = await authenticatedFetch(
      getApiUrl("/api/dashboard"),
      {
        headers: {
          Accept: "application/json"
        }
      }
    );

    console.log("Dashboard response status:", response.status);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    console.log("Dashboard data:", data);
    console.log("User role:", data.profile?.role);

    createEventBtn.hidden =
      String(data.profile?.role || "").trim().toLowerCase() !== "organizer";

    console.log("Button hidden:", createEventBtn.hidden);

  } catch (error) {
    console.error("Unable to check organizer role:", error);
    createEventBtn.hidden = true;
  }
}


async function loadEvents() {
  const eventsGrid =
    document.getElementById("eventsGrid");

  if (!eventsGrid) {
    console.error(
      'Could not find an element with id="eventsGrid".'
    );
    return;
  }

  try {
    const [
      eventsResponse,
      rsvpsResponse
    ] = await Promise.all([
      authenticatedFetch(
        getEventsUrl(),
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

    if (!eventsResponse.ok) {
      throw new Error(
        `Events HTTP ${eventsResponse.status}`
      );
    }

    const data =
      await eventsResponse.json();

    loadedEvents = Array.isArray(data)
      ? data
      : Array.isArray(data.events)
        ? data.events
        : [];

    rsvpByEventId = new Map();

    if (rsvpsResponse.ok) {
      const rsvpData =
        await rsvpsResponse.json();

      const rsvps =
        Array.isArray(rsvpData)
          ? rsvpData
          : Array.isArray(rsvpData.rsvps)
            ? rsvpData.rsvps
            : [];

      rsvpByEventId = new Map(
        rsvps.map((rsvp) => [
          String(rsvp.event_id),
          String(
            rsvp.status ||
            rsvp.attendance_status ||
            ""
          ).toLowerCase()
        ])
      );
    } else {
      console.warn(
        "Unable to load RSVP statuses:",
        rsvpsResponse.status
      );
    }

    currentEventsPage = 1;
    filterAndDisplayEvents();
  } catch (error) {
    console.error(
      "Event load failed:",
      error
    );

    eventsGrid.replaceChildren();

    const message =
      document.createElement("p");

    message.textContent =
      "Unable to load events right now.";

    eventsGrid.appendChild(message);
  }
}
function filterAndDisplayEvents() {
  const searchInput =
    document.getElementById("eventSearch");

  const query = String(
    searchInput?.value || ""
  )
    .trim()
    .toLowerCase();

  filteredEvents = loadedEvents.filter(
    (event) => {
      if (
        !event ||
        typeof event !== "object" ||
        Array.isArray(event)
      ) {
        return false;
      }

      if (!query) {
        return true;
      }

      const searchableValues = [
        event.title,
        event.event_name,
        event.description,
        event.category,
        event.location,
        event.venue
      ];

      return searchableValues.some(
        (value) =>
          String(value || "")
            .toLowerCase()
            .includes(query)
      );
    }
  );

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredEvents.length /
        EVENTS_PER_PAGE
    )
  );

  currentEventsPage = Math.min(
    currentEventsPage,
    totalPages
  );

  displayCurrentEventsPage();
}


function displayCurrentEventsPage() {
  const eventsGrid =
    document.getElementById("eventsGrid");

  const pagination =
    document.getElementById(
      "eventsPagination"
    );

  if (!eventsGrid) {
    return;
  }

  if (filteredEvents.length === 0) {
    renderEvents([], eventsGrid);

    if (pagination) {
      pagination.hidden = true;
    }

    return;
  }

  const startIndex =
    (currentEventsPage - 1) *
    EVENTS_PER_PAGE;

  const pageEvents =
    filteredEvents.slice(
      startIndex,
      startIndex + EVENTS_PER_PAGE
    );

  renderEvents(
    pageEvents,
    eventsGrid
  );

  updateEventsPagination();
}


function updateEventsPagination() {
  const pagination =
    document.getElementById(
      "eventsPagination"
    );

  const previousButton =
    document.getElementById(
      "previousEventsPage"
    );

  const nextButton =
    document.getElementById(
      "nextEventsPage"
    );

  const pageStatus =
    document.getElementById(
      "eventsPageStatus"
    );

  const totalPages = Math.ceil(
    filteredEvents.length /
      EVENTS_PER_PAGE
  );

  if (!pagination) {
    return;
  }

  pagination.hidden =
    totalPages <= 1;

  if (previousButton) {
    previousButton.disabled =
      currentEventsPage === 1;
  }

  if (nextButton) {
    nextButton.disabled =
      currentEventsPage === totalPages;
  }

  if (pageStatus) {
    pageStatus.textContent =
      `Page ${currentEventsPage} of ${totalPages}`;
  }
}


function changeEventsPage(newPage) {
  const totalPages = Math.ceil(
    filteredEvents.length /
      EVENTS_PER_PAGE
  );

  if (
    newPage < 1 ||
    newPage > totalPages ||
    newPage === currentEventsPage
  ) {
    return;
  }

  currentEventsPage = newPage;
  displayCurrentEventsPage();

  document
    .getElementById("eventsGrid")
    ?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
}

function getEventsUrl() {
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

  return `${baseUrl}/api/events`;
}

function getApiUrl(path) {
  const baseUrl =
    getEventsUrl().replace(
      /\/api\/events$/,
      ""
    );

  const normalizedPath =
    path.startsWith("/")
      ? path
      : `/${path}`;

  return `${baseUrl}${normalizedPath}`;
}

function filterDisplayedEvents(event) {
  const eventsGrid =
    document.getElementById(
      "eventsGrid"
    );

  if (!eventsGrid) return;

  const searchTerm = String(
    event.target.value || ""
  )
    .trim()
    .toLowerCase();

  if (!searchTerm) {
    renderEvents(
      loadedEvents,
      eventsGrid
    );

    return;
  }

  const matchingEvents =
    loadedEvents.filter((eventData) => {
      if (
        !eventData ||
        typeof eventData !== "object"
      ) {
        return false;
      }

      const searchableValues = [
        eventData.title,
        eventData.event_name,
        eventData.description,
        eventData.category,
        eventData.location,
        eventData.venue,
        eventData.city,
        eventData.state
      ];

      return searchableValues.some(
        value =>
          String(value || "")
            .toLowerCase()
            .includes(searchTerm)
      );
    });

  if (!matchingEvents.length) {
    eventsGrid.replaceChildren();

    const message =
      document.createElement("p");

    message.className =
      "events-search-empty";

    message.textContent =
      `No events found for "${event.target.value.trim()}".`;

    eventsGrid.appendChild(message);
    return;
  }

  renderEvents(
    matchingEvents,
    eventsGrid
  );
}

function renderEvents(events, eventsGrid) {
  eventsGrid.replaceChildren();

  if (!Array.isArray(events) || events.length === 0) {
    const message = document.createElement("p");
    message.textContent = "No upcoming events are currently available.";
    eventsGrid.appendChild(message);
    return;
  }

  events.forEach((event) => {
    eventsGrid.appendChild(createEventCard(event));
  });
}

function createEventCard(event) {
  const card =
    document.createElement("article");

  card.className = "event-card";

  const eventId =
    event.document_id ||
    event.event_id;

  if (
    eventId != null &&
    String(eventId) !== ""
  ) {
    card.dataset.eventId =
      String(eventId);

    card.tabIndex = 0;
    card.setAttribute("role", "link");

    card.setAttribute(
      "aria-label",
      `View details for ${
        event.title ||
        event.event_name ||
        "Untitled Event"
      }`
    );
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

  const content =
    document.createElement("div");

  content.className = "event-content";

  const dateBadge =
    createDateBadge(
      event.start_time ||
      event.date
    );

  const title =
    document.createElement("h3");

  title.textContent =
    event.title ||
    event.event_name ||
    "Untitled Event";

  const date =
    document.createElement("p");

  date.className = "event-meta";

  date.textContent =
    `📅 ${formatEventDate(
      event.start_time ||
      event.date
    )}`;

  const location =
    document.createElement("p");

  location.className = "event-meta";

  location.textContent =
    `📍 ${
      event.location ||
      "Location unavailable"
    }`;

  content.append(
    dateBadge,
    title,
    date,
    location
  );

  if (event.description) {
    const description =
      document.createElement("p");

    description.className =
      "event-description";

    description.textContent =
      event.description;

    content.appendChild(description);
  }

  if (event.category) {
    const category =
      document.createElement("span");

    category.className =
      "event-category";

    category.textContent =
      event.category;

    content.appendChild(category);
  }

  const rsvpButton =
    document.createElement("button");

  rsvpButton.className = "rsvp-btn";
  rsvpButton.type = "button";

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

        await toggleEventRsvp(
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

  content.appendChild(rsvpButton);
  card.append(image, content);

  return card;
}

async function toggleEventRsvp(
  button,
  eventId
) {
  const currentStatus =
    button.dataset.rsvpStatus || "";

  const isAlreadyRsvped =
    currentStatus === "going" ||
    currentStatus === "interested";

  button.disabled = true;

  try {
    const requestOptions =
      isAlreadyRsvped
        ? {
            method: "DELETE",
            headers: {
              Accept:
                "application/json"
            }
          }
        : {
            method: "PUT",
            headers: {
              Accept:
                "application/json",
              "Content-Type":
                "application/json"
            },
            body: JSON.stringify({
              status: "going"
            })
          };

    const response =
      await authenticatedFetch(
        getApiUrl(
          `/api/events/${
            encodeURIComponent(eventId)
          }/rsvp`
        ),
        requestOptions
      );

    const result =
      await response
        .json()
        .catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.error ||
        result.message ||
        `HTTP ${response.status}`
      );
    }

    const nextStatus =
      isAlreadyRsvped
        ? null
        : String(
            result.status ||
            result.attendance_status ||
            "going"
          ).toLowerCase();

    updateRsvpButton(
      button,
      nextStatus
    );

    if (nextStatus) {
      rsvpByEventId.set(
        eventId,
        nextStatus
      );
    } else {
      rsvpByEventId.delete(eventId);
    }
  } catch (error) {
    console.error(
      "Unable to update RSVP:",
      error
    );

    alert(
      "Unable to update your RSVP."
    );
  } finally {
    button.disabled = false;
  }
}


function updateRsvpButton(
  button,
  status
) {
  const normalizedStatus =
    String(status || "")
      .trim()
      .toLowerCase();

  button.dataset.rsvpStatus =
    normalizedStatus;

  if (normalizedStatus === "going") {
    button.textContent = "Going ✓";
  } else if (
    normalizedStatus === "interested"
  ) {
    button.textContent =
      "Interested";
  } else {
    button.textContent = "RSVP";
  }
}

function createDateBadge(startTime) {
  const badge = document.createElement("div");
  badge.className = "event-date-badge";

  const date = parseDate(startTime);

  if (!date) {
    badge.textContent = "TBD";
    return badge;
  }

  const month = date
    .toLocaleDateString("en-US", { month: "short" })
    .toUpperCase();

  const day = date.getDate();

  badge.append(
    document.createTextNode(month),
    document.createElement("br"),
    document.createTextNode(String(day))
  );

  return badge;
}

function formatEventDate(startTime) {
  const date = parseDate(startTime);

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

function parseDate(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}
