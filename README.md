# userscript-baserow-paste

Paste a spreadsheet range into a Baserow grid with single-select and multiple-select columns. This unofficial userscript matches labels to existing options and preserves web links in rich long text. It works across tables without a list of field IDs or an API token.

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

Use plain labels without extra quoting. Matching is case-sensitive and ignores surrounding whitespace in the input. For multiple selects, separate labels with ASCII commas. The script never creates options. If a label is missing or ambiguous, the error identifies the spreadsheet row relative to the copied range, starting at 1.

## What works

| Source | Behaviour |
| --- | --- |
| Google Sheets | Reads text and spreadsheet HTML. Converts HTTP(S) links, including multiple links in one rich cell, to Markdown. Literal Markdown also works. |
| Excel | Uses the tab-separated text for values. Reads HTML links when available. Keep multiple links as literal Markdown for a reliable round trip. |
| Plain TSV | Tries tab-separated or multi-row text even if the browser omits the source application. Quoted tabs, line breaks and doubled quotes are supported. |
| Baserow | Gives a matching native rich clipboard entry priority for unmarked pastes. Other applications can produce identical text, so source detection is heuristic. |

The script targets grid views on **baserow.io**. It resolves the starting column and visible order on every paste. For self-hosting, change the metadata `@match` to your exact HTTPS origin and grant the extension access. The instance must expose the same table URL pattern and frontend internals. Self-hosting is unverified.

The workaround handles ranges containing a select or long-text field. They may also include single-line text and numbers. It leaves ranges containing only ordinary text and numbers to Baserow. Numbers retain clipboard formatting and Baserow handles conversion. Check decimals and dates separately. Dates, linked rows, formulas, files and other unsupported field types in a handled range cause cancellation.

## Limits and recovery

- Use a rectangular range and one destination cell. Merged HTML cells, inconsistent dimensions, out-of-bounds columns and unknown or repeated options cancel the intercepted paste. Plain text cannot identify merged cells.
- Commas within multiple-select option names are ambiguous. The script rejects comma-separated input if that field has any comma-containing option. Whitespace-only select input also cancels.
- Rich text support focuses on links. Fonts, colours, images and other formatting are not mapped. Avoid mixing literal Markdown links and native hyperlinks in one cell. Plain text cannot recover missing URL destinations.
- Plain TSV from another app can trigger the script. Single plain-text cells without a spreadsheet marker normally pass through. If the script does not run, Baserow's own paste behaviour applies and can clear select values.
- If a paste fails, stop and check the destination before retrying. Confirm the selected cell, column order, pre-existing labels and extension permissions. Reload after switching versions. If the script reports stale table data, wait for loading to finish.
- Very large ranges can hit browser storage limits. Try smaller batches. Baserow may still reject or partially apply a paste after the script accepts it.

## How it works and what it stores

The original symptom was a mixed paste that populated text fields but cleared existing selects. See the [Google Sheets report](https://community.baserow.io/t/issue-with-pasting-data-into-single-select-field-in-baserow/10126), [Excel discussion](https://community.baserow.io/t/cant-paste-into-single-select-column/10672) and [Baserow issue 3733](https://gitlab.com/baserow/baserow/-/issues/3733).

On a paste event, the script reads the spreadsheet clipboard and the active grid's Vuex state. It prepares the typed values Baserow normally creates for an internal copy. It writes the original clipboard text and a typed matrix into `localStorage["baserow.clipboardData"]`, then lets Baserow handle the paste and save it normally. It does not change your system clipboard or issue network requests.

**Privacy and timing:** local storage is shared across tabs and scripts on the same origin. Version 1.3 schedules restoration of the previous entry after one second and checks for changes first. A closed tab, interrupted timer or browser error can leave pasted content in storage. Avoid simultaneous pastes in multiple tabs. The script depends on private Vuex getters, event timing and the clipboard schema. A Baserow update may break it.

## Verification and contributions

An earlier version worked in a live Google Sheets → Baserow session using Violentmonkey. Version 1.3 has been tested against clipboard samples and a simulated grid. Live verification of this release, including Excel, is still needed.

Run the suite with Node.js 22 or 24 from the project root. No package installation is needed.

```sh
node --check Sheets-to-Baserow.user.js
node --test
```

The tests run the distributed userscript in a simulated page with synthetic cells. They do not exercise a browser's HTML parser or Baserow's final write. See [the review and manual test plan](REVIEW.md) before releasing changes.

For bug reports, include your browser, userscript manager, source application, field types, a small fictional example and expected versus actual results. **Do not attach raw clipboard dumps**. They can expose private spreadsheet content, file paths, URLs and workbook metadata.

## Licence

[MIT](LICENSE). This community project is independent of Baserow.
