# Arcivo sync review

## Recommended next steps

1. **Make the entire archive searchable.** The API defaults to 200 saves in `resources.service.ts`. The web client fetches a single page in `lib/resources.ts`, and Finder excludes search hits outside that page. Add cursor pagination, server-side location filters and totals, and fetching by ID for opening older hits. Test with 201 saves and confirm the oldest item opens through search and its collection.
2. **Reconcile edits across tabs.** Desktop currently merges new saves on focus. Send change notifications between tabs and revalidate changed records on focus. Protect unsaved drafts and warn about conflicting edits. Test by editing a favorite in one tab and deleting a different save in another.
3. **Keep sync tests in CI.** Cover the cases below with component tests and add a browser test using two windows. Include slow and failed requests.
4. **Make deletion recoverable.** Add a Trash view with restore for notes and saves. Preserve links, tags and collection membership when possible. Explain what happens if a parent folder has disappeared.
5. **Reduce duplicate saves.** Show the existing save and its folder when a pasted URL matches. Offer to edit it, add it to another collection or keep a separate copy.

## Regression checklist

- Keep Finder open while creating, editing and deleting a standalone note. Search its body in Spotlight and open the exact note.
- Open Recent with saves from yesterday and eight days ago. Only yesterday's save should appear. Compare the Finder and desktop counts.
- Rename a selected tag and then delete it. The filter should follow the rename and clear on deletion.
- Delete a folder and a collection with Finder windows open, including a minimized window. Both should return to All Saves.
- Enter a URL and note, then refresh the folder list. Verify both fields survive and check the destination before submitting.
- Fail a collection removal while other additions succeed. Only the failed removal should revert.
- Save a link with a note from the extension. Return to the desktop and check the link and note without reloading.

