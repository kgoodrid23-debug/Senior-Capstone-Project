import { authenticatedFetch } from "./firebase-auth.js";
import {
  setEventBackground
} from "./event-image.js";

let loadedEvents = [];

document.addEventListener(
  "DOMContentLoaded",
  initializeEventsPage
);


function initializeEventsPage() {
  const searchInput =
    document.getElementById(
      "eventSearch"
    );

  searchInput?.addEventListener(
    "input",
    filterDisplayedEvents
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
  const eventsGrid = document.getElementById("eventsGrid");

  if (!eventsGrid) {
    console.error('Could not find an element with id="eventsGrid".');
    return;
  }

  try {
    const response = await authenticatedFetch(getEventsUrl(), {
      headers: {
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
        loadedEvents = Array.isArray(data)
      ? data
      : data.events || [];

    renderEvents(
      loadedEvents,
      eventsGrid
    );


  } catch (error) {
    console.error("Event load failed:", error);

    eventsGrid.replaceChildren();

    const message = document.createElement("p");
    message.textContent = "Unable to load events right now.";
    eventsGrid.appendChild(message);
  }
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
  const card = document.createElement("article");
  card.className = "event-card";

  // Shared event navigation
  if (event.event_id != null && String(event.event_id) !== "") {
    card.dataset.eventId = String(event.event_id);
    card.tabIndex = 0;
    card.setAttribute("role", "link");
    card.setAttribute(
      "aria-label",
      `View details for ${event.title || "Untitled Event"}`
    );
  }

  // Event image
  const image = document.createElement("div");
  image.className = "event-image";

  setEventBackground(
    image,
    event.image_url,
    event.title || "Event"
  );


  // Event content
  const content = document.createElement("div");
  content.className = "event-content";

  // Date badge
  const dateBadge = createDateBadge(event.start_time);

  // Event title
  const title = document.createElement("h3");
  title.textContent = event.title || "Untitled Event";

  // Event date
  const date = document.createElement("p");
  date.className = "event-meta";
  date.textContent = `📅 ${formatEventDate(event.start_time)}`;

  // Event location
  const location = document.createElement("p");
  location.className = "event-meta";
  location.textContent =
    `📍 ${event.location || "Location unavailable"}`;

  content.append(dateBadge, title, date, location);

  // Event description
  if (event.description) {
    const description = document.createElement("p");
    description.className = "event-description";
    description.textContent = event.description;
    content.appendChild(description);
  }

  // Event category
  if (event.category) {
    const category = document.createElement("span");
    category.className = "event-category";
    category.textContent = event.category;
    content.appendChild(category);
  }

  card.append(image, content);

  return card;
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
