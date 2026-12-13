export type ActivityRegistrationStatus = "PENDING" | "REGISTERED" | "REJECTED" | "CANCELED";

export type ActivityRegistrationItem = {
  registrationId: number;
  status: ActivityRegistrationStatus;
  userId: number;
  username: string;
  displayName: string;
  studentNo: string;
  grade: string;
  className: string;
  registeredAt: string | null;
};
