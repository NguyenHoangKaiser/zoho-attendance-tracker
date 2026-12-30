import { defineConfig } from "wxt";
import preact from "@preact/preset-vite";

export default defineConfig({
  vite: () => ({
    plugins: [preact()],
  }),
  manifest: ({ browser }) => ({
    name: "Zoho Attendance Tracker",
    version: "1.0.0",
    description: "Read-only attendance, leave, and reminders for Zoho People.",
    ...(browser === "chrome" ? { minimum_chrome_version: "112" } : {}),
    permissions: ["storage", "alarms", "cookies", "notifications"],
    host_permissions: ["https://people.zoho.com/*"],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self'",
    },
    options_ui: {
      page: "options.html",
      open_in_tab: true,
    },
  }),
});
