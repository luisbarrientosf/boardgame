export interface User {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  createdAt: Date;
}

export const USER_REGISTERED = 'user.registered';
export interface UserRegisteredEvent {
  userId: string;
  username: string;
}
