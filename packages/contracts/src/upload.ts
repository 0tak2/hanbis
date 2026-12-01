export interface PresignInput {
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  size: number;
}

export interface PresignedUpload {
  uploadUrl: string;
  cdnUrl: string;
  headers: Record<string, string>;
  expiresAt: string;
}
