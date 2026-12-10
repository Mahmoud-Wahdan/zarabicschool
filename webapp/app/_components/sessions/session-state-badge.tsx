import type { TeacherSessionState } from "../../../lib/sessions/session-state";
import type { IconName } from "../ui/icon";
import StatusBadge, { type BadgeTone } from "../ui/status-badge";

const LOOK: Record<TeacherSessionState, { tone: BadgeTone; icon: IconName }> = {
  upcoming: { tone: "info", icon: "schedule" },
  joinable: { tone: "live", icon: "videocam" },
  live: { tone: "live", icon: "videocam" },
  needsReport: { tone: "pending", icon: "edit_note" },
  submitted: { tone: "info", icon: "hourglass_top" },
  done: { tone: "success", icon: "check_circle" },
  missed: { tone: "danger", icon: "event_busy" },
  cancelled: { tone: "neutral", icon: "cancel" },
};

/** The teacher's session state as a chip with a word and an icon, never colour alone (audit T-011, T-120). */
export default function SessionStateBadge({ state, label }: { state: TeacherSessionState; label: string }) {
  const look = LOOK[state];
  return <StatusBadge tone={look.tone} icon={look.icon} pulse={state === "live"}>{label}</StatusBadge>;
}
