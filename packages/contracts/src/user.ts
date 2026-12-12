export interface UserProfile {
  id: string;
  email: string;
  nickname: string;
  emailVerifiedAt: string | null;
  createdAt: string;
}

export interface UserProfileUpdate {
  nickname: string;
}
