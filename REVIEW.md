# Release review · 1.6.0

## Why the implementation changed

In a live 18-column test, native Baserow paste handled linked rows and computed columns but cleared an emoji single select. Supplying typed select and rich-text cells alongside plain strings for everything else corrected the paste. The working test script was promoted to 1.6.0 with only its version metadata changed.

The userscript no longer observes copies, performs linked-record searches, caches row IDs, waits for requests or dispatches synthetic paste events. A change of selection cannot redirect a delayed script write because there is no queued paste. Baserow still owns its normal save lifecycle.

## Boundaries

- The userscript checks the active grid, selection, field mapping and clipboard shape. Unknown select labels and conflicting HTML values stop the handled paste.
- Computed columns occupy their original positions. Linked records go through Baserow's text conversion. Server validation, relationship resolution and link ordering are outside the userscript's control.
- The clipboard restoration timer checks for an intervening change. Storage is shared across tabs and restoration is best effort.
- The automated tests run the actual userscript with a simulated DOM and Vuex store. They verify the outgoing matrix and cancellations. They cannot verify the browser HTML parser, event ordering or persisted server values.

## Manual release checklist

Use disposable rows. Record the browser, extension and Baserow version or test date.

1. Enable one script, reload and run the README sample from Sheets and Excel. Repeat with two native web links where supported. Check both destinations after refresh.
2. Include a read-only primary formula, an emoji single select, two linked fields, a date, a lookup and checkboxes. Paste a whole rectangle once. Verify calculated cells, saved labels and relationship order. Try a linked name absent from any previous Baserow copy.
3. Test quoted commas and escaped quotes in multiple selects. Repeat with a missing option on the final row. Confirm cancellation leaves earlier rows unchanged.
4. Hide an unrelated field, reorder columns, then paste at an offset. Switch to another table without reloading. Verify the option IDs belong to the new table.
5. Try native Baserow copies, text editors, rapid successive pastes and a linked-only range. Check that the temporary cache is restored without overwriting a subsequent copy.
6. Compare with the script disabled after reloading. Report only synthetic examples and omit raw clipboard data.
