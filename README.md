# userscript-baserow-paste

Paste a spreadsheet range into a Baserow grid with single-select and multiple-select columns. This unofficial userscript matches labels to existing options and preserves web links in rich long text. It works across tables without a list of field IDs or a separately configured API token.

**Version 1.6.0 uses one ordinary paste.** Baserow resolves linked records. The script makes no API calls, keeps no linked-record cache and never replays a paste.

**Try it on empty rows first.** A successful paste overwrites destination cells. An empty source cell clears the corresponding value, including a select field. The script does not back up your data.

## Install or upgrade with Tampermonkey or Violentmonkey

The installed script still appears as **Sheets to Baserow – selects and links** to keep upgrades compatible. Tampermonkey has not yet been tested live.

1. Open [Sheets-to-Baserow.user.js](Sheets-to-Baserow.user.js) on GitHub and click **Raw**. If your userscript manager offers to install or update it, review the script and accept.
2. Alternatively, copy the complete file into your userscript manager’s editor and save it. For an upgrade, replace the contents of the existing entry. Keep only one copy enabled.
3. Check that your browser allows the extension to run userscripts on `https://baserow.io`. Reload any open Baserow tabs.

No build step, dependencies, API credentials or external services are required. Installation from a local file requires manual updates. To disable the workaround, turn it off in the extension and reload Baserow.

## Try a paste

Create four consecutive visible columns in a disposable grid. Pre-create the select options with the spelling shown below.

| Column | Baserow type | Options |
| --- | --- | --- |
| Name | Single line text | |
| Status | Single select | Ready, Draft |
| Cities | Multiple select | 東京, 大阪 |
| Notes | Long text with rich text enabled | |

Paste this tab-separated sample into cell A1 in Google Sheets or Excel.

```tsv
Walk	Ready	東京,大阪	[Map](https://example.org/map) and [Route](https://example.org/route)
Ride	Draft	大阪	Evening
```

Copy A1:D2. In Baserow, **single-click the first empty Name cell** and paste normally. Leave the cell editor closed. Check that the first row has two city tags and two working links. Try copying only B1:C2 and pasting into a fresh Status cell to check the column offset.

### Labels containing commas or quotes

For single-select fields, enter the exact option name, including any comma. For multiple-select fields, separate labels with ASCII commas. Put double quotes around a label containing a comma or double quote. Double each literal quote inside a quoted label. Matching is case-sensitive. Spaces around separators are ignored.

| Spreadsheet cell contents | Result |
| --- | --- |
| `Tokyo,"Osaka, Japan",京都` | Three labels, including `Osaka, Japan` |
| `"A ""live"" show",B` | Two labels, including `A "live" show` |
| `東京、大阪,京都` | Two labels. Japanese 、 stays inside the first label. |

Enter the examples directly in a spreadsheet cell. The spreadsheet handles the outer layer of TSV escaping when copying a range. For example, the first cell may appear as `"Tokyo,""Osaka, Japan"",京都"` in a clipboard dump. Do not add that outer layer yourself.

The script never creates options. If a label is missing or ambiguous, the error identifies the spreadsheet row relative to the copied range, starting at 1.

Matching uses the exact Unicode sequence after trimming unquoted labels. Visually similar emoji may differ. Unknown, ambiguous or repeated select options cancel the paste before the script writes to the clipboard cache. The script never creates options.

## Field handling

| Destination | Behaviour |
| --- | --- |
| Single select, multiple select | Resolve labels to typed options using the current field definitions. Blank cells clear the selection. |
| Rich long text | Convert HTML web links to Markdown and retain literal Markdown. Several links per cell are supported. |
| Link to table | Pass the cell text through to Baserow, including the list's internal quoting. Baserow resolves the relationships. |
| Formula, lookup and other read-only fields | Preserve the column position. Baserow decides which cells to skip or recalculate. |
| Other fields | Leave interpretation of the text to Baserow, including dates, numbers and checkboxes. |

**Keep every visible column represented in the copied rectangle**, including read-only columns. A range can start on a formula. Select the top-left destination cell once. Do not select a range or enter edit mode.

For linked records use the same text you would paste directly into Baserow. No initial Baserow copy is required. The script does not check for missing or duplicate linked names, enforce view membership or control link order. Verify important relationships after saving. A blank linked cell may clear relationships.

## Compatibility and troubleshooting

- Google Sheets provides an HTML table and plain text. Excel may provide plain text alone. Keep literal Markdown when the source application cannot preserve multiple hyperlink destinations.
- The script handles rectangular ranges. It checks for mismatched dimensions and rejects merged HTML cells. Plain text cannot identify merges. Tabular text from other applications may also trigger it.
- Only HTTP and HTTPS links are converted. Fonts, colours and embedded media are outside scope. Avoid mixing Markdown links with native links in one cell.
- If select values disappear, confirm the extension and the script are enabled, then reload the Baserow tab. Check spelling, emoji variation selectors and visible column order. Try a small range in empty rows.
- The default site is `https://baserow.io`. For a self-hosted instance, change the userscript's `@match` to the exact HTTPS origin and grant access. This requires compatible grid routes and frontend internals and has not been verified.
- Baserow handles the actual write. The script cannot guarantee an atomic update or recover overwritten data.

## How it works

On paste, the script reads the current visible field order and selection from Baserow's Vuex store. It builds a typed clipboard matrix for writable selects and rich long text, with plain strings in all other positions. It leaves the original clipboard text intact. If no field needs conversion, it skips writing the matrix.

The normal Baserow paste handler reads the temporary matrix from `localStorage["baserow.clipboardData"]`. The script schedules restoration of the previous entry after one second and checks that the value has not changed first. This cleanup timer never triggers a paste or a database write.

**Privacy:** Local storage is shared across tabs on the same origin. Closing a tab or interrupting cleanup can leave pasted data there. Avoid simultaneous pastes across tabs. The script does not change your system clipboard, read credentials or make network requests. Baserow itself communicates with its server as usual.

The workaround depends on private frontend internals and may need updating after Baserow releases. Background discussions include the [Google Sheets report](https://community.baserow.io/t/issue-with-pasting-data-into-single-select-field-in-baserow/10126), [Excel report](https://community.baserow.io/t/cant-paste-into-single-select-column/10672) and [issue 3733](https://gitlab.com/baserow/baserow/-/issues/3733).

## Testing and contributions

The simplified script was verified in a live Google Sheets to Baserow paste with Violentmonkey across 18 columns, including a read-only primary formula, an emoji single select and linked records. Excel clipboard samples have been tested in simulation. Live Excel and Tampermonkey testing remain open.

Run from the repository root with Node.js 22 or 24. No package installation is needed.

```sh
node --check Sheets-to-Baserow.user.js
node --test
```

The tests use a simulated grid and synthetic cells. See [REVIEW.md](REVIEW.md) for the browser checklist. For bug reports, include a fictional example, field types and order, browser, userscript manager, and expected versus actual results. Keep raw clipboard dumps private because they may contain file paths, URLs and workbook metadata.

## Licence

[MIT](LICENSE). This community project is independent of Baserow.
