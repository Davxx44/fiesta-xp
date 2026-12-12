export type ActionType = "cerveza" | "chupito" | "cubata" | "lio" | "mvp";
export type ClaimStatus = "approved" | "pending" | "rejected";
export type VoteChoice = "favor" | "contra";
export type RankTier = "stone" | "magenta" | "acid" | "gold";

export type UserRecord = {
  id: string;
  username: string;
  usernameKey: string;
  passwordHash: string;
  avatarUrl: string | null;
  avatarPath: string | null;
  createdAt: string;
  admin?: boolean;
  relationship: { partnerId: string; startedAt: string } | null;
};

export type ClaimRecord = {
  id: string;
  userId: string;
  type: ActionType;
  quantity: number;
  photoUrls: string[];
  photoPaths: string[];
  xpAwarded: number;
  status: ClaimStatus;
  createdAt: string;
  resolvedAt: string | null;
};

export type VoteRecord = {
  claimId: string;
  voterId: string;
  choice: VoteChoice;
  createdAt: string;
};

export type RankInfo = {
  id: string;
  name: string;
  minXp: number;
  tier: RankTier;
  blurb: string;
};

export type PublicUser = {
  id: string;
  username: string;
  avatarUrl: string | null;
  admin: boolean;
  xp: number;
  level: number;
  rank: RankInfo;
  nextRank: Pick<RankInfo, "id" | "name" | "minXp"> | null;
  progress: number;
  xpToNext: number | null;
  relationship: {
    partnerId: string;
    partnerName: string;
    startedAt: string;
    weeks: number;
    bonusXp: number;
  } | null;
  stats: Record<ActionType, number>;
};

export type VoteView = {
  favor: number;
  contra: number;
  eligible: number;
  threshold: number | null;
  myVote: VoteChoice | null;
  closesAt: string;
  canVote: boolean;
};

export type FeedItem = {
  id: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  type: ActionType;
  quantity: number;
  photoUrls: string[];
  status: ClaimStatus;
  xpAwarded: number;
  createdAt: string;
  sentence: string;
  vote: VoteView | null;
};

export type Peer = {
  id: string;
  username: string;
  avatarUrl: string | null;
  taken: boolean;
};

export type AnnulmentRecord = {
  claimId: string;
  adminId: string;
  reason: string;
  createdAt: string;
};

export type HighlightView = {
  id: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  kind: "image" | "video";
  url: string;
  posterUrl: string | null;
  capturedAt: string;
  nightKey: string;
  nightLabel: string;
  canDelete: boolean;
};

export type NightSummary = {
  nightKey: string;
  label: string;
  count: number;
  covers: string[];
};

export type AdminClaim = {
  id: string;
  userId: string;
  username: string;
  type: ActionType;
  quantity: number;
  status: ClaimStatus;
  xpAwarded: number;
  createdAt: string;
  sentence: string;
  photoUrls: string[];
  annulment: { reason: string; createdAt: string } | null;
};
