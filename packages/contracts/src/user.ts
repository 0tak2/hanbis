export interface UserProfile {
  id: string;
  email: string;
  nickname: string;
  createdAt: string;
}

export interface UserProfileUpdate {
  nickname: string;
}
