/**
 * Write a small Capasso production-music test workbook to Downloads.
 *   npx tsx scripts/capasso-test-export.ts
 */

import fs from "fs";
import path from "path";
import os from "os";
import { attachSamroComposerSlots } from "../src/lib/composers";
import { assessCapassoReadiness, capassoSheetRows } from "../src/lib/capasso";
import { buildCapassoWorkbookForTrackIds } from "../src/lib/capasso-export";
import { getSamroProProfileFromSiteSettings } from "../src/lib/publisher";
import { getTracksByIds } from "../src/lib/queries";
import { getCapassoProProfileFromSiteSettings } from "../src/lib/site-settings";
import { toTrackListItem } from "../src/lib/track-list-item";

const TRACK_IDS = ["rjv0001", "rjv0003", "rjv0230", "rjv0246"];

async function main() {
  const profile = getCapassoProProfileFromSiteSettings();
  const items = attachSamroComposerSlots(
    getTracksByIds(TRACK_IDS).map(toTrackListItem),
    getSamroProProfileFromSiteSettings(),
  );

  console.log("Profile", profile);
  for (const track of items) {
    const readiness = assessCapassoReadiness(track, profile);
    const rows = capassoSheetRows(track.id, track.duration, readiness, profile);
    console.log(`\n${track.id}  duration=${track.duration}  ready=${readiness.ready}`);
    for (const row of rows) {
      console.log(
        `  ${row.primary ? "PRIMARY" : "SPLIT  "}  ${row.songCode}  ${row.duration}  ${row.firstName} ${row.lastName}  ${row.copyrightShare}%  ${row.title}`,
      );
    }
  }

  const { buffer, fileName } = await buildCapassoWorkbookForTrackIds(
    TRACK_IDS,
    profile,
    "CAPASSO-TEST-production-music.xlsx",
  );
  const out = path.join(os.homedir(), "Downloads", fileName);
  fs.writeFileSync(out, Buffer.from(buffer));
  console.log(`\nWrote ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
