# Curiosity (first build)
Run: `python3 -m http.server 8000`, open http://localhost:8000. Deploy the folder to any HTTPS static host; install from the browser menu.
Tests: `node --test`. After editing files, bump CACHE in service-worker.js.

## Import format
Optional TITLE, SUBJECT, DESCRIPTION header, then blocks separated by `---`.
TYPE is QA, TERM (TERM, DEFINITION), CLOZE (TEXT with {{blank}}), FORMULA (FORMULA, MEANING, VARIABLES), LIST or SEQUENCE (Q, A). HINT is optional. Lines without a field name continue the previous field.

## Scheduling
Forgot 1m, Hard 10m, Good 1d, Easy 3d. Later: Hard x1.2, Good x ease (2.3 start), Easy x ease x1.3; max 365d. Early practice does not extend intervals.

## Group 3
- Exam target: min(ceil(unmastered x intensity / days), minutes x 3, unmastered), minus items studied today.
- Estimated strength: 0.9^(time since review / interval). A model, not a measurement.
- Recommendation points are shown beside each item. Weak = 2+ Forgot/Hard in the last 5 ratings.

- Matching misses are stored on the item and count only as confusion evidence.
- Similar terms: 60%+ shared question words, same collection (first 300 term/QA items).
- Cloze suggestions blank the longest 5+ letter word of a 5+ word answer. Saved only on request.

## Settings and backup
Backup v2 holds collections, items (with images), review logs and preferences; v1 files still restore. Restore previews, then merges or replaces in one transaction. An unfinished session is not exported. The daily time limit trims batches and new items; overdue items stay available.

First intervals are editable in Settings. Each collection can be exported; restore it with Merge.
Shortcuts on Study: Space reveal, 1-4 rate, H hint, Esc pause.
An update waits until you press Update now.

## Not built yet
Default study mode, sound, separate subject management, archive/duplicate/move, grid view, bulk editing, tags and notes, cloze retry and per-blank history, images stored as blobs (they are data URLs), insight date filters, bundled Poppins, reminders, install button.
