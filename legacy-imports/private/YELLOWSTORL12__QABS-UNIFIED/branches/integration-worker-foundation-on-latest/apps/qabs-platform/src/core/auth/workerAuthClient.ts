export interface WorkerAuthUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
}
export interface WorkerAuthResponse {
  user?: WorkerAuthUser;
  account?: { status: string };
  emailVerification?: string;
  ok?: boolean;
  message?: string;
  error?: string;
}
const AUTH_ROOT = "/api/v1/auth";

async function post<T extends WorkerAuthResponse>(path: string, body: Record<string,string>): Promise<{ok:boolean;status:number;data:T}> {
  const response = await fetch(`${AUTH_ROOT}${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({})) as T;
  return { ok: response.ok, status: response.status, data };
}
async function get<T extends WorkerAuthResponse>(path: string): Promise<{ok:boolean;status:number;data:T}> {
  const response = await fetch(`${AUTH_ROOT}${path}`, {
    method: "GET",
    credentials: "same-origin",
    headers: { "accept": "application/json" },
  });
  const data = await response.json().catch(() => ({})) as T;
  return { ok: response.ok, status: response.status, data };
}

export const workerAuthClient = {
  login: (email: string,password: string) => post<WorkerAuthResponse>("/login",{email,password}),
  register: (fullName: string,email: string,password: string,companyName: string) =>
    post<WorkerAuthResponse>("/signup",{fullName,email,password,companyName}),
  me: () => get<WorkerAuthResponse>("/me"),
  logout: () => post<WorkerAuthResponse>("/logout",{}),
  resendVerification: (email: string) => post<WorkerAuthResponse>("/verification/resend",{email}),
  requestPasswordReset: (email: string) => post<WorkerAuthResponse>("/password/forgot",{email}),
  verifyEmail: (token: string) => post<WorkerAuthResponse>("/verify-email",{token}),
  resetPassword: (token: string,password: string) => post<WorkerAuthResponse>("/password/reset",{token,password}),
};
