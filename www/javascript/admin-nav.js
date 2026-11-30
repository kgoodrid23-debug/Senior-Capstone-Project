import {
  authenticatedFetch
} from "./firebase-auth.js";


document.addEventListener(
  "DOMContentLoaded",
  configureAdminNavigation
);


async function configureAdminNavigation() {
  const adminLinks =
    document.querySelectorAll(
      "[data-admin-link]"
    );

  if (!adminLinks.length) return;

  // Keep every Admin link hidden until
  // the role has been verified.
  adminLinks.forEach((link) => {
    link.hidden = true;
  });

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

    const data =
      await response.json();

    const role = String(
      data.profile?.role || ""
    ).trim().toLowerCase();

    const isAdmin =
      role === "admin";

    adminLinks.forEach((link) => {
      link.hidden = !isAdmin;
    });
  } catch (error) {
    console.error(
      "Unable to configure Admin navigation:",
      error
    );

    adminLinks.forEach((link) => {
      link.hidden = true;
    });
  }
}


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