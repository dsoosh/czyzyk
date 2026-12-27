import { useAuth } from "../auth/AuthProvider";
import { InstallButton } from "../components/InstallButton";
import { birdSrc } from "../lib/bird";
import { REDUCED_MOTION, useMediaQuery } from "../lib/useMediaQuery";

const NEW_ACCOUNT_HINT = "Nowe konto dostaje dostęp po akceptacji administratora.";

/**
 * Sign-in and, with `starting`, the app start screen. One component, so the picture stays the same element:
 * the bird neither jumps nor starts its landing over when sign-in follows the start.
 */
export function LoginPage({ starting = false }: { starting?: boolean }) {
  const { signInWithGoogle } = useAuth();
  const reducedMotion = useMediaQuery(REDUCED_MOTION);
  return (
    // Equal space above and below centres the logo; open install steps take the space above.
    <main className="mx-auto flex min-h-screen max-w-md flex-col overflow-x-clip px-6 text-center">
      <div className="min-h-6 grow basis-0" />
      <div className="flex flex-col items-center gap-6">
        <div>
          {!starting && <h1 className="sr-only">Czyżyk</h1>}
          <div key="picture" className="pointer-events-none relative mx-auto aspect-[440/460] w-64">
            {reducedMotion ? (
              <img src={birdSrc("logo")} alt="" className="h-full w-full" />
            ) : (
              // The animated canvas is 1.5x the logo around the same centre: room for the bird to fly in.
              <img src={birdSrc("start")} alt="" className="absolute -top-1/4 -left-1/4 h-[150%] w-[150%] max-w-none" />
            )}
          </div>
          <p className="relative mt-2 text-slate-600">{starting ? "Wczytywanie…" : "Asystent przedszkolny"}</p>
        </div>
        {starting ? (
          <div aria-hidden="true" className="h-12" />
        ) : (
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full rounded-xl bg-brand-700 px-4 py-3 font-semibold text-white shadow hover:bg-brand-600"
          >
            Zaloguj przez Google
          </button>
        )}
        <p aria-hidden={starting} className={`text-sm text-slate-500 ${starting ? "invisible" : ""}`}>
          {NEW_ACCOUNT_HINT}
        </p>
      </div>
      <div className="flex grow basis-0 flex-col justify-end">
        <div className="py-6">
          {!starting && <InstallButton />}
        </div>
      </div>
    </main>
  );
}
