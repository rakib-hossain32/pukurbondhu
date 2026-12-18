export interface AdminSupportTicketMessageDto {
  id: string;
  ticketId: string;
  senderType: string;
  senderAdminId: string | null;
  senderUserId: string | null;
  body: string;
  isInternalNote: boolean;
  createdAt: Date;
}

export interface AdminSupportTicketDto {
  id: string;
  ticketNumber: string;
  userId: string | null;
  farmId: string | null;
  assignedAdminId: string | null;
  subject: string;
  category: string;
  channel: string;
  priority: string;
  status: string;
  csatScore: number | null;
  firstRepliedAt: Date | null;
  resolvedAt: Date | null;
  slaDueAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  user?: { id: string; displayNameBn: string; maskedPhone: string | null } | null;
  farm?: { id: string; nameBn: string; districtBn: string } | null;
  assignedAdmin?: { id: string; displayName: string } | null;
  messages?: AdminSupportTicketMessageDto[];
}
