// Track B owns this file. Background function (up to 15 min): matches "found" requests.
// Called at /.netlify/functions/match-background.

// To build (Track B): for each request with status "found", matchRequest (match.mts) against all
// businesses, draftReply (draft.mts) for each match, save with status "matched" (or "skipped"),
// then alertOwner (notify.mts) for each business that got a match.
export default async () => {
  console.log("match-background: not built yet");
};
