import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { getCapassoSubmission } from "@/lib/capasso-submissions";
import { attachSamroComposerSlots } from "@/lib/composers";
import { getTracksByIds } from "@/lib/queries";
import {
  assessCapassoReadiness,
  capassoSheetRows,
  CAPASSO_ADM_TERRITORY_LABEL,
  CAPASSO_LABEL_NAME,
  CAPASSO_LIBRARY_NAME,
  type CapassoProProfile,
  type CapassoSheetRow,
} from "@/lib/capasso";
import { getSamroProProfileFromSiteSettings } from "@/lib/publisher";
import { toTrackListItem } from "@/lib/track-list-item";

const TEMPLATE_PATH = path.join(
  process.cwd(),
  "data/templates/PRODUCTION-MUSIC-TEMPLATE.xlsx",
);
const DATA_START_ROW = 2;

function writeCapassoRow(sheet: ExcelJS.Worksheet, rowIndex: number, row: CapassoSheetRow, profile: CapassoProProfile) {
  const excel = sheet.getRow(rowIndex);
  excel.getCell(1).value = row.songCode;
  excel.getCell(4).value = row.title;
  if (row.duration) excel.getCell(5).value = row.duration;
  excel.getCell(7).value = row.lastName || null;
  excel.getCell(8).value = row.firstName || null;
  excel.getCell(9).value = row.copyrightShare;
  if (row.primary) {
    excel.getCell(6).value = profile.caaNumber;
    excel.getCell(10).value = CAPASSO_LABEL_NAME;
    excel.getCell(11).value = CAPASSO_LIBRARY_NAME;
    excel.getCell(16).value = row.copyrightShare;
    excel.getCell(17).value = CAPASSO_ADM_TERRITORY_LABEL;
  }
  excel.commit();
}

async function fillCapassoWorkbook(
  trackIds: string[],
  profile: CapassoProProfile,
  fileName: string,
): Promise<{ buffer: ExcelJS.Buffer; fileName: string }> {
  if (!trackIds.length) throw new Error("No tracks to export");
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error("Capasso production-music template missing — place file in data/templates/");
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(TEMPLATE_PATH);
  const sheet = workbook.getWorksheet("SHEET") || workbook.worksheets[0];
  if (!sheet) throw new Error("No worksheet found in Capasso production-music template");

  const trackRows = getTracksByIds(trackIds);
  const byId = new Map(trackRows.map((t) => [t.id, t]));
  const ordered = attachSamroComposerSlots(
    trackIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((t) => toTrackListItem(t!)),
    getSamroProProfileFromSiteSettings(),
  );

  let rowIndex = DATA_START_ROW;
  for (const track of ordered) {
    const readiness = assessCapassoReadiness(track, profile);
    if (!readiness.ready) {
      throw new Error(`Track ${track.id} is incomplete: ${readiness.missing.join(", ")}`);
    }
    const rows = capassoSheetRows(track.id, track.duration, readiness, profile);
    for (const row of rows) {
      writeCapassoRow(sheet, rowIndex, row, profile);
      rowIndex += 1;
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return { buffer, fileName };
}

/**
 * Fill the Capasso production-music workbook — one primary row per track,
 * plus a sparse extra row for each additional writer on a royalty split.
 */
export async function buildCapassoWorkbookBuffer(
  submissionId: string,
  profile: CapassoProProfile,
): Promise<{ buffer: ExcelJS.Buffer; fileName: string }> {
  const submission = getCapassoSubmission(submissionId);
  if (!submission) throw new Error("Submission not found");
  const fileName =
    submission.fileName ||
    `CAPASSO-SWI-${submission.publisherName.replace(/\s+/g, "-")}.xlsx`;
  return fillCapassoWorkbook(submission.trackIds, profile, fileName);
}

/** Test / one-off export from catalog ids (does not touch submission status). */
export async function buildCapassoWorkbookForTrackIds(
  trackIds: string[],
  profile: CapassoProProfile,
  fileName = "CAPASSO-TEST-production-music.xlsx",
): Promise<{ buffer: ExcelJS.Buffer; fileName: string }> {
  return fillCapassoWorkbook(trackIds, profile, fileName);
}
