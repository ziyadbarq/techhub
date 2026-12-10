/** Where a user's avatar of one size lives in the bucket. */
export function avatarKey(userId: string, size: number): string {
  return `avatars/${userId}/${size}.webp`;
}
