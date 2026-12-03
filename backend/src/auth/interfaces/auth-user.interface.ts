export interface AuthUser {
  sub: string;
  email: string;
  name: string;
  role: 'client' | 'trainer' | 'nutritionist' | 'admin';
}
