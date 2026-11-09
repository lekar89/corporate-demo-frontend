export type Employee = {
  id: string;
  surname: string;
  initials: string;
};

export type Verification = {
  verification_id: string;
  qr_payload: string;
  qr_expires_at: string;
  attempt_expires_at: string;
};

export type CheckStatus = "pending" | "failed" | "expired" | "verified";

export type Profile = {
  full_name: string;
  position: string;
  department: string;
  email: string;
  phone: string;
  internal_note: string;
};

type ApiErrorBody = { detail?: string };

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail: string | undefined;
    try {
      detail = ((await response.json()) as ApiErrorBody).detail;
    } catch {
      // A network or proxy error may not have a JSON body.
    }
    if (response.status === 401) throw new Error("Тестову сесію завершено. Відкрийте деталі ще раз.");
    if (response.status === 503) throw new Error("Сервіс перевірки зараз недоступний. Спробуйте пізніше.");
    throw new Error(detail || `Запит не виконано (${response.status}).`);
  }
  return (await response.json()) as T;
}

async function get<T>(path: string): Promise<T> {
  return readResponse<T>(await fetch(path, { credentials: "same-origin" }));
}

async function post<T>(path: string, data?: object): Promise<T> {
  return readResponse<T>(
    await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: data ? { "Content-Type": "application/json" } : undefined,
      body: data ? JSON.stringify(data) : undefined,
    }),
  );
}

export async function getEmployees(): Promise<Employee[]> {
  const result = await get<{ employees: Employee[] }>("/api/employees");
  return result.employees;
}

export async function startSession(employeeId: string): Promise<void> {
  await post("/api/sessions", { employee_id: employeeId });
}

export async function hasVerifiedSession(): Promise<boolean> {
  const response = await fetch("/api/sessions/current", { credentials: "same-origin" });
  if (response.status === 401) return false;
  const session = await readResponse<{ status: "verified" | "verification_required" }>(response);
  return session.status === "verified";
}

export async function endSession(): Promise<void> {
  const response = await fetch("/api/sessions/current", {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("Не вдалося завершити тестову сесію. Спробуйте ще раз.");
}

export function createVerification(employeeId: string): Promise<Verification> {
  return post(`/api/employees/${encodeURIComponent(employeeId)}/verifications`);
}

export async function checkVerification(verificationId: string): Promise<CheckStatus> {
  const result = await get<{ status: CheckStatus }>(
    `/api/verifications/${encodeURIComponent(verificationId)}/status`,
  );
  return result.status;
}

export function getProfile(employeeId: string): Promise<Profile> {
  return get(`/api/employees/${encodeURIComponent(employeeId)}/profile`);
}
