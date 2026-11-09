import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  checkVerification,
  createVerification,
  endSession,
  getEmployees,
  getProfile,
  hasVerifiedSession,
  startSession,
  type CheckStatus,
  type Employee,
  type Profile,
  type Verification,
} from "./api";

type Page =
  | { kind: "list" }
  | {
      kind: "verification";
      employee: Employee;
      verification: Verification;
      qrImage: string;
      result: Exclude<CheckStatus, "verified"> | null;
    }
  | { kind: "profile"; employee: Employee; profile: Profile };

const messages: Record<Exclude<CheckStatus, "verified">, string> = {
  pending: "Перевірка ще триває. Після завершення натисніть кнопку ще раз.",
  failed: "Перевірка неуспішна. Профіль залишається закритим.",
  expired: "Строк дії QR-коду минув. Створіть новий код.",
};

async function qrImageFor(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 280,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#17304d", light: "#ffffff" },
  });
}

function employeeName(employee: Employee): string {
  return `${employee.surname} ${employee.initials}`;
}

function qrExpiry(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "обмежений час"
    : new Intl.DateTimeFormat("uk-UA", { hour: "2-digit", minute: "2-digit" }).format(date);
}

export default function App() {
  const [page, setPage] = useState<Page>({ kind: "list" });
  const [employees, setEmployees] = useState<Employee[] | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verified, setVerified] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);

  async function loadEmployees() {
    setLoadingList(true);
    setListError("");
    try {
      setEmployees(await getEmployees());
    } catch (cause) {
      setListError(cause instanceof Error ? cause.message : "Не вдалося завантажити список.");
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    void loadEmployees();
    void hasVerifiedSession()
      .then(setVerified)
      .catch(() => setVerified(false))
      .finally(() => setSessionReady(true));
  }, []);

  async function openDetails(employee: Employee) {
    setBusy(true);
    setError("");
    try {
      if (verified) {
        const profile = await getProfile(employee.id);
        setPage({ kind: "profile", employee, profile });
        return;
      }
      await startSession(employee.id);
      const verification = await createVerification(employee.id);
      const qrImage = await qrImageFor(verification.qr_payload);
      setPage({ kind: "verification", employee, verification, qrImage, result: null });
    } catch (cause) {
      if (verified) {
        try {
          setVerified(await hasVerifiedSession());
        } catch {
          // Keep the current state until the service responds again.
        }
      }
      setError(cause instanceof Error ? cause.message : "Не вдалося відкрити деталі.");
    } finally {
      setBusy(false);
    }
  }

  async function renewVerification(current: Extract<Page, { kind: "verification" }>) {
    setBusy(true);
    setError("");
    try {
      const verification = await createVerification(current.employee.id);
      const qrImage = await qrImageFor(verification.qr_payload);
      setPage({ ...current, verification, qrImage, result: null });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося створити новий QR-код.");
    } finally {
      setBusy(false);
    }
  }

  async function checkResult(current: Extract<Page, { kind: "verification" }>) {
    setBusy(true);
    setError("");
    try {
      const status = await checkVerification(current.verification.verification_id);
      if (status === "verified") {
        setVerified(true);
        const profile = await getProfile(current.employee.id);
        setPage({ kind: "profile", employee: current.employee, profile });
      } else {
        setPage({ ...current, result: status });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося перевірити результат.");
    } finally {
      setBusy(false);
    }
  }

  async function backToList() {
    if (verified) {
      setError("");
      setPage({ kind: "list" });
      return;
    }
    setBusy(true);
    setError("");
    try {
      await endSession();
      setPage({ kind: "list" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося завершити сесію.");
    } finally {
      setBusy(false);
    }
  }

  async function finishSession() {
    setBusy(true);
    setError("");
    try {
      await endSession();
      setVerified(false);
      setPage({ kind: "list" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося завершити сесію.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="site-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">ВП</div>
          <div>
            <div className="brand-name">Внутрішній портал</div>
            <div className="brand-subtitle">Корпоративна вебсистема</div>
          </div>
        </div>
        <span className="demo-badge">Демонстраційні дані</span>
      </header>

      <main className="main-content">
        {page.kind === "list" && (
          <section className="panel" aria-labelledby="employees-title">
            <div className="panel-heading">
              <p className="eyebrow">Довідник</p>
              <h1 id="employees-title">Співробітники</h1>
              <p className="muted">Оберіть профіль для перегляду. Особу відвідувача підтвердить мобільний застосунок.</p>
            </div>

            {verified && (
              <div className="alert alert-info" role="status">
                Особу підтверджено. Можна переглядати всі профілі.
              </div>
            )}
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            {listError && (
              <div className="empty-state" role="alert">
                <p>{listError}</p>
                <button className="button button-secondary" onClick={() => void loadEmployees()}>
                  Спробувати ще раз
                </button>
              </div>
            )}
            {loadingList && <p className="loading-text" role="status">Завантаження списку…</p>}
            {!loadingList && !listError && employees?.length === 0 && (
              <p className="loading-text">Список співробітників порожній.</p>
            )}
            {!loadingList && !listError && employees && employees.length > 0 && (
              <div className="employee-list">
                {employees.map((employee) => (
                  <div className="employee-row" key={employee.id}>
                    <div className="person">
                      <span className="avatar" aria-hidden="true">{employee.surname[0]}</span>
                      <div>
                        <div className="person-name">{employeeName(employee)}</div>
                        <div className="person-caption">Співробітник</div>
                      </div>
                    </div>
                    <button
                      className="button button-secondary"
                      disabled={busy || !sessionReady}
                      onClick={() => void openDetails(employee)}
                    >
                      {busy || !sessionReady ? "Зачекайте…" : "Деталі"}
                    </button>
                  </div>
                ))}
              </div>
            )}
            {verified && (
              <button className="button button-text" disabled={busy} onClick={() => void finishSession()}>
                Завершити сесію
              </button>
            )}
          </section>
        )}

        {page.kind === "verification" && (
          <section className="panel verification-panel" aria-labelledby="verification-title">
            <button className="back-link" disabled={busy} onClick={() => void backToList()}>
              <span aria-hidden="true">←</span> До списку
            </button>
            <div className="panel-heading">
              <p className="eyebrow">Доступ до профілю</p>
              <h1 id="verification-title">Підтвердіть особу</h1>
              <p className="muted">Профіль: {employeeName(page.employee)}. Відскануйте QR власним прив’язаним телефоном.</p>
            </div>

            <div className="qr-card">
              <img className="qr-image" src={page.qrImage} alt="QR-код для повторної перевірки" />
              {import.meta.env.VITE_DEMO_STUB === "true" ? (
                <p className="qr-instruction">Демонстрація інтерфейсу: результат задає оператор стенда. Цей QR-код не перевіряється телефоном.</p>
              ) : (
                <p className="qr-instruction">Відскануйте QR-код у мобільному застосунку та завершіть перевірку.</p>
              )}
              <p className="qr-expiry">Код дійсний для сканування до {qrExpiry(page.verification.qr_expires_at)}</p>
            </div>

            {page.result && (
              <div className={`alert ${page.result === "pending" ? "alert-info" : "alert-error"}`} role="status">
                {messages[page.result]}
              </div>
            )}
            {error && <div className="alert alert-error" role="alert">{error}</div>}

            <div className="actions">
              <button className="button button-primary" disabled={busy} onClick={() => void checkResult(page)}>
                {busy ? "Перевіряємо…" : "Перевірити результат"}
              </button>
              <button className="button button-text" disabled={busy} onClick={() => void renewVerification(page)}>
                Створити новий QR-код
              </button>
            </div>
          </section>
        )}

        {page.kind === "profile" && (
          <section className="panel" aria-labelledby="profile-title">
            <button className="back-link" disabled={busy} onClick={() => void backToList()}>
              <span aria-hidden="true">←</span> До списку
            </button>
            <div className="panel-heading">
              <p className="eyebrow">Профіль співробітника</p>
              <h1 id="profile-title">{page.profile.full_name}</h1>
              <p className="muted">Перевірку завершено.</p>
            </div>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <dl className="profile-grid">
              <div><dt>Посада</dt><dd>{page.profile.position}</dd></div>
              <div><dt>Підрозділ</dt><dd>{page.profile.department}</dd></div>
              <div><dt>Електронна пошта</dt><dd>{page.profile.email}</dd></div>
              <div><dt>Телефон</dt><dd>{page.profile.phone}</dd></div>
              <div className="profile-wide"><dt>Внутрішня примітка</dt><dd>{page.profile.internal_note}</dd></div>
            </dl>
          </section>
        )}
      </main>

      <footer className="footer">Демонстраційне середовище · Усі профілі вигадані</footer>
    </div>
  );
}
