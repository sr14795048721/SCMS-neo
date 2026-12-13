export type ManagerActivityItem = {
  id: number;
  clubId: number;
  clubName: string;
  title: string;
  description: string;
  location: string;
  startTime: string | null;
  endTime: string | null;
  capacity: number;
  status: string;
  activityType: "NORMAL" | "ATTENDANCE";
  registrationApprovalRequired: boolean;
  attendanceScoreRuleId: number | null;
  completionScoreRuleId: number | null;
  attendanceScope: "SELF" | "CLUB_OPEN" | "PUBLIC";
  recurringType: "NONE" | "WEEKLY" | "MONTHLY";
  recurringDays: number[];
  registrationCount: number;
  createdAt: string | null;
  updatedAt: string | null;
};

export type ManagerActivityMutationPayload = {
  clubId: number;
  title: string;
  description: string;
  location: string;
  startTime: string;
  endTime: string;
  capacity: number;
  activityType: "NORMAL" | "ATTENDANCE";
  registrationApprovalRequired: boolean;
  attendanceScoreRuleId: number | null;
  completionScoreRuleId: number | null;
  attendanceScope: "SELF" | "CLUB_OPEN" | "PUBLIC";
  recurringType: "NONE" | "WEEKLY" | "MONTHLY";
  recurringDays: number[];
};
