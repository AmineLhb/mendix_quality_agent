// Turns a finding or a release-readiness verdict into a plain-text snapshot,
// then wraps it in Microsoft's documented "Share to Teams" deep link
// (https://teams.microsoft.com/share?msgText=...), which opens Teams with
// that text pre-filled in a NEW chat compose box and lets the person pick
// who/which channel to send it to themselves - no recipient is specified
// here at all. Nothing is ever sent automatically: Teams only pre-fills a
// draft, sending is always a manual click in Teams itself.
//
// Deliberately not a link back into this app - the tool only runs on
// localhost, so a link the recipient could actually open doesn't exist.
// What gets shared is a text snapshot of the finding/verdict at the moment
// of sharing, not a live view.
const TEAMS_MESSAGE_LIMIT = 2000; // generous safety margin under real URL-length limits

function truncate(text, limit = TEAMS_MESSAGE_LIMIT) {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

export function buildFindingShareText(finding) {
  const location = [finding.document, finding.element && finding.element !== "-" ? finding.element : null]
    .filter(Boolean).join(" / ");
  const lines = [
    `Mendix Quality Agent finding: ${finding.code} (${finding.severity})`,
    `${finding.module}${location ? ` - ${location}` : ""}`,
    finding.message || ""
  ];
  return truncate(lines.filter(Boolean).join("\n"));
}

export function buildReadinessShareText(app, readiness) {
  const lines = [
    `Mendix Quality Agent - ${app}`,
    readiness.headline,
    ...(readiness.reasons || []).map((r) => `- ${r}`)
  ];
  return truncate(lines.join("\n"));
}

export function buildTeamsShareLink(text) {
  const params = new URLSearchParams();
  params.set("msgText", text);
  return `https://teams.microsoft.com/share?${params.toString()}`;
}
