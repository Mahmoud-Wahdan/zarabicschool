import { getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import PageHeader from "../../../_components/ui/page-header";
import { requireRoles } from "../../../../lib/dal";
import { listDirectoryUsers } from "../../../../lib/users/directory";
import { getShowGroupScheduling } from "../../../../lib/sessions/group-scheduling";
import GroupSchedulingSetting from "./group-scheduling-setting";
import PrivilegedUsersPanel from "./privileged-users-panel";

export default async function UserSettingsPage() {
  const user = await requireRoles(["ADMIN", "SUPERVISOR"]);
  const t = await getTranslations("privilegedUsers");
  const [rows, showGroupScheduling] = await Promise.all([
    listDirectoryUsers(user),
    user.role === "ADMIN" ? getShowGroupScheduling(user.academyId) : null,
  ]);
  const users = rows.map(({ dateOfBirth, ...account }) => ({
    ...account,
    dateOfBirth: dateOfBirth?.toISOString().slice(0, 10) ?? null,
  }));

  return (
    <DashboardShell role={user.role} userName={user.displayName}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {showGroupScheduling !== null ? <GroupSchedulingSetting initialEnabled={showGroupScheduling} /> : null}
      <PrivilegedUsersPanel initialUsers={users} currentUserId={user.id} isAdmin={user.role === "ADMIN"} />
    </DashboardShell>
  );
}
