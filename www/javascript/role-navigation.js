import {
  authenticatedFetch
} from "./firebase-auth.js";


document.addEventListener(
  "DOMContentLoaded",
  () => {
    updateActiveNavigation();
    configureRoleNavigation();
  }
);


async function configureRoleNavigation() {
  const organizerLinks =
    document.querySelectorAll(
      "[data-organizer-link]"
    );

  const adminLinks =
    document.querySelectorAll(
      "[data-admin-link]"
    );

  organizerLinks.forEach((link) => {
    link.hidden = true;
  });

  adminLinks.forEach((link) => {
    link.hidden = true;
  });

  if (
    !organizerLinks.length &&
    !adminLinks.length
  ) {
    return;
  }

  try {
    const response =
      await authenticatedFetch(
        getApiUrl("/api/dashboard"),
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

    const role = String(
      data.profile?.role || ""
    )
      .trim()
      .toLowerCase();

    organizerLinks.forEach((link) => {
      link.hidden =
        role !== "organizer";
    });

    adminLinks.forEach((link) => {
      link.hidden =
        role !== "admin";
    });
  } catch (error) {
    console.error(
      "Unable to configure role navigation:",
      error
    );
  }
}


function getApiUrl(path) {
  const config =
    window.APP_CONFIG || {};

  const capacitorReportsNative =
    typeof window.Capacitor
      ?.isNativePlatform === "function" &&
    window.Capacitor.isNativePlatform();

  const looksLikeCapacitor =
    window.location.hostname ===
      "localhost" &&
    !window.location.port &&
    [
      "capacitor:",
      "https:"
    ].includes(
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
function updateActiveNavigation() {
  const currentPage =
    window.location.pathname
      .split("/")
      .pop() || "index.html";

  const pageGroups = {
    "index.html": "index.html",

    "events.html": "events.html",
    "event-description.html": "events.html",

    "people.html": "people.html",

    "profile.html": "profile.html",
    "edit-profile-firebase-connected.html":
      "profile.html",

    "create-event.html": "create-event.html",
    "edit-event.html": "create-event.html"
  };

  const activeHref =
    pageGroups[currentPage];

  document
    .querySelectorAll(".nav-link")
    .forEach((link) => {
      const linkPage =
        link.getAttribute("href")
          ?.split("?")[0];

      const isActive =
        linkPage === activeHref;

      link.classList.toggle(
        "active",
        isActive
      );

      if (isActive) {
        link.setAttribute(
          "aria-current",
          "page"
        );
      } else {
        link.removeAttribute(
          "aria-current"
        );
      }
    });
}