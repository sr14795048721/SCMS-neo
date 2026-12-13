export type AttendanceActivityMember = {
  studentUserId: number;
  displayName: string;
  grade: string;
  className: string;
  checkedIn: boolean;
  currentUser: boolean;
  checkInAt: string | null;
};

export type AttendanceActivity = {
  sessionId: number;
  clubId: number;
  clubName: string;
  title: string;
  status: string;
  attendanceScope: "SELF" | "CLUB_OPEN" | "PUBLIC";
  endsAt: string | null;
  scoreRuleName: string;
  scoreDelta: number;
  totalMembers: number;
  checkedInCount: number;
  currentUserId: number;
  memberOfClub: boolean;
  checkedIn: boolean;
  members: AttendanceActivityMember[];
};
