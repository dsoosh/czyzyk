import { useAuth } from "../auth/AuthProvider";
import { birdSrc } from "../lib/bird";

export const NEW_ACCOUNT_HINT = "Nowe konto dostaje dostęp po akceptacji administratora.";

export function LoginPage() {
  const { signInWithGoogle } = useAuth();
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      <div>
        <h1>
          <img src={birdSrc("logo")} alt="Czyżyk" className="mx-auto h-auto w-64" />
        </h1>
        <p className="mt-2 text-slate-600">Asystent przedszkolny</p>
      </div>
      <button
        type="button"
        onClick={() => void signInWithGoogle()}
        className="w-full rounded-xl bg-brand-700 px-4 py-3 font-semibold text-white shadow hover:bg-brand-600"
      >
        Zaloguj przez Google
      </button>
      <p className="text-sm text-slate-500">{NEW_ACCOUNT_HINT}</p>
    </main>
  );
}
