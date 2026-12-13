#!/usr/bin/env tsx
/**
 * Smoke test for the server-added source line.
 *
 * Run with: npm run smoke:source-note
 */

import { applySourceNote, buildSourceNote, stripModelFooter } from "../lib/chat/source-note";

let failed = 0;
let passed = 0;

function check(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${detail}` : ""}`);
  }
}

const none = { forecast: false, cyclones: false, news: false };

check("no live data means no source line", buildSourceNote(none) === null);

const goBag = applySourceNote(
  "Pack water and a flashlight.\n\nNot an official PAGASA product. Follow PAGASA, NDRRMC, and your LGU for evacuation orders.",
  none,
);
check("model footer is removed from a no-data answer", goBag === "Pack water and a flashlight.", goBag);

const quoted = stripModelFooter(
  'Stay hydrated.\n\n"Not an official PAGASA product. Follow PAGASA, NDRRMC, and your LGU for heat advisories."',
);
check("quoted footer is removed", quoted === "Stay hydrated.", quoted);

const split = stripModelFooter("Light rain today.\n\n*Not an official PAGASA product.*\nFollow PAGASA, NDRRMC, and your LGU for evacuation orders.");
check("footer split over two lines is removed", split === "Light rain today.", split);

const forecast = applySourceNote("35% chance of rain.", { ...none, forecast: true });
check(
  "forecast answer names Open-Meteo and says it is not official",
  forecast.includes("Sources: Open-Meteo forecast.") && forecast.includes("not official forecasts"),
  forecast,
);

const typhoon = buildSourceNote({ forecast: false, cyclones: true, news: true }) ?? "";
check(
  "cyclone and news answer names both sources and PHIVOLCS",
  typhoon.includes("GDACS cyclone feed and Philippine news reports") && typhoon.includes("PHIVOLCS"),
  typhoon,
);

check(
  "a sentence that only mentions PAGASA mid-text is kept",
  stripModelFooter("Check PAGASA's bulletin at pagasa.dost.gov.ph.") === "Check PAGASA's bulletin at pagasa.dost.gov.ph.",
);

console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
