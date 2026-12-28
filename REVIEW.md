# Review of 1.2.0 and changes in 1.3.0

The review covered the event handler, field mapping, value conversion and clipboard lifecycle. The release keeps the original userscript identity so installed copies can be upgraded in place.

| Finding | Change | Remaining risk |
| --- | --- | --- |
| Sheets compared the HTML matrix to itself. A shape mismatch could map data to the wrong field. | Parse TSV independently for every source. Compare dimensions and check select labels against HTML before writing. | Some unusual clipboard quoting or layout whitespace can trigger a conservative rejection. |
| Repeating identical unmarked text could reuse the script's option IDs from a different table. | Mark generated entries and resolve them again for every handled paste. | Genuine native clipboard entries with identical text still take priority for unmarked sources. |
| Clipboard text and rich values stayed in origin storage indefinitely. | Schedule cleanup after one second. Check the unique payload before restoring the earlier value. Remove field-name logging. | Cleanup is best effort. Concurrent tabs and delayed event handlers remain timing-sensitive. |
| Whitespace could silently clear a select, and duplicate tags could reach Baserow. | Reject whitespace-only labels and duplicate IDs. Empty cells still intentionally clear values. | Users must check the destination and any intended blanks. |
| Link conversion could use HTML that disagreed with displayed text. | Compare linked text before conversion and reject non-web targets or unsafe URL delimiters. Keep literal Markdown as supplied. | This is a link converter, not a Markdown sanitizer. Review untrusted content. |

## Manual release checks

Use a disposable table. Record the browser, extension and Baserow version or date of the hosted test.

1. Run the README example from Sheets, with Markdown and again with two native links. Check labels, URLs, punctuation and Japanese text.
2. Repeat from desktop Excel using literal Markdown. Confirm there is no extra row, then try quoted multiline notes, an empty final cell and a numeric field.
3. Change the last row to an unknown status. Check for a cancellation message and verify **all** original cells remain unchanged.
4. Reorder visible fields, hide an unrelated column and paste into a non-first column. Change tables without reloading and reuse the same labels with different option IDs.
5. Copy internally in Baserow, paste into a grid and paste into an editor. Check the ordinary workflows still work. Try rapid repeated pastes, then check cleanup after the delay.
6. Disable the script and reload to isolate native behaviour. Retest after Baserow updates. If a case fails, use fictional data for a reproducible report.
