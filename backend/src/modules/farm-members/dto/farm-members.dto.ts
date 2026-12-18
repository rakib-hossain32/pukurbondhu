export interface MemberPondScopeDto {
  id?: string;
  memberId?: string;
  pondId: string;
}

export interface FarmMemberDto {
  id: string;
  farmId: string;
  userId: string | null;
  nameBn: string;
  phone: string;
  role: string;
  inviteStatus: string;
  status: string;
  invitedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
  pondScopes: Array<{ pondId: string }>;
}
