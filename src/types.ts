export type RotationMethod = 'Fixed' | 'Random' | 'Bid' | 'EmergencyFirst';
export type Frequency = 'Weekly' | 'Monthly';
export type AuthStep = 'Login' | 'OTP' | 'Onboarding' | 'JoinGroup' | 'Authenticated';
export type GroupRole = 'Owner' | 'Admin' | 'Treasurer' | 'Member';
export type MembershipState = 'Invited' | 'Pending' | 'Approved' | 'Denied' | 'Blocked' | 'Frozen' | 'Exited' | 'Completed';
export type GroupType = 'Community' | 'Workplace' | 'Family' | 'Corporate';
export type ContributionStatus = 'Due' | 'Submitted' | 'UnderReview' | 'Approved' | 'Rejected' | 'Late' | 'Missed';
export type PayoutStatus = 'Scheduled' | 'Eligible' | 'Processing' | 'Paid' | 'Delayed' | 'Disputed' | 'Cancelled';

export interface User {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  rating: number;
  position: number;
  status: 'active' | 'pending' | 'onboarding';
  isNewUser: boolean;
  kycStatus?: 'None' | 'Pending' | 'Verified';
  nationalId?: string;
}

export interface Vote {
  id: string;
  type: 'ContributionAdjustment' | 'EmergencySkip' | 'RuleChange' | 'RemoveMember' | 'ReplaceMember';
  title: string;
  description: string;
  proposerId: string;
  status: 'Active' | 'Passed' | 'Rejected';
  yesVotes: number;
  noVotes: number;
  totalMembers: number;
  deadline: string;
  metadata?: Record<string, unknown>;
}

export interface GroupHealth {
  paymentPunctuality: number;
  memberStability: number;
  rotationReliability: number;
  historicalCompletionRate: number;
  overallScore: number;
  disputeCount?: number;
  payoutDelayCount?: number;
  activeMemberRatio?: number;
}

export interface Constitution {
  latePaymentRule: string;
  gracePeriod: string;
  penaltyRule: string;
  replacementRule: string;
  withdrawalPolicy: string;
  visibilityRule?: string;
  approvalRule?: string;
  payoutConfirmationRule?: string;
  securityDepositRule?: string;
}

export interface DisputeComment {
  id: string;
  authorId: string;
  text: string;
  timestamp: string;
}

export interface Dispute {
  id: string;
  groupId: string;
  transactionId?: string;
  title: string;
  description: string;
  status: 'Open' | 'Resolved' | 'Archived';
  adminNotes?: string;
  voteResult?: string;
  timestamp: string;
  comments?: DisputeComment[];
}

export interface GovernanceLog {
  id: string;
  action: string;
  actorId: string;
  targetId?: string;
  reason?: string;
  timestamp: string;
}

export interface Notification {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  message: string;
  timestamp: string;
  isRead: boolean;
}

export interface Bid {
  id: string;
  memberId: string;
  amount: number;
  percentage: number;
  timestamp: string;
}

export interface Reputation {
  ekubsCompleted: number;
  onTimeRate: number;
  activeGroups: number;
  totalVolume: number;
  latePaymentsCount: number;
  approvalsReceived?: number;
  disputesInvolved?: number;
  reliabilityScore?: number;
}

export interface Member {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  position: number;
  contributionBase: number;
  totalContributed: number;
  status: 'paid' | 'pending' | 'late';
  joinDate: string;
  penaltyBalance?: number;
  verificationLevel: 'Basic' | 'KYC' | 'Verified';
  rating: number;
  isFrozen?: boolean;
  freezeReason?: string;
  role: GroupRole;
  membershipState?: MembershipState;
  reputation?: Reputation;
  isFlagged?: boolean;
  securityDepositPaid?: boolean;
}

export interface ContributionRecord {
  id: string;
  memberId: string;
  dueDate: string;
  amount: number;
  status: ContributionStatus;
  referenceId: string;
  note?: string;
}

export interface PayoutCycle {
  id: string;
  memberId: string;
  date: string;
  amount: number;
  incentive: number;
  status: PayoutStatus;
}

export interface Transaction {
  id: string;
  date: string;
  type: 'Deposit' | 'Incentive' | 'Payout' | 'Penalty' | 'Adjustment';
  amount: number;
  status: 'Completed' | 'Pending' | 'Failed';
  referenceId: string;
  proofUrl?: string;
  description?: string;
}

export interface PoolStats {
  totalPool: number;
  inflow24h: number;
  activeMembers: number;
  nextPayoutDate: string;
  growth: number;
  rotationRatio: number;
  stabilityIndex: number;
  expectedContributionsRemaining: number;
  membersPaid: number;
  membersPending: number;
  cycleCompletion: number;
  defaultRisk: 'Low' | 'Moderate' | 'High';
}

export interface JoinRequest {
  id: string;
  groupId: string;
  userId: string;
  userName: string;
  userPhone?: string;
  userPhoto?: string;
  isPhoneVerified: boolean;
  reliability: {
    onTimeRate: number;
    completedCycles: number;
    reliabilityScore?: number;
  };
  message?: string;
  status: 'Pending' | 'Approved' | 'Denied' | 'Blocked';
  membershipState?: MembershipState;
  timestamp: string;
}

export interface EkubGroup {
  id: string;
  name: string;
  contributionAmount: number;
  frequency: Frequency;
  totalMembers: number;
  rotationMethod: RotationMethod;
  membersCount: number;
  status: 'Active' | 'Draft' | 'Pending';
  createdAt: string;
  type?: GroupType;
  admissionMode?: 'Invite-only' | 'Approval required';
  isWorkplace?: boolean;
  companyName?: string;
  currentBid?: number;
  constitution?: Constitution;
  activeVotes?: Vote[];
  health?: GroupHealth;
  governanceLog?: GovernanceLog[];
  disputes?: Dispute[];
  securityDepositAmount?: number;
  securityDepositPool?: number;
}
