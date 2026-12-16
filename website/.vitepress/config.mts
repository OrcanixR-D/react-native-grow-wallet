import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type DefaultTheme } from "vitepress";

// The version shown on the site comes from the library's package.json, which
// the release workflow bumps, so the site never lags behind npm.
const { version } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { version: string };

const repo = "https://github.com/OrcanixR-D/react-native-grow-wallet";
const base = "/react-native-grow-wallet/";

export default defineConfig<DefaultTheme.Config & { version: string }>({
  base,
  lang: "en-US",
  title: "Grow Wallet for React Native",
  titleTemplate: ":title · react-native-grow-wallet",
  description:
    "Native payment sheet for Grow (Meshulam) in React Native and Expo: credit card, Bit, PayBox, bank transfer and Google Pay. Hebrew, right to left.",
  cleanUrls: true,
  // version.json next to the pages: the daily check (version-sync.yml)
  // compares it with npm.
  buildEnd({ outDir }) {
    writeFileSync(join(outDir, "version.json"), JSON.stringify({ version }) + "\n");
  },
  lastUpdated: true,
  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: `${base}favicon.svg` }],
    ["meta", { name: "theme-color", content: "#111111" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:title", content: "Grow Wallet for React Native" }],
    [
      "meta",
      {
        property: "og:description",
        content: "Native payment sheet for Grow (Meshulam) in React Native and Expo.",
      },
    ],
    ["meta", { property: "og:image", content: `https://orcanixr-d.github.io${base}images/tablet.png` }],
  ],
  themeConfig: {
    // For the pages: useData().theme.version
    version,
    logo: { light: "/logo.svg", dark: "/logo-dark.svg", alt: "" },
    siteTitle: "react-native-grow-wallet",
    nav: [
      { text: "Guide", link: "/guide/introduction", activeMatch: "/guide/" },
      { text: "API", link: "/api/provider", activeMatch: "/api/" },
      { text: "Reference", link: "/reference/behavior", activeMatch: "/reference/" },
      {
        text: `v${version}`,
        items: [
          { text: "Changelog", link: "/changelog" },
          { text: "npm", link: "https://www.npmjs.com/package/react-native-grow-wallet" },
          { text: "Releases", link: `${repo}/releases` },
          { text: "Contributing", link: `${repo}/blob/main/CONTRIBUTING.md` },
        ],
      },
    ],
    sidebar: {
      "/guide/": [
        {
          text: "Introduction",
          items: [
            { text: "What is it?", link: "/guide/introduction" },
            { text: "Getting started", link: "/guide/getting-started" },
            { text: "Your server", link: "/guide/server" },
          ],
        },
        {
          text: "Guides",
          items: [
            { text: "Bit returning to your app", link: "/guide/bit-return" },
            { text: "Payment methods", link: "/guide/payment-methods" },
            { text: "Platform support", link: "/guide/platform-support" },
            { text: "Going to production", link: "/guide/production" },
          ],
        },
      ],
      "/api/": [
        {
          text: "API",
          items: [
            { text: "GrowWalletProvider", link: "/api/provider" },
            { text: "Events", link: "/api/events" },
            { text: "UI-free client", link: "/api/client" },
          ],
        },
      ],
      "/reference/": [
        {
          text: "Reference",
          items: [
            { text: "How the sheet behaves", link: "/reference/behavior" },
            { text: "Grow wallet protocol", link: "/reference/protocol" },
          ],
        },
      ],
    },
    socialLinks: [
      { icon: "github", link: repo },
      { icon: "npm", link: "https://www.npmjs.com/package/react-native-grow-wallet" },
    ],
    editLink: {
      pattern: `${repo}/edit/develop/website/:path`,
      text: "Edit this page on GitHub",
    },
    search: { provider: "local" },
    outline: { level: [2, 3] },
    footer: {
      message:
        "Released under the MIT License. Not affiliated with, endorsed or supported by Grow / Meshulam.",
      copyright: "Copyright © 2026 OrcanixR-D",
    },
  },
});
