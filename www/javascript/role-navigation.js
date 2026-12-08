import {
  authenticatedFetch
} from "./firebase-auth.js";

document.addEventListener(
  "DOMContentLoaded",
  updateRoleNavigation
);

async function updateRoleNavigation() {
  const organizerLinks =
    document.querySelectorAll(
      "[data-organizer-link]"
    );

  const adminLinks =
    document.querySelectorAll(
      "[data-admin-link]"
    );

  try {
    const response = await authenticatedFetch(
      "/api/dashboard",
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

    console.log(
      "Navigation role:",
      role
    );

    const canCreateEvents =
      role === "organizer" ||
      role === "admin";

    organizerLinks.forEach((link) => {
      link.hidden = !canCreateEvents;
    });

    adminLinks.forEach((link) => {
      link.hidden = role !== "admin";
    });
  } catch (error) {
    console.error(
      "Unable to configure role navigation:",
      error
    );

    organizerLinks.forEach((link) => {
      link.hidden = true;
    });

    adminLinks.forEach((link) => {
      link.hidden = true;
    });
  }
}